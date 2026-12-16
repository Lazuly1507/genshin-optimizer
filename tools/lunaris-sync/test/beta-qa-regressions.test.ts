import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '..', '..', '..')
const read = (p: string) => readFileSync(join(root, p), 'utf8')
const charSheet = (k: string) =>
  read(`libs/gi/sheets/src/Characters/${k}/index.tsx`)

// QA regressions found by self-audit on 2026-12-16 (James spot-checked
// several of these himself before; they must not come back).
describe('beta QA regressions: numeric scope', () => {
  it('Shenhe A4 beta replaces official split, never stacks to 30%/75%', () => {
    const src = charSheet('Shenhe')
    // per-move max(official, betaAll) + C2 delta
    expect(src.match(/max\(nodeAsc4/g)?.length).toBe(5)
    expect(src).not.toContain('{ ...betaAsc4All_dmg_ }')
    // hand check: press+beta = max(15,15)=15; +C2 delta 45 = 60 (not 75)
    expect(Math.max(0.15, 0.15) + 0.45).toBeCloseTo(0.6)
  })

  it('Keqing Starslash requires Accord (Thunderbrand only via Accord)', () => {
    const src = charSheet('Keqing')
    expect(src).toContain('prod(conds.betaOn, conds.accordOn)')
  })

  it('Keqing C4 label says Enlightened, not whole team', () => {
    const vi = read('libs/gi/localization/assets/locales/vi/char_Keqing.json')
    expect(vi).toContain('của nhân vật Khải Huyền +20%')
    expect(vi).not.toContain('của cả đội +20%')
  })

  it('Pingmo C6 critDMG only reaches Cleansing holders', () => {
    const src = charSheet('Pingmo')
    expect(src).toContain('team_c6_critDMG_')
    expect(src).toContain('critDMG_: team_c6_critDMG_')
    expect(src).toContain('critDMG_: c6_critDMG_')
  })

  it('Pingmo skill/burst Cleansing portion is off-field only', () => {
    const src = charSheet('Pingmo').replace(/\s+/g, ' ')
    expect(src).toContain('const skill_dmgInc = unequal( input.activeCharKey, key, makeCleansingInc(dm.skill.offFieldInc)')
    expect(src).toContain('const team_skill_dmgInc = unequal( input.activeCharKey, target.charKey, makeTeamCleansingInc(dm.skill.offFieldInc, "skill_dmgInc")')
  })

  it('Qingping Blackstone/passive2 flat DMG only on Capture hit', () => {
    const src = charSheet('Qingping')
    expect(src).toContain('invigorate: dmgNode("atk", dm.skill.invigorate, "skill", {')
    expect(src).toContain('skill_dmgInc: sum(blackstone_skill_dmgInc, p2_skill_dmgInc)')
    // not in global premod anymore
    const premod = src.slice(src.indexOf('premod: {', src.indexOf('export const data')))
    expect(premod.slice(0, 400)).not.toContain('skill_dmgInc: sum(blackstone')
  })

  it('Qingping Tri Cơ stacks cap at 4 without Accord, 6 with', () => {
    const src = charSheet('Qingping')
    expect(src).toContain('sum(4, prod(conds.accordOn, 2))')
  })

  it('Hu Tao passive1 official/beta critRate do not stack', () => {
    const src = charSheet('HuTao')
    expect(src).toContain('max(critRateTeam_1, critRateTeamBeta)')
  })

  it('Xiao C2 ER off-field and beta critDMG on-field are exclusive', () => {
    const src = charSheet('Xiao').replace(/\s+/g, ' ')
    expect(src).toContain('unequal( input.activeCharKey, key, equal(condC2OffField')
    expect(src).toContain('equal( input.activeCharKey, key, lookup( condC2BetaStack')
  })

  it('Zhongli Grand Accord shield only for active Đồng Tâm holder', () => {
    const src = charSheet('Zhongli')
    expect(src.replace(/\s+/g, ' ').replace(/, }/g, ' }')).toContain('equal( input.activeCharKey, target.charKey, grandShieldDisp')
  })

  it('Yelan C2 arrow Grand bonus requires Accord', () => {
    const src = charSheet('Yelan')
    expect(src).toContain('grandBarbAccord_burst_dmg_ = prod(makeGrandBarb_dmg_(), conds.accordOn)')
    expect(src).toContain('burst_dmg_: grandBarbAccord_burst_dmg_')
  })

  it('Pingmo/Qingping formulas grouped by move, no beta/ERROR section', () => {
    for (const k of ['Pingmo', 'Qingping']) {
      const src = charSheet(k)
      expect(src).not.toContain('{ beta: dmgFormulas }')
      expect(src).toContain('normal: {')
      expect(src).toContain('charged: {')
      expect(src).toContain('plunging: plungingDmgNodes')
      expect(src).toContain('skill: {')
      expect(src).toContain('burst: {')
    }
    const gen = read('tools/lunaris-sync/scripts/gen-go-beta.py')
    expect(gen).not.toContain('beta: dmgFormulas')
  })

  it('team Accord toggle also renders accord fields in character sheet', () => {
    const beta = read('libs/gi/sheets/src/Characters/beta.ts')
    expect(beta).toContain('unequal(conds.condAccord, \'on\', 1)')
    expect(beta).toContain('unequal(conds.condGrandAccord, \'on\', 1)')
  })
})

describe('beta QA regressions: display/localization', () => {
  it('hit-move stat paths localized vi/en/chs and resolved', () => {
    const paths = [
      'normal_dmg_', 'charged_dmg_', 'plunging_dmg_', 'skill_dmg_', 'burst_dmg_',
      'normal_dmgInc', 'charged_dmgInc', 'plunging_dmgInc', 'skill_dmgInc', 'burst_dmgInc',
      'normal_critRate_', 'charged_critRate_', 'skill_critRate_',
      'normal_critDMG_', 'charged_critDMG_', 'plunging_critDMG_', 'hydro_dmgInc',
    ]
    for (const lang of ['vi', 'en', 'chs']) {
      const stat = JSON.parse(read(`libs/gi/dm-localization/assets/locales/${lang}/statKey_gen.json`))
      for (const p of paths) expect(stat[p], `${lang}:${p}`).toBeTruthy()
    }
    const resolve = read('libs/gi/ui/src/util/resolveInfo.tsx')
    for (const p of paths) expect(resolve).toContain(`'${p}'`)
    const vi = JSON.parse(read('libs/gi/dm-localization/assets/locales/vi/statKey_gen.json'))
    expect(vi.skill_dmg_).toContain('Kỹ Năng Nguyên Tố')
    expect(vi.charged_critDMG_).toContain('Trọng Kích')
  })

  it('previously blank beta display rows carry path/unit info', () => {
    const checks: Array<[string, string]> = [
      ['Zhongli', "infoMut(grandShield_, { path: 'shield_', isTeamBuff: true })"],
      ['Ganyu', "infoMut(c1Beta_charged_dmg_, { path: 'charged_dmg_' })"],
      ['Ganyu', "infoMut(c6Beta_charged_critDMG_, { path: 'charged_critDMG_' })"],
      ['Keqing', "infoMut(c1Beta_electro_dmg_, { path: 'electro_dmg_' })"],
      ['HuTao', "infoMut(grand_critDMG_, { path: 'critDMG_' })"],
      ['HuTao', "infoMut(c1Beta_charged_dmgInc, { path: 'charged_dmgInc' })"],
      ['HuTao', "infoMut(c2Beta_charged_dmgInc, { path: 'charged_dmgInc' })"],
      ['Yanfei', "infoMut(grand_pyro_dmg_, { path: 'pyro_dmg_' })"],
      ['Yanfei', "infoMut(verdict_charged_dmg_, { path: 'charged_dmg_' })"],
      ['Yanfei', "infoMut(c6Beta_charged_critRate_, { path: 'charged_critRate_' })"],
      ['Yelan', 'infoMut(c2BetaA4Bonus, { path: "all_dmg_" })'],
      ['Pingmo', 'infoMut(normal_dmgInc, { path: "normal_dmgInc" })'],
      ['Pingmo', 'infoMut(grand_atk_, { path: "atk_" })'],
      ['Pingmo', 'infoMut(c1_atk_, { path: "atk_" })'],
      ['Chongyun', "infoMut(grand_skill_dmg_, { path: 'skill_dmg_' })"],
    ]
    for (const [char, needle] of checks)
      expect(charSheet(char).replace(/\s+/g, ' ').replace(/, }/g, ' }'), char).toContain(needle.replace(/\s+/g, ' ').replace(/, }/g, ' }'))
    // duplicate rows removed: conditional states no longer repeat grand fields
    expect(charSheet('Zhongli')).not.toContain('fields: [{ node: grandShieldDisp }]')
    expect(charSheet('Chongyun')).not.toContain('fields: [{ node: grand_skill_dmg_ }]')
  })

  it('EN beta descriptions match VI/CHS numbers', () => {
    const en = (c: string) => JSON.parse(read(`libs/gi/dm-localization/assets/locales/en/char_${c}_gen.json`))
    const shenhe = Object.values(en('Shenhe').constellation6.betaDescription).join(' ')
    expect(shenhe).toContain('10/15s')
    expect(shenhe).toContain('70%')
    const hutao = Object.values(en('HuTao').constellation6.betaDescription).join(' ')
    expect(hutao).toContain('grant her 1.5% CRIT DMG')
    expect(hutao).not.toContain('grant her 150% CRIT DMG')
    const xiao = en('Xiao')
    expect(xiao.passive1.betaDescription['0']).toContain('increases by 5%')
    const xiaoLocked = Object.values(xiao.lockedPassive.description).join(' ')
    expect(xiaoLocked).toContain('Max 3 stacks')
    expect(xiaoLocked).not.toContain('considerd')
    expect(Object.values(en('Yanfei').lockedPassive.description).join(' ')).not.toContain('Liyue Passive Contract')
    expect(Object.values(en('Zhongli').constellation6.betaDescription).join(' ')).not.toContain('<strong></strong>')
  })

  it('VI beta notes have no engine jargon', () => {
    for (const c of ['Xiao', 'Ganyu', 'Pingmo', 'Qingping', 'Chongyun', 'Xianyun']) {
      const vi = read(`libs/gi/localization/assets/locales/vi/char_${c}.json`)
      expect(vi, c).not.toMatch(/utility|bucket|skill_dmgInc|khu vực skill|trong burst/)
    }
    expect(read('libs/gi/localization/assets/locales/vi/elementalResonance.json')).not.toContain('Bộ Kỹ')
  })
})
