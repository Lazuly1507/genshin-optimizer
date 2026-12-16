import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '..', '..', '..')
const read = (p: string) => readFileSync(join(root, p), 'utf8')
const json = (p: string) => JSON.parse(read(p))

// Regression audit for blank-label display fields (James, 2026-12-16):
// Zhongli A1 showed "25%" with no label because nodeP1 sits inside
// teamBuff shield_: sum(nodeP1, grandShield_), so inferInfoMut never
// attached display info to the summand. Runtime audit of every beta
// sheet field (808 fields) found 35 blank-label rows before the fix and
// 0 after. This static audit approximates that check: a bare
// `{ node: someNode }` display field is only safe when the node is
// assigned directly to a data path (inferInfoMut labels it) or wrapped
// in infoMut somewhere. Summands inside sum/max/min must carry infoMut.
const betaSheets = [
  ...[
    'Xiao',
    'Zhongli',
    'Chongyun',
    'Ganyu',
    'Keqing',
    'HuTao',
    'Yanfei',
    'Yelan',
    'Shenhe',
    'Xianyun',
    'Pingmo',
    'Qingping',
  ].map((c) => `libs/gi/sheets/src/Characters/${c}/index.tsx`),
  'libs/gi/sheets/src/Weapons/Polearm/BetaPoleCarpio/index.tsx',
  'libs/gi/sheets/src/Weapons/Polearm/BetaPoleJiegui/index.tsx',
  'libs/gi/sheets/src/Resonance.tsx',
]

describe('beta label audit: no blank-label display fields', () => {
  it('every bare node field is data-assigned or infoMut-labelled', () => {
    const offenders: string[] = []
    for (const rel of betaSheets) {
      const src = read(rel)
      const fields = new Set(
        [...src.matchAll(/\{\s*node:\s*([A-Za-z_$][\w$]*)\s*\}/g)].map(
          (m) => m[1]
        )
      )
      const direct = new Set(
        [...src.matchAll(/[\w$]+:\s*([A-Za-z_$][\w$]*)\s*[,}]/g)].map(
          (m) => m[1]
        )
      )
      const mutated = new Set(
        [...src.matchAll(/infoMut\(\s*([A-Za-z_$][\w$]*)/g)].map((m) => m[1])
      )
      for (const f of fields)
        if (!direct.has(f) && !mutated.has(f)) offenders.push(`${rel}: ${f}`)
    }
    expect(offenders).toEqual([])
  })

  it('Zhongli A1 shield field carries shield_ label info', () => {
    const src = read('libs/gi/sheets/src/Characters/Zhongli/index.tsx')
    expect(src).toContain(
      "infoMut(nodeP1, { path: 'shield_', isTeamBuff: true })"
    )
    for (const lang of ['vi', 'en', 'chs']) {
      const stat = json(
        `libs/gi/dm-localization/assets/locales/${lang}/statKey_gen.json`
      )
      expect(stat.shield_, lang).toBeTruthy()
    }
    const vi = json('libs/gi/dm-localization/assets/locales/vi/statKey_gen.json')
    expect(vi.shield_).toBe('Hiệu quả khiên')
  })

  it('previously blank summand fields carry path info', () => {
    const checks: Array<[string, string]> = [
      ['Keqing', "infoMut(c6Electro_dmg_, { path: 'electro_dmg_' })"],
      ['HuTao', "infoMut(critRateTeam_1Disp, { name: ct.ch('betaUi.critOtherText'), path: 'critRate_', isTeamBuff: true })"],
      ['HuTao', "infoMut(critRateTeam_2Disp, { name: ct.ch('betaUi.critOtherText'), path: 'critRate_', isTeamBuff: true })"],
      ['Yanfei', "infoMut(p1_pyro_dmg_, { path: 'pyro_dmg_' })"],
      ['Yanfei', "infoMut(afterBurst_charged_dmg_, { path: 'charged_dmg_' })"],
      ['Yanfei', "infoMut(c2EnemyHp_critRate_, { path: 'charged_critRate_' })"],
      ['Shenhe', "infoMut(nodeAsc4Press_skill_dmg_, { path: 'skill_dmg_', isTeamBuff: true })"],
      ['Shenhe', "infoMut(nodeAsc4Hold_plunging_dmg_, { path: 'plunging_dmg_', isTeamBuff: true })"],
      ['Pingmo', 'infoMut(c1Panorama_atk_, { path: "atk_" })'],
      ['Pingmo', 'infoMut(c6_critDMG_, { path: "critDMG_" })'],
      ['Pingmo', 'infoMut(c6_normal_dmgInc, { path: "normal_dmgInc" })'],
      ['Qingping', 'infoMut(blackstone_skill_dmgInc, { path: "skill_dmgInc" })'],
      ['Qingping', 'infoMut(p2_skill_dmgInc, { path: "skill_dmgInc" })'],
      ['Qingping', 'infoMut(c2_all_dmg_, { path: "all_dmg_" })'],
      ['Qingping', 'triStates(tri_all_dmg_, "all_dmg_")'],
      ['Qingping', 'triStates(tri_critRate_, "critRate_")'],
      ['Qingping', 'triStates(tri_enerRech_, "enerRech_")'],
    ]
    for (const [char, needle] of checks)
      expect(
        read(`libs/gi/sheets/src/Characters/${char}/index.tsx`).replace(/\s+/g, ' ').replace(/, }/g, ' }'),
        char
      ).toContain(needle.replace(/\s+/g, ' ').replace(/, }/g, ' }'))
  })

  it('inferInfoMut propagates stat info to sum/max/min summands', () => {
    const api = read('libs/gi/wr/src/api.ts')
    expect(api).toContain("['add', 'max', 'min'].includes(node.operation)")
    expect(api).toContain('node.operands?.forEach(propagate)')
  })

  it('skill/burst boost and plunging impact labels localized vi/en/chs', () => {
    for (const lang of ['vi', 'en', 'chs']) {
      const stat = json(
        `libs/gi/dm-localization/assets/locales/${lang}/statKey_gen.json`
      )
      for (const p of ['skillBoost', 'burstBoost', 'plunging_impact_dmgInc'])
        expect(stat[p], `${lang}:${p}`).toBeTruthy()
    }
    const resolve = read('libs/gi/ui/src/util/resolveInfo.tsx')
    for (const p of ['skillBoost', 'burstBoost', 'plunging_impact_dmgInc'])
      expect(resolve).toContain(`'${p}'`)
    const vi = json('libs/gi/dm-localization/assets/locales/vi/statKey_gen.json')
    expect(vi.skillBoost).toContain('Kỹ Năng Nguyên Tố')
    expect(vi.burstBoost).toContain('Kỹ Năng Nộ')
  })
})
