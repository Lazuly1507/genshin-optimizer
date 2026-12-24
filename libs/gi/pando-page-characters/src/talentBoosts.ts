import type { CharacterKey } from '@genshin-optimizer/gi/consts'

export type TalentKey = 'auto' | 'skill' | 'burst'

/**
 * Which talent each character's C3 / C5 raises by 3, as
 * `[c3Talent, c5Talent]` (M3.5b). This is a lightweight copy of the
 * Pando source of truth — the `ownBuff.char.<talent>.add(cmpGE(
 * constellation, 3|5, 3))` lines in `libs/gi/formula/src/data/char/*.ts`
 * — so /characters can highlight boosted talents without pulling the
 * whole formula graph (or sheets) into its chunk. `talentBoosts.test.ts`
 * re-parses those formula files and fails if this table drifts, a new
 * character is missing, or a boost changes shape.
 *
 * Aloy is absent on purpose: she has no constellations. Conditional or
 * team talent levels are NOT constellation boosts and stay out (e.g.
 * Tartaglia's passive +1 Normal Attack, Lohen's conditional +1 skill);
 * only the unconditional C3/C5 +3 is shown on the card, matching the
 * number the solver always applies at that constellation.
 */
export const constellationTalentBoosts: Partial<
  Record<CharacterKey, readonly [TalentKey, TalentKey]>
> = {
  Aino: ['burst', 'skill'],
  Albedo: ['skill', 'burst'],
  Alhaitham: ['skill', 'burst'],
  Alyosha: ['skill', 'burst'],
  Amber: ['burst', 'skill'],
  Anastasya: ['burst', 'skill'],
  Danica: ['burst', 'skill'],
  AratakiItto: ['skill', 'burst'],
  Arlecchino: ['auto', 'burst'],
  Baizhu: ['burst', 'skill'],
  Barbara: ['burst', 'skill'],
  Beidou: ['skill', 'burst'],
  Bennett: ['skill', 'burst'],
  Candace: ['burst', 'skill'],
  Charlotte: ['burst', 'skill'],
  Chasca: ['skill', 'burst'],
  Chevreuse: ['skill', 'burst'],
  Chiori: ['skill', 'burst'],
  Chongyun: ['burst', 'skill'],
  Citlali: ['skill', 'burst'],
  Clorinde: ['skill', 'burst'],
  Collei: ['skill', 'burst'],
  Columbina: ['skill', 'burst'],
  Cyno: ['burst', 'skill'],
  Dahlia: ['burst', 'skill'],
  Dehya: ['burst', 'skill'],
  Diluc: ['skill', 'burst'],
  Diona: ['burst', 'skill'],
  Dori: ['burst', 'skill'],
  Durin: ['burst', 'skill'],
  Emilie: ['skill', 'burst'],
  Escoffier: ['skill', 'burst'],
  Eula: ['burst', 'skill'],
  Faruzan: ['skill', 'burst'],
  Fischl: ['skill', 'burst'],
  Flins: ['burst', 'skill'],
  Freminet: ['auto', 'skill'],
  Furina: ['burst', 'skill'],
  Gaming: ['skill', 'burst'],
  Ganyu: ['burst', 'skill'],
  Gorou: ['skill', 'burst'],
  HuTao: ['skill', 'burst'],
  Iansan: ['skill', 'burst'],
  Illuga: ['burst', 'skill'],
  Ifa: ['skill', 'burst'],
  Ineffa: ['skill', 'burst'],
  Jahoda: ['burst', 'skill'],
  Jean: ['burst', 'skill'],
  Kachina: ['skill', 'burst'],
  KaedeharaKazuha: ['skill', 'burst'],
  Kaeya: ['skill', 'burst'],
  KamisatoAyaka: ['burst', 'skill'],
  KamisatoAyato: ['skill', 'burst'],
  Kaveh: ['burst', 'skill'],
  Keqing: ['burst', 'skill'],
  Kinich: ['skill', 'burst'],
  Kirara: ['skill', 'burst'],
  Klee: ['skill', 'burst'],
  KujouSara: ['burst', 'skill'],
  KukiShinobu: ['skill', 'burst'],
  LanYan: ['skill', 'burst'],
  Lauma: ['burst', 'skill'],
  Layla: ['skill', 'burst'],
  Linnea: ['skill', 'burst'],
  Lisa: ['burst', 'skill'],
  Lohen: ['skill', 'burst'],
  Lynette: ['burst', 'skill'],
  Lyney: ['auto', 'burst'],
  Mavuika: ['burst', 'skill'],
  Mika: ['burst', 'skill'],
  Mitya: ['skill', 'auto'],
  Mona: ['burst', 'skill'],
  Mualani: ['skill', 'burst'],
  Nahida: ['skill', 'burst'],
  Navia: ['skill', 'burst'],
  Nefer: ['skill', 'burst'],
  Neuvillette: ['auto', 'burst'],
  Nicole: ['skill', 'burst'],
  Nilou: ['skill', 'burst'],
  Ningguang: ['burst', 'skill'],
  Noelle: ['skill', 'burst'],
  Odette: ['skill', 'burst'],
  Ororon: ['burst', 'skill'],
  Prune: ['burst', 'skill'],
  Qiqi: ['burst', 'skill'],
  RaidenShogun: ['burst', 'skill'],
  Razor: ['burst', 'skill'],
  Rosaria: ['skill', 'burst'],
  Sandrone: ['auto', 'burst'],
  SangonomiyaKokomi: ['burst', 'skill'],
  Sayu: ['burst', 'skill'],
  Sethos: ['auto', 'burst'],
  Shenhe: ['skill', 'burst'],
  ShikanoinHeizou: ['skill', 'burst'],
  Sigewinne: ['skill', 'burst'],
  Skirk: ['burst', 'skill'],
  Somnia: ['burst', 'skill'],
  Sucrose: ['skill', 'burst'],
  Tartaglia: ['skill', 'burst'],
  Thoma: ['skill', 'burst'],
  Tighnari: ['burst', 'skill'],
  Valeriy: ['auto', 'skill'],
  Varesa: ['burst', 'auto'],
  Varka: ['skill', 'burst'],
  Venti: ['burst', 'skill'],
  Vesna: ['skill', 'burst'],
  Vodyanitsa: ['skill', 'burst'],
  Wanderer: ['burst', 'skill'],
  Wriothesley: ['auto', 'burst'],
  Xiangling: ['burst', 'skill'],
  Xianyun: ['burst', 'skill'],
  Xiao: ['skill', 'burst'],
  Xilonen: ['skill', 'burst'],
  Xingqiu: ['burst', 'skill'],
  Xinyan: ['skill', 'burst'],
  YaeMiko: ['skill', 'burst'],
  Yanfei: ['skill', 'burst'],
  Yaoyao: ['skill', 'burst'],
  Yelan: ['burst', 'skill'],
  Yoimiya: ['skill', 'burst'],
  YumemizukiMizuki: ['skill', 'burst'],
  YunJin: ['burst', 'skill'],
  Zhongli: ['skill', 'burst'],
  Zibai: ['skill', 'burst'],
  Qingping: ['skill', 'burst'],
  Pingmo: ['skill', 'burst'],
  TravelerAnemo: ['burst', 'skill'],
  TravelerGeo: ['burst', 'skill'],
  TravelerElectro: ['burst', 'skill'],
  TravelerDendro: ['skill', 'burst'],
  TravelerHydro: ['skill', 'burst'],
  TravelerPyro: ['skill', 'burst'],
  TravelerCryo: ['burst', 'skill'],
}

/** The +3 a constellation gives one talent: 3 or 0, plus which C gave it. */
export function talentBoost(
  key: CharacterKey,
  constellation: number,
  talent: TalentKey
): { boost: number; constellation?: 3 | 5 } {
  const boosts = constellationTalentBoosts[key]
  if (!boosts) return { boost: 0 }
  if (constellation >= 5 && boosts[1] === talent)
    return { boost: 3, constellation: 5 }
  if (constellation >= 3 && boosts[0] === talent)
    return { boost: 3, constellation: 3 }
  return { boost: 0 }
}

/**
 * Displayed talent level on the card: stored (base) level + C3/C5 boost.
 * The DB always keeps the base level; the editor edits the base and only
 * annotates the boost, so changing constellation never rewrites talents.
 */
export function displayedTalent(
  key: CharacterKey,
  constellation: number,
  talent: TalentKey,
  base: number
) {
  const { boost, constellation: from } = talentBoost(key, constellation, talent)
  return { base, boost, total: base + boost, from }
}
