import { SandboxStorage } from '@genshin-optimizer/common/database'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { describe, expect, it } from 'vitest'
import { ArtCharDatabase } from '../ArtCharDatabase'
import { projectTeamForMember } from './PandoTeamDataManager'

// Team-UI step 2, DB half: slot projection (active member -> calc src
// '0'), writes back through the inverse mapping, and canonical slot edits.
// Conditionals are stored by slot, src AND targeted dst, so every case
// below carries both; the calc/signature invariance half is
// TeamProjection.spec.tsx in gi-pando-page-optimize.

const bennett = {
  sheet: 'Bennett',
  src: '2',
  dst: null,
  condKey: 'activeInArea',
  condValue: 1,
}
// A targeted tick: Yelan (slot 1) buffing Hu Tao (slot 0) specifically.
const targeted = {
  sheet: 'Yelan',
  src: '1',
  dst: '0',
  condKey: 'a4Stacks',
  condValue: 9,
}

function setup(
  members: readonly (CharacterKey | '')[] = [
    'HuTao',
    'Yelan',
    'Bennett',
    'Furina',
  ]
) {
  const database = new ArtCharDatabase(1, new SandboxStorage())
  const teamId = database.pandoTeams.createTeam('Vape', [...members])
  database.pandoTeams.set(teamId, {
    onField: '0',
    beta7350: false,
    enemyLvl: 90,
    conditionals: [bennett, targeted],
  })
  return { database, teamId, teams: database.pandoTeams }
}

describe('projectTeamForMember', () => {
  it('slot 0 is the identity, empty middle slot included', () => {
    const { teams, teamId } = setup(['HuTao', '', 'Yelan', 'Bennett'])
    const team = teams.get(teamId)!
    const p = projectTeamForMember(team, 'HuTao')!
    expect(p.members).toEqual(['HuTao', '', 'Yelan', 'Bennett'])
    expect(p.canonToProj).toEqual({ '0': '0', '1': '1', '2': '2', '3': '3' })
    expect(p.team.teammates).toEqual(['', 'Yelan', 'Bennett'])
    expect(p.team.activeMember).toBe('0')
    expect(p.team.conditionals).toEqual(team.conditionals)
  })

  it('Yelan tab: Hu Tao stays on-field at projected 1, src/dst translated', () => {
    const { teams, teamId } = setup()
    const p = projectTeamForMember(teams.get(teamId)!, 'Yelan')!
    expect(p.members).toEqual(['Yelan', 'HuTao', 'Bennett', 'Furina'])
    expect(p.team.teammates).toEqual(['HuTao', 'Bennett', 'Furina'])
    // Opening Yelan's tab does not put Yelan on-field.
    expect(p.team.activeMember).toBe('1')
    expect(p.team.conditionals).toEqual([
      bennett, // slot 2 untouched
      { ...targeted, src: '0', dst: '1' },
    ])
    expect(p.team.enemyLvl).toBe(90)
    expect(p.team.beta7350).toBe(false)
    expect(projectTeamForMember(teams.get(teamId)!, 'Ganyu')).toBeUndefined()
  })

  it('empty middle slot: active swaps with slot 0, the hole stays put', () => {
    const { teams, teamId } = setup(['HuTao', '', 'Yelan', 'Bennett'])
    teams.set(teamId, {
      conditionals: [
        {
          sheet: 'Bennett',
          src: '3',
          dst: null,
          condKey: 'activeInArea',
          condValue: 1,
        },
        {
          sheet: 'Yelan',
          src: '2',
          dst: '0',
          condKey: 'a4Stacks',
          condValue: 9,
        },
      ],
    })
    const p = projectTeamForMember(teams.get(teamId)!, 'Yelan')!
    expect(p.members).toEqual(['Yelan', '', 'HuTao', 'Bennett'])
    expect(p.team.activeMember).toBe('2') // Hu Tao, still on-field
    expect(p.team.conditionals).toEqual([
      {
        sheet: 'Bennett',
        src: '3',
        dst: null,
        condKey: 'activeInArea',
        condValue: 1,
      },
      { sheet: 'Yelan', src: '0', dst: '2', condKey: 'a4Stacks', condValue: 9 },
    ])
    // Writing a teammate into the projected hole lands in canonical slot 1.
    teams.setProjectedTeammate(teamId, 'Yelan', 0, 'Zhongli')
    expect(teams.get(teamId)!.members).toEqual([
      'HuTao',
      'Zhongli',
      'Yelan',
      'Bennett',
    ])
  })

  it('a tick made on Yelan tab is the right person back on Hu Tao tab', () => {
    const { teams, teamId } = setup()
    // On Yelan's tab Bennett is projected '2', Hu Tao projected '1': tick
    // Hu Tao's own conditional (src '1') and a targeted one at Yelan ('0').
    teams.setProjectedConditional(
      teamId,
      'Yelan',
      'HuTao',
      'GuideToAfterlifeVoyage',
      '1',
      null,
      1
    )
    teams.setProjectedConditional(
      teamId,
      'Yelan',
      'Furina',
      'burstFanfare',
      '3',
      '0',
      5
    )
    const stored = teams.get(teamId)!.conditionals
    expect(stored).toContainEqual({
      sheet: 'HuTao',
      src: '0',
      dst: null,
      condKey: 'GuideToAfterlifeVoyage',
      condValue: 1,
    })
    expect(stored).toContainEqual({
      sheet: 'Furina',
      src: '3',
      dst: '1', // Yelan's canonical slot, not Hu Tao's
      condKey: 'burstFanfare',
      condValue: 5,
    })
    const hu = projectTeamForMember(teams.get(teamId)!, 'HuTao')!
    expect(hu.team.conditionals).toEqual(stored)
    // Unticking from the other tab removes exactly that entry.
    teams.setProjectedConditional(
      teamId,
      'Yelan',
      'HuTao',
      'GuideToAfterlifeVoyage',
      '1',
      null,
      0
    )
    expect(
      teams.get(teamId)!.conditionals.some((c) => c.sheet === 'HuTao')
    ).toBe(false)
  })

  it('member configs never overwrite each other; team fields are shared', () => {
    const { teams, teamId } = setup()
    teams.ensureTeamMemberOptConfig(teamId, 'HuTao')
    teams.ensureTeamMemberOptConfig(teamId, 'Yelan')
    const huConfig = teams.get(teamId)!.memberConfigs.HuTao!.optConfigId
    expect(teams.get(teamId)!.memberConfigs.Yelan!.optConfigId).not.toBe(
      huConfig
    )
    teams.updateProjectedTeam(teamId, 'HuTao', {
      critMode: 'crit',
      amp: 'vaporize',
      ref: { sheet: 'HuTao', name: 'charged', dim: 'dmg' },
    })
    teams.updateProjectedTeam(teamId, 'Yelan', {
      critMode: 'nonCrit',
      forceOnField: true,
      enemyLvl: 100,
      activeMember: '0', // Yelan takes the field from her own tab
    })
    teams.setProjectedBonusStat(teamId, 'Yelan', 'hp_', 20)
    const team = teams.get(teamId)!
    expect(team.onField).toBe('1')
    expect(team.enemyLvl).toBe(100)
    const hu = projectTeamForMember(team, 'HuTao')!.team
    const yelan = projectTeamForMember(team, 'Yelan')!.team
    expect(hu).toMatchObject({
      critMode: 'crit',
      amp: 'vaporize',
      forceOnField: false,
      bonusStats: {},
      activeMember: '1',
    })
    expect(hu.ref).toEqual({ sheet: 'HuTao', name: 'charged', dim: 'dmg' })
    expect(yelan).toMatchObject({
      critMode: 'nonCrit',
      amp: '',
      forceOnField: true,
      bonusStats: { hp_: 20 },
      activeMember: '0',
    })
    expect(yelan.ref).toBeUndefined()
    // A removed member cannot be written through a stale tab.
    teams.setTeamMember(teamId, 1, '')
    expect(teams.updateProjectedTeam(teamId, 'Yelan', { enemyLvl: 1 })).toBe(
      false
    )
    expect(teams.get(teamId)!.enemyLvl).toBe(100)
    // ...but her config is kept for when she comes back.
    expect(teams.get(teamId)!.memberConfigs.Yelan!.critMode).toBe('nonCrit')
  })

  it('canonical slot edits: move, swap, drop, demote primary safely', () => {
    const { database, teams, teamId } = setup()
    // Picking Yelan for slot 3 moves her (no duplicate), her targeted
    // tick follows, Furina's slot ticks would go with Furina.
    teams.setTeamMember(teamId, 3, 'Yelan')
    let team = teams.get(teamId)!
    expect(team.members).toEqual(['HuTao', '', 'Bennett', 'Yelan'])
    expect(team.conditionals).toContainEqual({ ...targeted, src: '3' })
    // Swap Hu Tao and Bennett: refs and on-field swap together.
    teams.swapTeamMembers(teamId, 0, 2)
    team = teams.get(teamId)!
    expect(team.members).toEqual(['Bennett', '', 'HuTao', 'Yelan'])
    expect(team.onField).toBe('2')
    expect(team.conditionals).toContainEqual({ ...bennett, src: '0' })
    expect(team.conditionals).toContainEqual({
      ...targeted,
      src: '3',
      dst: '2',
    })

    // A primary team's slot 0 is editable; demotion must not let a fresh
    // primary overwrite the demoted team (same deterministic id).
    const primary = teams.getOrCreate('Ganyu')
    teams.set(primary.id, { name: 'Melt', teammates: ['Zhongli', '', ''] })
    teams.setTeamMember(primary.id, 0, 'Shenhe')
    expect(teams.get(primary.id)).toMatchObject({
      name: 'Melt',
      primaryFor: '',
      members: ['Shenhe', 'Zhongli', '', ''],
    })
    const fresh = teams.getOrCreate('Ganyu')
    expect(fresh.id).not.toBe(primary.id)
    expect(fresh.members[0]).toBe('Ganyu')
    expect(teams.get(primary.id)!.name).toBe('Melt')
    expect(database.pandoTeams.teamsContaining('Shenhe')).toHaveLength(1)
  })

  it('deleting the last team is safe and a primary can start over', () => {
    const { teams, teamId } = setup()
    expect(teams.deleteTeam(teamId)).toBe(true)
    expect(teams.values).toHaveLength(0)
    expect(teams.deleteTeam(teamId)).toBe(false)
    expect(teams.getOrCreate('HuTao').members[0]).toBe('HuTao')
  })
})
