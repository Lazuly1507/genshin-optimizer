import type {
  OptTargetRowInput,
  RowInfusion,
  Tag,
} from '@genshin-optimizer/gi/formula'
import {
  artifactsData,
  beta7350Entry,
  charData,
  conditionalEntries,
  deriveOptTarget,
  enemyDebuff,
  genshinCalculatorWithEntries,
  lookupFormulaRef,
  ownBuff,
  pandoContextEntries,
  percent,
  Read,
  resonanceEntries,
  rowInfusionApplies,
  TEAM_PRESET,
  teamData,
  validateFormulaRef,
  weaponData,
  withMember,
} from '@genshin-optimizer/gi/formula'

// Đợt B: per-row infusion override. Oracles are independent calcs /
// equality between rows that must land on the same element.
const weapons: Record<string, string> = {
  Keqing: 'FavoniusSword',
  HuTao: 'DragonsBane',
  Candace: 'FavoniusLance',
}
function member(src: '0' | '1', key: string) {
  return withMember(
    src,
    ...charData({
      key: key as never,
      level: 90,
      talent: { auto: 10, skill: 10, burst: 10 },
      ascension: 6,
      constellation: 0,
    }),
    ...weaponData({
      key: weapons[key] as never,
      level: 90,
      ascension: 6,
      refinement: 1,
      location: '',
      lock: false,
    }),
    ...artifactsData([])
  )
}
function buildCalc(
  key = 'Keqing',
  opts: { candace?: boolean; hutaoE?: boolean } = {}
) {
  const members = opts.candace ? (['0', '1'] as const) : (['0'] as const)
  return genshinCalculatorWithEntries([
    ...teamData(members),
    ...member('0', key),
    ...(opts.candace ? member('1', 'Candace') : []),
    ...(opts.candace
      ? [conditionalEntries('Candace' as never, '1', null)('afterBurst', 1)]
      : []),
    ...(opts.hutaoE
      ? [
          conditionalEntries(
            'HuTao' as never,
            '0',
            null
          )('GuideToAfterlifeVoyage', 1),
        ]
      : []),
    // EM + a Pyro DMG% writer: both must follow prep.ele after override.
    ...withMember(
      '0',
      ownBuff.premod.eleMas.add(200),
      ownBuff.premod.dmg_.pyro.add(percent(0.5))
    ),
    enemyDebuff.common.lvl.add(100),
    enemyDebuff.common.preRes.add(0.1),
    enemyDebuff.common.defRed_.add(0),
    enemyDebuff.common.defIgn.add(0),
    enemyDebuff.reaction.amp.add(''),
    enemyDebuff.reaction.cata.add(''),
    ownBuff.common.critMode.add('avg'),
    ...pandoContextEntries({
      memberKeys: members,
      activeMember: '0',
      presetActives: true,
    }),
    beta7350Entry(true),
    ...resonanceEntries({}),
  ]).withTag({ src: '0', dst: null, preset: TEAM_PRESET })
}
type Calc = ReturnType<typeof buildCalc>
const ref = (sheet: string, name: string) => ({ sheet, name, dim: 'dmg' })
const readRow = (
  calc: Calc,
  sheet: string,
  name: string,
  infusion?: RowInfusion,
  reaction: OptTargetRowInput['reaction'] = 'team'
) => {
  const d = deriveOptTarget({
    forceOnField: false,
    multiOpt: {
      enabled: true,
      rows: [{ ref: ref(sheet, name), weight: 1, field: 'team', reaction, infusion }],
    },
    memberKeys: ['0'],
    activeMember: '0',
  })
  const tag = d.rows[0]!.tag as Tag
  return calc.compute(
    new Read({ src: '0', ...tag }, undefined).with('preset', TEAM_PRESET)
  ).val as number
}
const plainTag = (sheet: string, name: string) =>
  lookupFormulaRef(validateFormulaRef(ref(sheet, name)))!.tag

describe('Đợt B per-row infusion override', () => {
  test('selector applicability follows the stamped element', () => {
    expect(rowInfusionApplies(plainTag('Keqing', 'normal_0'))).toBe(true)
    // Listing-local infused twin + fixed-element skill: locked, hidden.
    expect(rowInfusionApplies(plainTag('Keqing', 'normal_0_electro'))).toBe(false)
    expect(rowInfusionApplies(plainTag('Keqing', 'skill_slash'))).toBe(false)
  })

  test('no self infusion: pin replaces physical, reaction follows prep.ele', () => {
    const calc = buildCalc()
    const physical = readRow(calc, 'Keqing', 'normal_0')
    expect(readRow(calc, 'Keqing', 'normal_0', 'physical')).toBeCloseTo(physical, 8)
    const pyro = readRow(calc, 'Keqing', 'normal_0', 'pyro', 'none')
    // Pyro DMG% writer applies only after the override.
    expect(pyro).toBeGreaterThan(physical)
    // physical -> pyro opens Vaporize; pyro -> physical closes it.
    expect(readRow(calc, 'Keqing', 'normal_0', 'pyro', 'vaporize')).toBeGreaterThan(pyro)
    expect(readRow(calc, 'Keqing', 'normal_0', 'physical', 'vaporize')).toBeCloseTo(
      physical,
      8
    )
  })

  test('Candace team hydro is overridden to another element and to physical', () => {
    const calc = buildCalc('Keqing', { candace: true })
    const hydro = readRow(calc, 'Keqing', 'normal_0')
    expect(readRow(calc, 'Keqing', 'normal_0', 'hydro')).toBeCloseTo(hydro, 8)
    // Pyro pin picks up the Pyro DMG% writer hydro does not.
    expect(readRow(calc, 'Keqing', 'normal_0', 'pyro')).toBeGreaterThan(hydro)
    expect(readRow(calc, 'Keqing', 'normal_0', 'physical')).not.toBeCloseTo(hydro, 4)
  })

  test('Hu Tao E nonOverridable pyro cannot be pinned down', () => {
    const calc = buildCalc('HuTao', { hutaoE: true })
    const pyro = readRow(calc, 'HuTao', 'normal_0')
    expect(readRow(calc, 'HuTao', 'normal_0', 'physical')).toBeCloseTo(pyro, 8)
    expect(readRow(calc, 'HuTao', 'normal_0', 'cryo')).toBeCloseTo(pyro, 8)
  })

  test('listing-local electro twin ignores the pin', () => {
    const calc = buildCalc()
    const electro = readRow(calc, 'Keqing', 'normal_0_electro')
    expect(readRow(calc, 'Keqing', 'normal_0_electro', 'pyro')).toBeCloseTo(electro, 8)
  })
})
