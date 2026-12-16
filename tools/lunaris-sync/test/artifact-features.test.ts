import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '..', '..', '..')
const read = (p: string) => readFileSync(join(root, p), 'utf8')
const json = (p: string) => JSON.parse(read(p))

describe('Hu Tao passive1 beta recipient scope', () => {
  const sheet = read('libs/gi/sheets/src/Characters/HuTao/index.tsx')

  it('beta crit rate includes Hu Tao herself (所有启玄角色)', () => {
    // No self-exclusion wrapper around the beta node.
    expect(sheet).toContain(
      'const critRateTeamBeta = enlightenedTarget(critRateTeamBetaDisp)'
    )
    expect(sheet).not.toMatch(
      /critRateTeamBeta = unequal\(\s*key,\s*target\.charKey/
    )
  })

  it('official after-Paramita buff still excludes Hu Tao (其他角色)', () => {
    expect(sheet).toContain(
      'const critRateTeam_1 = unequal(key, target.charKey, critRateTeam_1Disp'
    )
  })

  it('beta node is gated by beta toggle and Paramita toggle', () => {
    const disp = sheet.slice(sheet.indexOf('critRateTeamBetaDisp'))
    expect(disp).toContain('betaGate(')
    expect(disp).toContain("equal('on', condAfterlife")
  })

  it('official and beta do not stack (max)', () => {
    expect(sheet).toContain('max(critRateTeam_1, critRateTeamBeta)')
  })

  it('vi description and note clarify Hu Tao is included', () => {
    const gen = json(
      'libs/gi/dm-localization/assets/locales/vi/char_HuTao_gen.json'
    )
    expect(gen.passive1.betaDescription['1']).toContain('bao gồm Hu Tao')
    const ui = json('libs/gi/localization/assets/locales/vi/char_HuTao.json')
    expect(ui.betaUi.p1NoteText).toContain('gồm Hu Tao')
  })

  it('chs source text keeps the decisive wording', () => {
    const gen = json(
      'libs/gi/dm-localization/assets/locales/chs/char_HuTao_gen.json'
    )
    expect(gen.passive1.betaDescription['0']).toContain('其他角色')
    expect(gen.passive1.betaDescription['1']).toContain('所有启玄角色')
  })
})

describe('artifact feature locale keys', () => {
  it('required 4pc keys exist in vi/en/chs', () => {
    for (const lang of ['vi', 'en', 'chs']) {
      const d = json(
        `libs/gi/localization/assets/locales/${lang}/page_character_optimize.json`
      )
      for (const key of [
        'title',
        'desc',
        'none',
        'clear',
        'badge',
        'warnSlots',
        'excludedNote',
      ])
        expect(d.artSetConfig.required[key], `${lang}.${key}`).toBeTruthy()
    }
  })

  it('quick create keys exist in vi/en/chs', () => {
    for (const lang of ['vi', 'en', 'chs']) {
      const d = json(
        `libs/gi/localization/assets/locales/${lang}/artifact.json`
      )
      for (const key of [
        'button',
        'title',
        'desc',
        'set',
        'rarity',
        'level',
        'mainStat',
        'substat',
        'emptySubstat',
        'value',
        'save',
        'saveEquip',
        'cancel',
        'saved',
      ])
        expect(d.quickCreate[key], `${lang}.${key}`).toBeTruthy()
      for (const key of [
        'duplicateSubstat',
        'substatEqualsMain',
        'valueRange',
        'valueMissing',
        'tooFewSubstats',
        'levelRange',
        'setSlot',
      ])
        expect(d.quickCreate.error[key], `${lang}.error.${key}`).toBeTruthy()
    }
  })
})

describe('beta audit 2026-12-16 recipient/field-scope regressions', () => {
  const sheet = (name: string) =>
    read(`libs/gi/sheets/src/Characters/${name}/index.tsx`)

  it('Ganyu ele DMG clause does not inherit Burst AoE limit', () => {
    const s = sheet('Ganyu')
    const seg = s.slice(s.indexOf('makeBetaEleDmg_'), s.indexOf('c4BetaDelta'))
    expect(seg).not.toContain('condA4')
    expect(seg).toContain('enlightenedTarget')
  })

  it('Zhongli C2 Accord has no invented active-field gate', () => {
    const s = sheet('Zhongli')
    const seg = s.slice(s.indexOf('c2Beta_all_dmg_'), s.indexOf('c4Beta_burst_dmg_'))
    expect(seg).not.toContain('activeCharKey')
    expect(seg).toContain("equal(condSkill, 'on'")
    expect(s).not.toContain('c2BetaShield')
  })

  it('Shenhe C6 Accord critDMG covers plunge/skill/burst triggers', () => {
    const s = sheet('Shenhe')
    for (const k of ['plunging_critDMG_', 'skill_critDMG_', 'burst_critDMG_'])
      expect(s).toContain(k)
  })

  it('Pingmo normal-type Cleansing requires holder active, skill/burst off-field', () => {
    const s = sheet('Pingmo')
    expect(s).toMatch(/normal_dmgInc = equal\(\s*input\.activeCharKey,\s*key/)
    expect(s).toMatch(/team_normal_dmgInc = equal\(\s*input\.activeCharKey,\s*target\.charKey/)
    expect(s).toMatch(/skill_dmgInc = unequal\(\s*input\.activeCharKey,\s*key/)
  })

  it('Pingmo Cleansing consumes 1 stack per hit, held stacks do not multiply', () => {
    // Glossary 涤尘: max 5 stacks / 20s, each qualifying hit consumes 1
    // stack (per opponent). Per-hit flat DMG is one stack only.
    const s = sheet('Pingmo')
    expect(s).toContain('cleansingActive')
    expect(s).not.toMatch(/2: constant\(2\)/)
    expect(s).not.toMatch(/5: constant\(5\)/)
    for (const lang of ['vi', 'en', 'chs']) {
      const ui = json(
        `libs/gi/localization/assets/locales/${lang}/char_Pingmo.json`
      )
      expect(ui.betaUi.cleansingNote).toContain('5')
      expect(ui.betaUi.cleansingNote).toContain('20')
    }
    const vi = json('libs/gi/localization/assets/locales/vi/char_Pingmo.json')
    expect(vi.betaUi.cleansingCond).toContain('tiêu hao 1 tầng')
    expect(vi.betaUi.cleansingNote).toContain('không nhân theo số tầng')
  })

  it('Chongyun Spirit Blade requires skill field active', () => {
    const s = sheet('Chongyun')
    const seg = s.slice(s.indexOf('spiritBlade:'), s.indexOf('spiritBlade:') + 500)
    expect(s).toContain("equal(condSkill, 'activeInArea', 1)")
    expect(seg).toContain('fieldOn')
  })

  it('Keqing C1 beta requires Accord (Stormscar only exists via Accord)', () => {
    const s = sheet('Keqing')
    const seg = s.slice(s.indexOf('c1Beta_electro_dmg_'), s.indexOf('condC4Beta'))
    expect(seg).toContain('conds.accordOn')
    expect(seg).not.toContain('max(conds.accordOn')
  })

  it('Hu Tao C6 beta follows official C6 toggle, no manual duplicate', () => {
    const s = sheet('HuTao')
    expect(s).not.toContain("'c6Beta'")
    expect(s).toContain('const critRate_ = critRateOfficial_')
    expect(s).toContain('burstRegenSingle')
  })

  it('passive buffs follow root toggle, not manual Bonus Stats', () => {
    // Pingmo Panorama teamBuff auto-applies to teammates (Yelan hydro
    // +40% at cap); manual hydro_dmg_ 40 in Bonus Stats double-counts.
    const p = sheet('Pingmo')
    expect(p).toContain('panoramaOn')
    expect(p).toContain('condC6BurstEarly')
    expect(p).toContain('...p2EleDmg')
    expect(Math.min(2500 * 0.00016, 0.4)).toBe(0.4)
    const vi = json('libs/gi/localization/assets/locales/vi/char_Pingmo.json')
    expect(vi.betaUi.p2Cond).toContain('Buff Khác')
    const y = json('libs/gi/localization/assets/locales/vi/char_Yelan.json')
    expect(y.betaUi.a4TimeCond).toContain('Buff Khác')
  })

  it('Grand Accord labels state 8s trigger / 30s / 18s ICD in vi/en/chs', () => {
    for (const lang of ['vi', 'en', 'chs']) {
      const d = json(
        `libs/gi/localization/assets/locales/${lang}/char_HuTao.json`
      )
      expect(d.beta.grandAccordName).toContain('8')
      expect(d.beta.grandAccordName).toContain('18')
    }
  })
})

describe('7.3 artifact sets Epochal Advent / Empyrean Sojourn', () => {
  const artSheet = (k: string) =>
    readFileSync(
      join(root, `libs/gi/sheets/src/Artifacts/${k}/index.tsx`),
      'utf8'
    )
  it('Epochal crit is cryo-only plus Stellar Glimmer extra, tick-gated', () => {
    const s = artSheet('EpochalAdvent')
    expect(s).toContain('cryo_critRate_')
    expect(s).toContain('stellarconduct_critRate_')
    expect(s).toContain('stellarswirl_critRate_')
    expect(s).not.toContain('premod: {\n    critRate_')
    expect(s).toContain("cond(key, 'undyingRadiance')")
  })
  it('Empyrean official 4pc skill/burst 25% unconditional, ER 2pc', () => {
    const s = artSheet('EmpyreanSojourn')
    expect(s).toContain('enerRech_')
    expect(s).toContain('skill_dmg_')
    expect(s).toContain('burst_dmg_')
  })
  it('Empyrean beta 7.3.50 team buff: Enlightened-only, tick, non-stack', () => {
    const s = artSheet('EmpyreanSojourn')
    // Beta clause exists in 7.3.50 detail payload, not in 7.3.0; the
    // artifact list is identical between versions, so list-diff sync
    // missed it. Tick-gated teamBuff, Enlightened recipients only.
    expect(s).toMatch(/cond\(key, ['"]set4Beta['"]\)/)
    expect(s).toContain('enlightenedTarget')
    expect(s).toContain('teamBuff: true')
    expect(s).toMatch(/nonStackBuff\(\s*['"]empyrean4['"]/)
    expect(s).toContain('percent(0.3)')
    expect(s).not.toContain('physical_dmg_')
    for (const lang of ['vi', 'en', 'chs']) {
      const label = json(
        `libs/gi/localization/assets/locales/${lang}/artifact_EmpyreanSojourn.json`
      )
      expect(label.condName).toContain('Beta 7.3.50')
      const desc = json(
        `libs/gi/dm-localization/assets/locales/${lang}/artifact_EmpyreanSojourn_gen.json`
      )
      expect(desc.setEffects['4']).toContain('Beta 7.3.50')
    }
    const vi = json(
      'libs/gi/localization/assets/locales/vi/artifact_EmpyreanSojourn.json'
    )
    expect(vi.condName).toContain('Khải Huyền')
    expect(vi.condName).toContain('hậu trường')
  })
  it('both sets registered in consts and stats with 4/5 rarities', () => {
    const consts = readFileSync(
      join(root, 'libs/gi/consts/src/artifact.ts'),
      'utf8'
    )
    const stats = json('libs/gi/stats/src/allStat_gen.json')
    for (const k of ['EpochalAdvent', 'EmpyreanSojourn']) {
      expect(consts).toContain(`'${k}'`)
      expect(stats.art.data[k].rarities).toEqual([4, 5])
      expect(stats.art.data[k].slots).toHaveLength(5)
    }
  })
})

describe('team16 audit display regressions', () => {
  it('Hu Tao crit toggle labels state recipient', () => {
    const vi = json('libs/gi/localization/assets/locales/vi/char_HuTao.json')
    expect(vi.paramita.enter).toContain('Hu Tao')
    expect(vi.paramita.end).toContain('Hu Tao không nhận')
    expect(vi.betaUi.critOtherText).toBeTruthy()
    expect(vi.betaUi.critEnlightenedText).toBeTruthy()
  })
  it('Yelan Exquisite Throw elapsed-time selector is labeled', () => {
    for (const lang of ['vi', 'en', 'chs']) {
      const d = json(`libs/gi/localization/assets/locales/${lang}/char_Yelan.json`)
      expect(d.betaUi.a4TimeCond).toContain('15')
      expect(d.betaUi.a4TimeCond).toContain('14')
    }
    const s = read('libs/gi/sheets/src/Characters/Yelan/index.tsx')
    expect(s).toContain('betaUi.a4TimeCond')
    expect(s).toContain('maxStacks: 14')
  })
  it('independent multiplier and flat DMG labels exist vi/en/chs', () => {
    for (const lang of ['vi', 'en', 'chs']) {
      const d = json(`libs/gi/dm-localization/assets/locales/${lang}/statKey_gen.json`)
      expect(d.independentMulti).toBeTruthy()
      expect(d.dmgInc).toBeTruthy()
      const ui = json(`libs/gi/localization/assets/locales/${lang}/ui.json`)
      expect(ui.calcPrefix.total).toBeTruthy()
      expect(ui.compareTo).toBeTruthy()
    }
    const vi = json('libs/gi/dm-localization/assets/locales/vi/statKey_gen.json')
    expect(vi.dmgInc).toContain('cộng phẳng')
  })
})
