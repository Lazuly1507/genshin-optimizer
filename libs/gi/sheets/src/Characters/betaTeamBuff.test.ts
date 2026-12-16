import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { constant, constantFold, infoManager } from '@genshin-optimizer/gi/wr'
import EmpyreanSojourn from '../Artifacts/EmpyreanSojourn'
import EpochalAdvent from '../Artifacts/EpochalAdvent'
import BetaPoleCarpio from '../Weapons/Polearm/BetaPoleCarpio'
import BetaPoleJiegui from '../Weapons/Polearm/BetaPoleJiegui'
import Chongyun, { data as ChongyunData } from './Chongyun'
import Ganyu, { data as GanyuData } from './Ganyu'
import HuTao, { data as HuTaoData } from './HuTao'
import Keqing, { data as KeqingData } from './Keqing'
import Pingmo, { data as PingmoData } from './Pingmo'
import Qingping, { data as QingpingData } from './Qingping'
import Shenhe, { data as ShenheData } from './Shenhe'
import Xiao, { data as XiaoData } from './Xiao'
import Xianyun, { data as XianyunData } from './Xianyun'
import Yanfei, { data as YanfeiData } from './Yanfei'
import Yelan, { data as YelanData } from './Yelan'
import Zhongli, { data as ZhongliData } from './Zhongli'

// Regression sweep for the Hu Tao "tỉ lệ vẫn ko thấy nhảy" class of bug
// (James, 2026-12-16): a tick whose effect buffs teammates must carry
// teamBuff:true or it never shows in Team Settings, and a display field
// with a custom infoMut name must not register under a shared stat path.
// Covers the 12 Enlightened/beta characters, both beta polearms and both
// new artifact sets. Xiao/Yanfei have no team buff at all (self-only beta
// effects), Chongyun's beta Accord/Grand Accord effects are self-only, so
// their betaSections intentionally have no teamBuff flag.

const SHEETS: Record<string, any> = {
  Xiao, Zhongli, Chongyun, Ganyu, Keqing, HuTao, Yanfei, Yelan, Shenhe,
  Xianyun, Pingmo, Qingping,
}
const DATAS: Record<string, any> = {
  Xiao: XiaoData, Zhongli: ZhongliData, Chongyun: ChongyunData,
  Ganyu: GanyuData, Keqing: KeqingData, HuTao: HuTaoData,
  Yanfei: YanfeiData, Yelan: YelanData, Shenhe: ShenheData,
  Xianyun: XianyunData, Pingmo: PingmoData, Qingping: QingpingData,
  BetaPoleCarpio: (BetaPoleCarpio as any).data,
  BetaPoleJiegui: (BetaPoleJiegui as any).data,
  EpochalAdvent: (EpochalAdvent as any).data,
  EmpyreanSojourn: (EmpyreanSojourn as any).data,
}

// Conditional keys whose effect reaches teammates: their document section
// must have teamBuff:true so the tick is toggleable in Team Settings.
const TEAM_CONDS: Record<string, string[]> = {
  Xiao: [],
  Zhongli: ['skill', 'p1', 'empyreanRes', 'dongTam', 'beta', 'accord', 'grandAccord'],
  Chongyun: ['skill', 'asc4'],
  Ganyu: ['A4', 'C1', 'C4', 'beta', 'accord', 'grandAccord'],
  Keqing: ['c4Beta', 'beta', 'accord', 'grandAccord'],
  HuTao: ['GuideToAfterlifeVoyage', 'FlutterBy', 'GardenOfEternalRest', 'beta', 'accord', 'grandAccord'],
  Yanfei: [],
  Yelan: ['a4Stacks', 'c4Stacks', 'c1Beta', 'c2BetaHits', 'beta', 'accord', 'grandAccord'],
  Shenhe: ['quill', 'burst', 'asc1', 'asc4', 'asc4Hold', 'beta', 'accord', 'grandAccord'],
  Xianyun: ['a1Stacks', 'a4HasStacks', 'c2AfterSkill', 'grandResEle', 'beta', 'accord', 'grandAccord'],
  Pingmo: ['cleansingStacks', 'panorama', 'c4DefRed', 'c6Crit', 'c6AfterBurst', 'beta', 'accord', 'grandAccord'],
  Qingping: ['triDmgStacks', 'triCritStacks', 'triEnerStacks', 'beta', 'accord', 'grandAccord'],
}

type CondSection = {
  path: string[]
  teamBuff?: boolean
  fieldsHaveTeamBuff: boolean
}

function condSections(sheet: any): CondSection[] {
  const out: CondSection[] = []
  const walkFields = (fields: any[] = []): boolean =>
    fields.some((f) => f?.node?.info?.isTeamBuff)
  const walkSection = (s: any) => {
    if (!s || typeof s !== 'object') return
    if (Array.isArray(s.path) && s.states) {
      const states =
        typeof s.states === 'function' ? {} : s.states
      out.push({
        path: s.path,
        teamBuff: s.teamBuff,
        fieldsHaveTeamBuff: Object.values(states).some((st: any) =>
          walkFields(st?.fields)
        ),
      })
    }
    // multiple-conditional form: states carry their own path/value
    if (s.states && typeof s.states === 'object')
      for (const st of Object.values<any>(s.states))
        if (Array.isArray(st?.path))
          out.push({
            path: st.path,
            teamBuff: s.teamBuff,
            fieldsHaveTeamBuff: walkFields(st.fields),
          })
  }
  for (const talent of Object.values<any>(sheet.talent ?? {}))
    for (const s of talent.sections ?? []) walkSection(s)
  for (const s of sheet.document ?? []) walkSection(s)
  // artifact sheets: document per set count
  for (const v of Object.values<any>(sheet.sheet ?? {}))
    for (const s of v?.document ?? []) walkSection(s)
  return out
}

describe('beta team-buff ticks show in Team Settings (teamBuff: true)', () => {
  for (const [key, sheet] of Object.entries(SHEETS)) {
    it(`${key}: every team conditional has teamBuff:true`, () => {
      const sections = condSections(sheet)
      expect(sections.length).toBeGreaterThan(0)
      for (const condKey of TEAM_CONDS[key]) {
        const sec = sections.find(
          (s) => s.path[0] === key && s.path[1] === condKey
        )
        expect(sec, `${key}.${condKey} section exists`).toBeDefined()
        expect(sec!.teamBuff, `${key}.${condKey} teamBuff`).toBe(true)
      }
      // Generic rule: a conditional displaying an isTeamBuff field must
      // itself be a teamBuff section.
      for (const sec of sections)
        if (sec.fieldsHaveTeamBuff)
          expect(
            sec.teamBuff,
            `${sec.path.join('.')} displays isTeamBuff field`
          ).toBe(true)
    })
  }

  it('Xiao/Yanfei beta effects are self-only: no teamBuff tick, no team premod', () => {
    for (const key of ['Xiao', 'Yanfei']) {
      for (const sec of condSections(SHEETS[key]))
        expect(sec.teamBuff, `${key}.${sec.path[1]}`).toBeFalsy()
      const premod = DATAS[key].teamBuff?.premod ?? {}
      // only the common lunar-reaction placeholders from dataUtil
      expect(Object.keys(premod).sort()).toEqual([
        'lunarbloom_dmg_',
        'lunarcharged_dmg_',
        'lunarcrystallize_dmg_',
      ])
    }
  })

  it('beta polearms and Empyrean Sojourn ticks are teamBuff; Epochal is self', () => {
    const weaponSecs = [
      ...condSections(BetaPoleCarpio as any),
      ...condSections(BetaPoleJiegui as any),
    ]
    for (const condKey of ['adeptalMelody', 'adeptalCadence', 'geoContract']) {
      const sec = weaponSecs.find((s) => s.path[1] === condKey)
      expect(sec, condKey).toBeDefined()
      expect(sec!.teamBuff, condKey).toBe(true)
    }
    const empyrean = condSections(EmpyreanSojourn as any).find(
      (s) => s.path[1] === 'set4Beta'
    )
    expect(empyrean?.teamBuff).toBe(true)
    const epochal = condSections(EpochalAdvent as any).find(
      (s) => s.path[1] === 'undyingRadiance'
    )
    expect(epochal).toBeDefined()
    expect(epochal!.teamBuff).toBeFalsy()
    expect(DATAS['EpochalAdvent'].teamBuff).toBeUndefined()
  })
})

describe('infoMut custom labels never register under a shared stat path', () => {
  const files = [
    ...Object.keys(SHEETS).map((k) => `Characters/${k}/index.tsx`),
    'Weapons/Polearm/BetaPoleCarpio/index.tsx',
    'Weapons/Polearm/BetaPoleJiegui/index.tsx',
    'Artifacts/EpochalAdvent/index.tsx',
    'Artifacts/EmpyreanSojourn/index.tsx',
  ]
  const matchDelim = (s: string, start: number) => {
    let depth = 0
    let state: string | undefined
    for (let i = start; i < s.length; i++) {
      const c = s[i]
      if (state) {
        if (c === '\\') i++
        else if (c === state) state = undefined
        continue
      }
      if (c === "'" || c === '"' || c === '`') state = c
      else if (c === '(') depth++
      else if (c === ')' && --depth === 0) return i
    }
    return -1
  }

  it('no infoMut call combines name with a stat path; % labels carry unit', () => {
    let scanned = 0
    for (const f of files) {
      const src = readFileSync(join(__dirname, '..', f), 'utf8')
      for (const m of src.matchAll(/infoMut\(/g)) {
        scanned++
        const call = src.slice(m.index, matchDelim(src, m.index! + 7) + 1)
        const hasName = /\bname\s*:/.test(call)
        const hasPath = /\bpath\s*:\s*['"]/.test(call)
        expect(hasName && hasPath, `${f}: ${call.slice(0, 120)}`).toBe(false)
        // A custom-labelled team-buff % field must state its unit, since
        // the generated path_* cannot derive '%' via getUnitStr.
        if (hasName && /isTeamBuff\s*:\s*true/.test(call))
          expect(/unit\s*:\s*['"]%['"]/.test(call), `${f}: ${call.slice(0, 120)}`).toBe(true)
      }
    }
    expect(scanned).toBeGreaterThan(200)
  })

  it('infoManager holds no shared stat-path label after importing the sheets', () => {
    for (const p of [
      'critRate_', 'critDMG_', 'atk_', 'all_dmg_', 'hydro_dmg_',
      'shield_', 'skill_dmg_', 'burst_dmg_', 'cryo_dmg_', 'enerRech_',
    ])
      expect(infoManager[p], p).toBeUndefined()
  })
})

// --- Engine propagation: toggling the root tick moves a teammate's
// received teamBuff leaf, toggling off removes it, no double count. ---
function mock(
  source: string,
  conds: Record<string, string>,
  targetKey: string,
  activeKey: string,
  charKey: string
) {
  const stats: Record<string, any> = {}
  for (const k of [
    'atk', 'hp', 'def', 'eleMas', 'enerRech_', 'critRate_', 'critDMG_',
    'skillIndex', 'burstIndex', 'autoIndex', 'cappedCritRate',
  ])
    stats[k] = constant(k.endsWith('Index') ? 10 : 2000)
  return {
    asc: constant(6),
    constellation: constant(6),
    lvl: constant(90),
    charKey: constant(charKey),
    activeCharKey: constant(activeKey),
    conditional: {
      [source]: Object.fromEntries(
        Object.entries(conds).map(([k, v]) => [k, constant(v)])
      ),
      resonance: {},
    },
    target: { charKey: constant(targetKey), weaponType: constant('polearm') },
    total: stats,
    premod: stats,
    base: stats,
    weapon: { refinement: constant(5) },
    artSet: { EpochalAdvent: constant(4), EmpyreanSojourn: constant(4) },
    nonStacking: {
      empyrean4: constant(conds['set4Beta'] === 'on' ? charKey : undefined),
    },
    tally: { ele: constant(3), moonsign: constant(0) },
    hit: { hitMode: constant('avgHit') },
  }
}

function received(
  source: string,
  leaf: string,
  conds: Record<string, string>,
  opts: { target?: string; active?: string; charKey?: string } = {}
): number {
  const target = opts.target ?? (source === 'Yelan' ? 'HuTao' : 'Yelan')
  const active = opts.active ?? target
  const charKey =
    opts.charKey ??
    (['BetaPoleCarpio', 'BetaPoleJiegui', 'EpochalAdvent', 'EmpyreanSojourn'].includes(source)
      ? 'HuTao'
      : source)
  const node = leaf
    .split('.')
    .reduce((o: any, k) => o?.[k], DATAS[source].teamBuff)
  const [result] = constantFold(
    [node],
    mock(source, conds, target, active, charKey) as never,
    () => true
  ) as unknown as [{ value: number }]
  return result.value
}

describe('team buff propagation through the engine (on > off, exact value)', () => {
  // [source, leaf, condsOn, expectedOn, opts?]
  const cases: [string, string, Record<string, string>, number, object?][] = [
    // Zhongli: shield RES shred + C2 Accord all_dmg, P1 shield, Empyrean
    // RES, Grand Accord shield (active holder)
    ['Zhongli', 'premod.all_dmg_', { skill: 'on', accord: 'on' }, 0.5],
    ['Zhongli', 'premod.geo_enemyRes_', { skill: 'on' }, -0.2],
    ['Zhongli', 'premod.shield_', { p1: '5' }, 0.25],
    ['Zhongli', 'premod.geo_enemyRes_', { empyreanRes: 'on', accord: 'on' }, -0.005],
    ['Zhongli', 'premod.shield_', { dongTam: 'on', grandAccord: 'on' }, 0.25],
    // Chongyun: atkSPD in field, A4 cryo RES
    ['Chongyun', 'premod.atkSPD_', { skill: 'activeInArea' }, 0.08],
    ['Chongyun', 'premod.cryo_enemyRes_', { asc4: 'hit' }, -0.1],
    // Ganyu: A4 cryo (beta: whole party), C1 RES, C4 all_dmg, beta ele 20%
    ['Ganyu', 'premod.cryo_dmg_', { A4: 'on' }, 0.4],
    ['Ganyu', 'premod.cryo_enemyRes_', { C1: 'on' }, -0.15],
    ['Ganyu', 'premod.all_dmg_', { C4: '4' }, 0.5],
    ['Ganyu', 'premod.pyro_dmg_', {}, 0.2],
    // Keqing: C4 Accord team skill/burst DMG (accord tick regression)
    ['Keqing', 'premod.skill_dmg_', { c4Beta: 'on', accord: 'on' }, 0.2],
    ['Keqing', 'premod.burst_dmg_', { c4Beta: 'on', accord: 'on' }, 0.2],
    // Hu Tao: Paramita beta crit for Enlightened teammate + herself
    ['HuTao', 'premod.critRate_', { GuideToAfterlifeVoyage: 'on' }, 0.12],
    ['HuTao', 'premod.critRate_', { GuideToAfterlifeVoyage: 'on' }, 0.12, { target: 'HuTao' }],
    ['HuTao', 'premod.critRate_', { FlutterBy: 'on' }, 0.12],
    // Yelan: A4 all_dmg (+C2 Accord bonus), C4 hp, C1 beta EM
    ['Yelan', 'premod.all_dmg_', { a4Stacks: '14' }, 0.5],
    ['Yelan', 'premod.all_dmg_', { a4Stacks: '14', c2BetaHits: '10', accord: 'on' }, 0.9],
    ['Yelan', 'premod.hp_', { c4Stacks: '4' }, 0.6],
    ['Yelan', 'premod.eleMas', { c1Beta: 'on' }, 80],
    // Shenhe: quill flat, burst RES, A1 cryo, A4 press/hold, Accord hydro
    ['Shenhe', 'premod.cryo_enemyRes_', { burst: 'burst' }, -0.15],
    ['Shenhe', 'premod.cryo_dmg_', { asc1: 'field' }, 0.15],
    ['Shenhe', 'premod.skill_dmg_', { asc4: 'press' }, 0.15],
    ['Shenhe', 'premod.normal_dmg_', { asc4Hold: 'hold' }, 0.15],
    ['Shenhe', 'premod.skill_dmg_', { asc4: 'press', accord: 'on' }, 0.6],
    // Xianyun: A1 plunging crit, A4 plunging flat, C2 Accord ATK, Grand RES
    ['Xianyun', 'premod.plunging_critRate_', { a1Stacks: '4' }, 0.1],
    ['Xianyun', 'premod.plunging_critDMG_', { a1Stacks: '4' }, 0.4],
    ['Xianyun', 'premod.atk_', { c2AfterSkill: 'on', accord: 'on' }, 0.5],
    ['Xianyun', 'premod.enemyDefRed_', { a1Stacks: '1', accord: 'on' }, 0.3],
    ['Xianyun', 'premod.pyro_enemyRes_', { grandResEle: 'pyro', a4HasStacks: 'on', grandAccord: 'on' }, -0.4],
    // Pingmo: Panorama via its own tick AND via post-Burst tick alone
    // (c6AfterBurst teamBuff regression), C4 DEF, C6 Accord critDMG,
    // Grand Accord ATK
    ['Pingmo', 'premod.hydro_dmg_', { panorama: 'on' }, 0.32],
    ['Pingmo', 'premod.hydro_dmg_', { c6AfterBurst: 'on' }, 0.32],
    ['Pingmo', 'premod.enemyDefRed_', { c4DefRed: 'on' }, 0.3],
    ['Pingmo', 'premod.critDMG_', { c6Crit: 'on', accord: 'on' }, 1],
    ['Pingmo', 'premod.atk_', { grandAccord: 'on' }, 0.3],
    // Qingping: Grand Accord shares 75% of each Tri Cơ stack tick
    // (tri tick teamBuff regression); C6 factor 1.5 included
    ['Qingping', 'premod.all_dmg_', { triDmgStacks: '6', accord: 'on', grandAccord: 'on' }, 0.27],
    ['Qingping', 'premod.critRate_', { triCritStacks: '6', accord: 'on', grandAccord: 'on' }, 0.27],
    ['Qingping', 'premod.enerRech_', { triEnerStacks: '6', accord: 'on', grandAccord: 'on' }, 0.27],
    ['Qingping', 'premod.all_dmg_', { triDmgStacks: '4', grandAccord: 'on' }, 0.18],
    // Beta polearms (Liyue wielder Hu Tao): team share at R5
    ['BetaPoleCarpio', 'premod.atk_', { adeptalMelody: 'on' }, 0.4],
    ['BetaPoleCarpio', 'premod.hydro_dmg_', { adeptalCadence: 'on' }, 0.48],
    ['BetaPoleJiegui', 'premod.all_dmg_', { geoContract: 'on' }, 0.042],
    // Empyrean Sojourn beta 4pc: Enlightened teammate +30% ele DMG
    ['EmpyreanSojourn', 'premod.hydro_dmg_', { set4Beta: 'on' }, 0.3],
  ]
  for (const [source, leaf, conds, expected, opts] of cases) {
    it(`${source} ${leaf} ${JSON.stringify(conds)} -> ${expected}, off -> less`, () => {
      expect(received(source, leaf, conds, opts)).toBeCloseTo(expected, 6)
      // Removing every conditional must drop the buff (no stuck-on buff).
      // Always-on beta clauses (empty conds, e.g. Ganyu ele DMG) instead
      // drop under beta: 'official'.
      const off = received(
        source,
        leaf,
        Object.keys(conds).length ? {} : { beta: 'official' },
        opts
      )
      expect(Math.abs(off)).toBeLessThan(Math.abs(expected))
    })
  }

  it('flat dmgInc team buffs propagate (Shenhe quill, Pingmo Cleansing, Xianyun A4)', () => {
    expect(received('Shenhe', 'premod.cryo_dmgInc', { quill: 'quill' })).toBeGreaterThan(0)
    expect(received('Shenhe', 'premod.cryo_dmgInc', {})).toBeCloseTo(0)
    expect(
      received('Shenhe', 'premod.hydro_dmgInc', { quill: 'quill', accord: 'on' })
    ).toBeGreaterThan(0)
    expect(
      received('Pingmo', 'premod.normal_dmgInc', { cleansingStacks: '5', accord: 'on' })
    ).toBeGreaterThan(0)
    expect(
      received('Pingmo', 'premod.normal_dmgInc', { cleansingStacks: '5' })
    ).toBeCloseTo(0)
    expect(
      received('Xianyun', 'premod.plunging_impact_dmgInc', { a4HasStacks: 'on' })
    ).toBeGreaterThan(0)
  })

  it('OR-gated ticks do not double count (Panorama, Shenhe press+hold)', () => {
    const both = received('Pingmo', 'premod.hydro_dmg_', {
      panorama: 'on',
      c6AfterBurst: 'on',
    })
    expect(both).toBeCloseTo(0.32)
    const pressHold = received('Shenhe', 'premod.skill_dmg_', {
      asc4: 'press',
      asc4Hold: 'hold',
    })
    expect(pressHold).toBeCloseTo(0.15)
  })

  it('beta official restores official numbers (beta team buffs off)', () => {
    expect(
      received('Ganyu', 'premod.pyro_dmg_', { beta: 'official' })
    ).toBeCloseTo(0)
    expect(
      received('Keqing', 'premod.skill_dmg_', {
        c4Beta: 'on',
        accord: 'on',
        beta: 'official',
      })
    ).toBeCloseTo(0)
    expect(
      received('Qingping', 'premod.all_dmg_', {
        triDmgStacks: '6',
        accord: 'on',
        grandAccord: 'on',
        beta: 'official',
      })
    ).toBeCloseTo(0)
  })

  it('recipient filters hold (Enlightened-only, Liyue wielder, active char)', () => {
    // Empyrean / Qingping share: non-Enlightened Citlali gets 0
    expect(
      received('EmpyreanSojourn', 'premod.hydro_dmg_', { set4Beta: 'on' }, { target: 'Citlali' })
    ).toBeCloseTo(0)
    expect(
      received('Qingping', 'premod.all_dmg_', {
        triDmgStacks: '6',
        accord: 'on',
        grandAccord: 'on',
      }, { target: 'Citlali' })
    ).toBeCloseTo(0)
    // Carpio team share needs a Liyue wielder
    expect(
      received('BetaPoleCarpio', 'premod.atk_', { adeptalMelody: 'on' }, { charKey: 'Citlali' })
    ).toBeCloseTo(0)
    // Jiegui share goes to the active character, not an off-field teammate
    expect(
      received('BetaPoleJiegui', 'premod.all_dmg_', { geoContract: 'on' }, { active: 'HuTao' })
    ).toBeCloseTo(0)
  })

  it('Epochal Advent 4pc is a self buff that toggles with its tick', () => {
    const node = DATAS['EpochalAdvent'].premod.cryo_critRate_
    const evalSelf = (conds: Record<string, string>) => {
      const [r] = constantFold(
        [node],
        mock('EpochalAdvent', conds, 'HuTao', 'HuTao', 'HuTao') as never,
        () => true
      ) as unknown as [{ value: number }]
      return r.value
    }
    expect(evalSelf({ undyingRadiance: 'on' })).toBeCloseTo(0.2)
    expect(evalSelf({})).toBeCloseTo(0)
  })
})
