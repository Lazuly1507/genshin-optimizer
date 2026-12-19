import type { ICharacter, IWeapon } from '@genshin-optimizer/gi/good'
import { BennettCompiledEntries } from '../../../../tools/lunaris-sync/data/generated-formulas/Bennett'
import { FurinaCompiledEntries } from '../../../../tools/lunaris-sync/data/generated-formulas/Furina'
import { NahidaCompiledEntries } from '../../../../tools/lunaris-sync/data/generated-formulas/Nahida'
import { RaidenShogunCompiledEntries } from '../../../../tools/lunaris-sync/data/generated-formulas/RaidenShogun'
import { ShenheCompiledEntries } from '../../../../tools/lunaris-sync/data/generated-formulas/Shenhe'
import { conditionalEntries, own, ownBuff, reader, register } from './data/util'
import { genshinCalculatorWithEntries } from './index'
import {
  artifactsData,
  charData,
  pandoContextEntries,
  teamData,
  weaponData,
  withMember,
} from './util'

const char = (key: string, talent = { auto: 10, skill: 10, burst: 10 }): ICharacter =>
  ({
    key,
    level: 90,
    talent,
    ascension: 6,
    constellation: 0,
  }) as ICharacter

const weapon = (key: string): IWeapon =>
  ({
    key,
    level: 90,
    ascension: 6,
    refinement: 1,
    location: '',
    lock: false,
  }) as IWeapon

describe('Differential Verification: Compiled Pando AST vs Hand-written Sheets', () => {
  test('Bennett Q: compiled Base ATK buff matches hand-written Bennett.ts (< 1e-6)', () => {
    const baseData = [
      ...teamData(['0', '1']),
      ...pandoContextEntries({ memberKeys: ['0', '1'], activeMember: '1' }),
      ...withMember(
        '0',
        ...charData(char('Bennett')),
        ...weaponData(weapon('FavoniusSword')),
        ...artifactsData([])
      ),
      ...withMember(
        '1',
        ...charData(char('Amber')),
        ...weaponData(weapon('FavoniusWarbow')),
        ...artifactsData([])
      ),
      ownBuff.common.critMode.add('avg'),
    ]

    const prodOff = genshinCalculatorWithEntries(baseData)
    const prodOn = genshinCalculatorWithEntries([
      ...baseData,
      conditionalEntries('Bennett', '0', null)('activeInArea', 1),
    ])

    const compBase = [
      ...baseData,
      ...withMember(
        '0',
        reader.sheet('agg').reread(reader.sheet('BennettCompiled')),
        ...register('BennettCompiled' as never, ...BennettCompiledEntries)
      ),
    ]
    const compOff = genshinCalculatorWithEntries(compBase)
    const compOn = genshinCalculatorWithEntries([
      ...compBase,
      conditionalEntries('Bennett', '0', null)('inspiration_field', 1),
    ])

    const prodOffVal = prodOff.withTag({ src: '1' }).compute(own.final.atk).val
    const prodOnVal = prodOn.withTag({ src: '1' }).compute(own.final.atk).val
    const compOffVal = compOff.withTag({ src: '1' }).compute(own.final.atk).val
    const compOnVal = compOn.withTag({ src: '1' }).compute(own.final.atk).val

    expect(prodOffVal, 'prodOffVal').toBeGreaterThan(0)
    expect(prodOnVal, 'prodOnVal').toBeGreaterThan(0)
    expect(compOffVal, 'compOffVal').toBeGreaterThan(0)
    expect(compOnVal, 'compOnVal').toBeGreaterThan(0)

    const prodDelta = prodOnVal - prodOffVal
    const compDelta = compOnVal - compOffVal

    expect(prodDelta).toBeGreaterThan(600)
    expect(Math.abs(compDelta - prodDelta)).toBeLessThan(1e-6)
  })

  test('Shenhe E: compiled Icy Quill flat Cryo DMG matches hand-written Shenhe.ts (< 1e-6)', () => {
    const baseData = [
      ...teamData(['0', '1']),
      ...pandoContextEntries({ memberKeys: ['0', '1'], activeMember: '1' }),
      ...withMember(
        '0',
        ...charData(char('Shenhe')),
        ...weaponData(weapon('FavoniusLance')),
        ...artifactsData([])
      ),
      ...withMember(
        '1',
        ...charData(char('Ganyu')),
        ...weaponData(weapon('FavoniusWarbow')),
        ...artifactsData([])
      ),
      ownBuff.common.critMode.add('avg'),
    ]

    const prodOff = genshinCalculatorWithEntries(baseData)
    const prodOn = genshinCalculatorWithEntries([
      ...baseData,
      conditionalEntries('Shenhe', '0', null)('quill', 1),
    ])

    const compBase = [
      ...baseData,
      ...withMember(
        '0',
        reader.sheet('agg').reread(reader.sheet('ShenheCompiled')),
        ...register('ShenheCompiled' as never, ...ShenheCompiledEntries)
      ),
    ]
    const compOff = genshinCalculatorWithEntries(compBase)
    const compOn = genshinCalculatorWithEntries([
      ...compBase,
      conditionalEntries('Shenhe', '0', null)('icy_quill', 1),
    ])

    // Quill is move-tagged in prod (five quill moves); read in Skill. The
    // compiled fixture is untagged and still matches a move-tagged read.
    const prodOffVal = prodOff.withTag({ src: '1', move: 'skill' }).compute(own.formula.base.cryo).val
    const prodOnVal = prodOn.withTag({ src: '1', move: 'skill' }).compute(own.formula.base.cryo).val
    const compOffVal = compOff.withTag({ src: '1', move: 'skill' }).compute(own.formula.base.cryo).val
    const compOnVal = compOn.withTag({ src: '1', move: 'skill' }).compute(own.formula.base.cryo).val

    expect(prodOffVal, 'prodOffVal').toBeGreaterThanOrEqual(0)
    expect(prodOnVal, 'prodOnVal').toBeGreaterThan(0)
    expect(compOffVal, 'compOffVal').toBeGreaterThanOrEqual(0)
    expect(compOnVal, 'compOnVal').toBeGreaterThan(0)

    const prodDelta = prodOnVal - prodOffVal
    const compDelta = compOnVal - compOffVal

    expect(prodDelta).toBeGreaterThan(500)
    expect(Math.abs(compDelta - prodDelta)).toBeLessThan(1e-6)
  })

  test('Nahida A4: compiled EM threshold/cap DMG & CRIT Rate match hand-written Nahida.ts (< 1e-6)', () => {
    for (const em of [150, 800, 1200]) {
      const baseData = [
        ...teamData(['0']),
        ...pandoContextEntries({ memberKeys: ['0'], activeMember: '0' }),
        ...withMember(
          '0',
          ...charData(char('Nahida')),
          ...weaponData(weapon('ApprenticesNotes')),
          ...artifactsData([{ set: 'DeepwoodMemories', stats: [{ key: 'eleMas', value: em }] }])
        ),
        ownBuff.common.critMode.add('avg'),
      ]

      const prodCalc = genshinCalculatorWithEntries(baseData)
      const compCalc = genshinCalculatorWithEntries([
        ...baseData,
        ...withMember(
          '0',
          reader.sheet('agg').reread(reader.sheet('NahidaCompiled')),
          ...register('NahidaCompiled' as never, ...NahidaCompiledEntries)
        ),
      ])

      const dmgDelta =
        compCalc.compute(own.premod.dmg_.withTag({ src: '0' })).val -
        prodCalc.compute(own.premod.dmg_.withTag({ src: '0' })).val
      const critDelta =
        compCalc.compute(own.premod.critRate_.withTag({ src: '0' })).val -
        prodCalc.compute(own.premod.critRate_.withTag({ src: '0' })).val

      const actualEm = prodCalc.compute(own.final.eleMas.withTag({ src: '0' })).val
      const excessEm = Math.max(actualEm - 200, 0)
      const expectedA4Dmg = Math.min(excessEm * 0.001, 0.8)
      const expectedA4Crit = Math.min(excessEm * 0.0003, 0.24)

      expect(Math.abs(dmgDelta - expectedA4Dmg)).toBeLessThan(1e-6)
      expect(Math.abs(critDelta - expectedA4Crit)).toBeLessThan(1e-6)
    }
  })

  test('Furina Ousia/Pneuma modeCondition & step scaling match Furina.ts (< 1e-6)', () => {
    const baseData = [
      ...teamData(['0']),
      ...pandoContextEntries({ memberKeys: ['0'], activeMember: '0' }),
      ...withMember(
        '0',
        ...charData(char('Furina')),
        ...weaponData(weapon('DullBlade')),
        ...artifactsData([{ set: 'GoldenTroupe', stats: [{ key: 'hp_', value: 0.466 }] }])
      ),
      ownBuff.common.critMode.add('avg'),
    ]

    const prodCalc = genshinCalculatorWithEntries(baseData)
    const compBase = [
      ...baseData,
      ...withMember(
        '0',
        reader.sheet('agg').reread(reader.sheet('FurinaCompiled')),
        ...register('FurinaCompiled' as never, ...FurinaCompiledEntries)
      ),
    ]
    const compOusia = genshinCalculatorWithEntries([
      ...compBase,
      conditionalEntries('Furina', '0', null)('arkhe_mode', 1),
    ])
    const compPneuma = genshinCalculatorWithEntries([
      ...compBase,
      conditionalEntries('Furina', '0', null)('arkhe_mode', 2),
    ])

    const prodHp = prodCalc.withTag({ src: '0' }).compute(own.final.hp).val
    const expectedOusiaDmg = Math.min((prodHp / 1000) * 0.007, 0.28)
    const expectedPneumaHeal = Math.min((prodHp / 1000) * 0.004, 0.16)

    const ousiaDmgDelta =
      compOusia.withTag({ src: '0' }).compute(own.premod.dmg_).val -
      prodCalc.withTag({ src: '0' }).compute(own.premod.dmg_).val
    const ousiaHealDelta =
      compOusia.withTag({ src: '0' }).compute(own.premod.incHeal_).val -
      prodCalc.withTag({ src: '0' }).compute(own.premod.incHeal_).val

    const pneumaDmgDelta =
      compPneuma.withTag({ src: '0' }).compute(own.premod.dmg_).val -
      prodCalc.withTag({ src: '0' }).compute(own.premod.dmg_).val
    const pneumaHealDelta =
      compPneuma.withTag({ src: '0' }).compute(own.premod.incHeal_).val -
      prodCalc.withTag({ src: '0' }).compute(own.premod.incHeal_).val

    expect(Math.abs(ousiaDmgDelta - expectedOusiaDmg)).toBeLessThan(1e-6)
    expect(Math.abs(ousiaHealDelta)).toBeLessThan(1e-6)
    expect(Math.abs(pneumaDmgDelta)).toBeLessThan(1e-6)
    expect(Math.abs(pneumaHealDelta - expectedPneumaHeal)).toBeLessThan(1e-6)
  })

  test('Raiden Shogun A4: compiled percentage-stat threshold/step matches RaidenShogun.ts (< 1e-6)', () => {
    const baseData = [
      ...teamData(['0']),
      ...pandoContextEntries({ memberKeys: ['0'], activeMember: '0' }),
      ...withMember(
        '0',
        ...charData(char('RaidenShogun')),
        ...weaponData(weapon('BeginnerProtector')),
        ...artifactsData([
          { set: 'EmblemOfSeveredFate', stats: [{ key: 'enerRech_', value: 0.518 }] },
          { set: 'EmblemOfSeveredFate', stats: [] },
        ])
      ),
      ownBuff.common.critMode.add('avg'),
    ]

    const prodCalc = genshinCalculatorWithEntries(baseData)
    const compCalc = genshinCalculatorWithEntries([
      ...baseData,
      ...withMember(
        '0',
        ...register('custom', ...RaidenShogunCompiledEntries)
      ),
    ])

    const prodElectroDmg = prodCalc.withTag({ src: '0' }).compute(own.premod.dmg_.electro).val
    const compElectroDmg = compCalc.withTag({ src: '0' }).compute(own.premod.dmg_.electro).val
    const compElectroDmgDelta = compElectroDmg - prodElectroDmg
    const actualEr = prodCalc.withTag({ src: '0' }).compute(own.final.enerRech_).val
    const expectedA4 = Math.max(actualEr - 1, 0) * 100 * 0.004

    expect(actualEr).toBeGreaterThan(1.0)
    expect(Math.abs(compElectroDmgDelta - expectedA4)).toBeLessThan(1e-6)
  })
})
