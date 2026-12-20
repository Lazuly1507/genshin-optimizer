/**
 * Raw i18next keys that leaked into rendered text. i18next renders a
 * missing key verbatim, so a sheet title pointing at a key that does not
 * exist shows e.g. `char_Furina:c6_normal_dmgInc` or
 * `char_Furina_gen:constellation6.skillParams.0` on screen (M1.5a). The
 * static CI i18n gate only sees literal namespaces, never these dynamic
 * `char_*` ones, so rendered/DOM text checks use this detector and
 * `sheetI18nKeys.test.ts` additionally proves every literal sheet key
 * exists in the en locales.
 */
const rawI18nKeyPatterns = [
  // `ns:key` as i18next prints it: char_Furina:c6_normal_dmgInc,
  // sheet:dmgInc.burst, statKey_gen:normal_dmgInc, page_optimize:...
  /\b(?:char|weapon|artifact|sheet|ui|settings|statKey|page)_\w+:\w[\w.]*/g,
  /\b(?:sheet|ui|settings|artifact):\w[\w.]*/g,
  // Key fragments that are never display text on their own.
  /\bskillParams\.\d+\b/g,
  /\bconstellation\d+\.\w+/g,
  /\btalent\.\w+\.\w+/g,
  /\bpassive\d+\.skillParams\b/g,
]

/** Every raw i18n key found in rendered text (empty = clean). */
export function findRawI18nKeys(text: string): string[] {
  const found = new Set<string>()
  for (const pattern of rawI18nKeyPatterns)
    for (const match of text.matchAll(pattern)) found.add(match[0])
  return [...found]
}
