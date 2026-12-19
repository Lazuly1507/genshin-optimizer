export const allTalentSheetElementKey = [
  'auto',
  'skill',
  'burst',
  'sprint',
  'passive',
  'passive1',
  'passive2',
  'passive3',
  // The quest-unlocked 4th passive (`lockedPassive` in `char_*_gen` and in
  // the character assets), NOT `passive3`, which is the utility passive
  // (expedition/crafting/climbing). For the Beta 7.3.50 Enlightened roster
  // this is the Accord/Grand Accord section: its `_gen` name and description
  // already carry the per-character Accord text in every locale, and the
  // asset is the real per-character talent icon, so a sheet only needs
  // `lockedPassive: ct.talentTem('lockedPassive', [...])` — no new i18n
  // section title and no placeholder icon. `CharSheetDisplay` renders in
  // object-literal order, so declare it between `passive3` and
  // `constellation1`; this array only orders the optimizer categories.
  // Sheets that do not declare it are unaffected (`UISheet` is `Partial`).
  'lockedPassive',
  'constellation1',
  'constellation2',
  'constellation3',
  'constellation4',
  'constellation5',
  'constellation6',
] as const
export type TalentSheetElementKey = (typeof allTalentSheetElementKey)[number]
