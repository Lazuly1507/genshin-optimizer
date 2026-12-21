import { SandboxStorage } from '@genshin-optimizer/common/database'
import { CalcContext } from '@genshin-optimizer/game-opt/formula-ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import type { PandoTeam, PandoTeamConditional } from '@genshin-optimizer/gi/db'
import { ArtCharDatabase, projectTeamForMember } from '@genshin-optimizer/gi/db'
import { DatabaseContext } from '@genshin-optimizer/gi/db-ui'
import type { Calculator } from '@genshin-optimizer/gi/formula'
import { own } from '@genshin-optimizer/gi/formula'
import { CharCalcProvider } from '@genshin-optimizer/gi/formula-ui'
import { render } from '@testing-library/react'
import { useContext } from 'react'
import { optConfigSignature } from './Optimize/optSignature'

// Team-UI step 2, calc half: opening Yelan's tab in a Hu Tao team must
// compute exactly the team a user would have built with Yelan in slot 0
// and Hu Tao still on-field — through the production CharCalcProvider,
// every listed formula, not a restated harness. The slot-mapping and
// write-back cases are PandoTeamProjection.spec.ts in gi-db.

const party: CharacterKey[] = ['HuTao', 'Yelan', 'Bennett', 'Furina']
const cond = (
  sheet: string,
  src: string,
  condKey: string,
  condValue: number
): PandoTeamConditional => ({ sheet, src, dst: null, condKey, condValue })

function setup() {
  const database = new ArtCharDatabase(1, new SandboxStorage())
  for (const key of party) {
    database.chars.getWithInitWeapon(key)
    database.chars.set(key, {
      level: 90,
      ascension: 6,
      talent: { auto: 10, skill: 10, burst: 10 },
    })
  }
  const teams = database.pandoTeams
  // A: canonical [Hu Tao on-field, Yelan, Bennett, Furina].
  const a = teams.createTeam('A', party)
  teams.set(a, {
    onField: '0',
    beta7350: false,
    conditionals: [
      cond('HuTao', '0', 'GuideToAfterlifeVoyage', 1),
      cond('Yelan', '1', 'a4Stacks', 9),
      cond('Bennett', '2', 'activeInArea', 1),
      cond('Furina', '3', 'burstFanfare', 200),
    ],
  })
  teams.updateProjectedTeam(a, 'Yelan', { critMode: 'nonCrit' })
  // B: the same team built by hand with Yelan in slot 0, Hu Tao slot 1
  // and still on-field, every tick on its owner.
  const b = teams.createTeam('B', ['Yelan', 'HuTao', 'Bennett', 'Furina'])
  teams.set(b, {
    onField: '1',
    beta7350: false,
    conditionals: [
      cond('HuTao', '1', 'GuideToAfterlifeVoyage', 1),
      cond('Yelan', '0', 'a4Stacks', 9),
      cond('Bennett', '2', 'activeInArea', 1),
      cond('Furina', '3', 'burstFanfare', 200),
    ],
  })
  teams.updateProjectedTeam(b, 'Yelan', { critMode: 'nonCrit' })
  return { database, teams, a, b }
}

type Snapshot = {
  stats: number[]
  formulas: Array<[string, unknown]>
}

/** Production calc for one flat team: headline stats + every formula. */
function snapshot(
  database: ArtCharDatabase,
  characterKey: CharacterKey,
  team: PandoTeam
): Snapshot {
  let out: Snapshot | undefined
  function Capture() {
    const calc = useContext(CalcContext)! as unknown as Calculator
    const v = (node: never) => calc.compute(node).val as number
    out = {
      stats: [
        v(own.final.atk as never),
        v(own.final.hp as never),
        v(own.final.critRate_ as never),
        v(own.final.critDMG_ as never),
        v(own.final.eleMas as never),
        v(own.premod.dmg_ as never),
      ],
      formulas: calc
        .listFormulas(own.listing.formulas)
        .map((x) => [JSON.stringify(x.tag), calc.compute(x).val]),
    }
    return null
  }
  const { unmount } = render(
    <DatabaseContext.Provider
      value={{ database, databases: [database], setDatabase: () => {} }}
    >
      <CharCalcProvider
        character={database.chars.get(characterKey)!}
        pandoTeam={team}
      >
        <Capture />
      </CharCalcProvider>
    </DatabaseContext.Provider>
  )
  unmount()
  if (!out?.formulas.length) throw new Error('empty calc snapshot')
  return out
}

describe('team slot projection (step 2)', { timeout: 60_000 }, () => {
  test('Yelan tab computes bit-for-bit the hand-built Yelan-slot-0 team', () => {
    const { database, teams, a, b } = setup()
    const projected = projectTeamForMember(teams.get(a)!, 'Yelan')!
    const handBuilt = projectTeamForMember(teams.get(b)!, 'Yelan')!
    expect(projected.team).toEqual(handBuilt.team)
    const fromTab = snapshot(database, 'Yelan', projected.team)
    const fromSlot0 = snapshot(database, 'Yelan', handBuilt.team)
    expect(fromTab.stats).toEqual(fromSlot0.stats)
    expect(fromTab.formulas).toEqual(fromSlot0.formulas)
  })

  test('Bennett active-only ATK does not leak to the off-field tab', () => {
    const { database, teams, a } = setup()
    const yelan = () => projectTeamForMember(teams.get(a)!, 'Yelan')!.team
    const offField = snapshot(database, 'Yelan', yelan())
    // Same tab with Bennett's tick removed: Yelan is off-field either way.
    const noBennett = snapshot(database, 'Yelan', {
      ...yelan(),
      conditionals: yelan().conditionals.filter((c) => c.sheet !== 'Bennett'),
    })
    expect(offField.stats[0]).toBe(noBennett.stats[0])
    // Put Yelan on-field (canonical slot 1): now the buff must reach her.
    teams.set(a, { onField: '1' })
    const onField = snapshot(database, 'Yelan', yelan())
    expect(yelan().activeMember).toBe('0')
    expect(onField.stats[0]).toBeGreaterThan(offField.stats[0]!)
  })

  test('switching tabs and editing Yelan leaves Hu Tao signature alone', () => {
    const { database, teams, a } = setup()
    teams.ensureTeamMemberOptConfig(a, 'HuTao')
    const signature = (ck: CharacterKey) => {
      const p = projectTeamForMember(teams.get(a)!, ck)!
      return optConfigSignature({
        characterKey: ck,
        team: p.team,
        optConfig: database.pandoOptConfigs.get(
          teams.get(a)!.memberConfigs.HuTao!.optConfigId!
        )!,
        members: p.members.map((k) =>
          k
            ? {
                key: k,
                level: 90,
                ascension: 6,
                constellation: 0,
                talent: { auto: 10, skill: 10, burst: 10 },
              }
            : null
        ),
      })
    }
    const before = signature('HuTao')
    // Hu Tao -> Yelan -> edit only Yelan's own config -> Hu Tao.
    projectTeamForMember(teams.get(a)!, 'Yelan')
    teams.ensureTeamMemberOptConfig(a, 'Yelan')
    teams.updateProjectedTeam(a, 'Yelan', {
      critMode: 'crit',
      amp: 'vaporize',
      forceOnField: true,
      ref: { sheet: 'Yelan', name: 'skill', dim: 'dmg' },
      multiOpt: { enabled: false, rows: [] },
    })
    teams.setProjectedBonusStat(a, 'Yelan', 'hp_', 20)
    expect(signature('HuTao')).toBe(before)
    // A real team change still moves it (no dead signature).
    teams.set(a, { enemyLvl: 80 })
    expect(signature('HuTao')).not.toBe(before)
  })

  test('empty middle slot calc matches the same party built compactly', () => {
    const { database, teams } = setup()
    const hole = teams.createTeam('hole', ['HuTao', '', 'Yelan', 'Bennett'])
    teams.set(hole, {
      onField: '0',
      beta7350: false,
      conditionals: [
        cond('Yelan', '2', 'a4Stacks', 9),
        cond('Bennett', '3', 'activeInArea', 1),
      ],
    })
    teams.updateProjectedTeam(hole, 'Yelan', { critMode: 'nonCrit' })
    const compact = teams.createTeam('compact', [
      'Yelan',
      'HuTao',
      'Bennett',
      '',
    ])
    teams.set(compact, {
      onField: '1',
      beta7350: false,
      conditionals: [
        cond('Yelan', '0', 'a4Stacks', 9),
        cond('Bennett', '2', 'activeInArea', 1),
      ],
    })
    teams.updateProjectedTeam(compact, 'Yelan', { critMode: 'nonCrit' })
    const fromHole = snapshot(
      database,
      'Yelan',
      projectTeamForMember(teams.get(hole)!, 'Yelan')!.team
    )
    const fromCompact = snapshot(
      database,
      'Yelan',
      projectTeamForMember(teams.get(compact)!, 'Yelan')!.team
    )
    // Stats and formula values, not tags: slot numbers inside a tag are
    // the one thing that legitimately differs between the two layouts.
    expect(fromHole.stats).toEqual(fromCompact.stats)
    expect(fromHole.formulas.map(([, v]) => v)).toEqual(
      fromCompact.formulas.map(([, v]) => v)
    )
  })
})
