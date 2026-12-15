import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '..', '..', '..')
const read = (p: string) => readFileSync(join(root, p), 'utf8')
const charSheet = (k: string) =>
  read(`libs/gi/sheets/src/Characters/${k}/index.tsx`)
const weaponSheet = (k: string) =>
  read(`libs/gi/sheets/src/Weapons/Polearm/${k}/index.tsx`)

// Effect matrix: every conditional beta effect must have a tick (cond key)
// in its sheet. Always-on effects are asserted via their data node names.
const matrix: Record<string, { conds: string[]; nodes: string[] }> = {
  Xiao: {
    conds: ['c2BetaStack'],
    nodes: ['c1EnergyText', 'c4ReductionText', 'featheredFight'],
  },
  Zhongli: {
    conds: ['empyreanRes', 'c2BetaShield', 'c4BetaHp', 'dongTam', 'c1TwoSteles'],
    nodes: ['empyreanResonance', 'c4Beta_burst_dmg_'],
  },
  Chongyun: { conds: ['c6Beta', 'inField'], nodes: ['spiritBlade'] },
  Ganyu: {
    conds: ['c1Beta', 'c2Beta', 'c6Beta'],
    nodes: ['bloomDuoExtra', 'bloomSolo', 'enlightenedTarget'],
  },
  Keqing: {
    conds: ['c1Beta', 'c4Beta'],
    nodes: ['starslash', 'afterBurstEleMas', 'enlightenedTarget'],
  },
  HuTao: {
    conds: ['c1BetaStacks', 'c2Beta', 'c6Beta'],
    nodes: ['enlightenedTarget', 'paramitaAccord'],
  },
  Yanfei: { conds: ['sealedVerdict', 'c6BetaSeals'], nodes: ['verdict_charged_dmg_'] },
  Yelan: {
    conds: ['c1Beta', 'c2BetaHits'],
    nodes: ['exquisiteBarb', 'charged_dmg_: grandBarb_charged_dmg_'],
  },
  Shenhe: {
    conds: ['c6Beta'],
    nodes: ['enlightenedTarget', 'makeBetaAsc4All_dmg_', 'c4Beta_skill_critRate_'],
  },
  Xianyun: {
    conds: ['c6Beta', 'grandResEle'],
    nodes: ['enlightenedTarget', 'c2BetaTeamAtk_'],
  },
  Pingmo: { conds: [], nodes: ['betaSections'] },
  Qingping: { conds: [], nodes: ['betaSections'] },
}

describe('beta effect matrix: ticks and data nodes exist', () => {
  for (const [key, exp] of Object.entries(matrix)) {
    it(`${key} has its conditional ticks and data nodes`, () => {
      const src = charSheet(key)
      for (const c of exp.conds) expect(src).toContain(`'${c}'`)
      for (const n of exp.nodes) expect(src).toContain(n)
      // Accord/Grand Accord sections present for every beta character
      expect(src).toContain('betaSections')
    })
  }

  it('beta polearms have ticks for conditional buffs', () => {
    const carpio = weaponSheet('BetaPoleCarpio')
    expect(carpio).toContain("'adeptalMelody'")
    expect(carpio).toContain("'adeptalCadence'")
    const jiegui = weaponSheet('BetaPoleJiegui')
    expect(jiegui).toContain("'geoContract'")
    expect(jiegui).toContain('hp_')
  })

  it('team Accord toggles OR with personal toggles, no double count', () => {
    const beta = read('libs/gi/sheets/src/Characters/beta.ts')
    expect(beta).toContain("teamBetaAccordPath = ['resonance', 'BetaAccord']")
    expect(beta).toContain(
      "teamBetaGrandAccordPath = ['resonance', 'BetaGrandAccord']"
    )
    expect(beta).toContain('max(equal(condAccord')
    expect(beta).toContain('max(equal(condGrandAccord')
    const resonance = read('libs/gi/sheets/src/Resonance.tsx')
    expect(resonance).toContain('enlightenmentSheet')
    expect(resonance).toContain('teamBetaAccordPath')
    const display = read(
      'libs/gi/page-team/src/TeamSetting/ResonanceDisplay.tsx'
    )
    expect(display).toContain('enlightenmentSheet')
  })

  it('enlightened-only buffs are filtered to Enlightened recipients', () => {
    const beta = read('libs/gi/sheets/src/Characters/beta.ts')
    expect(beta).toContain('enlightenedTarget')
    for (const k of ['Pingmo', 'Qingping', 'HuTao', 'Xianyun'])
      expect(beta).toContain(`'${k}'`)
  })

  it('audit fixes: accord gates and active-character recipients', () => {
    const zhongli = charSheet('Zhongli')
    // Empyrean resonance + RES shred gated by Accord, not beta alone
    expect(zhongli).toContain("'accord'\n      ),\n      sum(")
    expect(zhongli).toContain('const grandShield_ = equal(input.activeCharKey, target.charKey')
    const c2seg = zhongli.slice(zhongli.indexOf('c2Beta_all_dmg_'), zhongli.indexOf('c4Beta_burst_dmg_'))
    expect(c2seg).not.toContain('activeCharKey')
    const ganyu = charSheet('Ganyu')
    expect(ganyu).toContain("dmBeta.bloomDuoMulti),\n      'accord'")
    expect(ganyu).toContain("dmBeta.bloomSoloMulti),\n      'accord'")
    const xianyun = charSheet('Xianyun')
    expect(xianyun).not.toContain('inactiveCharBuff(')
  })
})
