import type {
  ArtifactSetKey,
  CharacterSheetKey,
  WeaponKey,
} from '@genshin-optimizer/gi/consts'
import { Translate } from '@genshin-optimizer/gi/i18n'
import type { ReactNode } from 'react'

export { getTagLabel } from './tagLabel'
export { tagToTagField } from './tagToTagField'

export const st = (
  strKey: string,
  values?: Record<string, string | number>
) => <Translate ns="sheet" key18={strKey} values={values} />
export const stg = (strKey: string) => (
  <Translate ns="sheet_gen" key18={strKey} />
)
/**
 * Localized stat name (`statKey_gen`, vi/en/chs/...) for a stat path such as
 * `normal_dmgInc` or `critRate_`. Sheet field titles that are just a stat
 * must use this, never an invented `char_*` key: i18next renders a missing
 * key verbatim (e.g. `char_Furina:c6_normal_dmgInc` on screen, M1.5a).
 * `sheetI18nKeys.test.ts` checks every literal key used by the sheets.
 */
export const statLabel = (statKey: string) => (
  <Translate ns="statKey_gen" key18={statKey} />
)

type Translated = [
  trg: (i18key: string) => ReactNode,
  tr: (i18key: string, values?: Record<string, string | number>) => ReactNode,
]
type CharTransKey =
  | CharacterSheetKey
  | 'TravelerM'
  | 'TravelerF'
  | 'TravelerAnemo'
  | 'TravelerGeo'
  | 'TravelerElectro'
  | 'TravelerDendro'
  | 'TravelerHydro'
  | 'TravelerPyro'
  | 'TravelerCryo'
export function trans(typeKey: 'char', key: CharTransKey): Translated
export function trans(typeKey: 'weapon', key: WeaponKey): Translated
export function trans(typeKey: 'artifact', key: ArtifactSetKey): Translated
export function trans(
  typeKey: 'char' | 'weapon' | 'artifact',
  key: CharTransKey | WeaponKey | ArtifactSetKey
): Translated {
  const nogen =
    (typeKey === 'char' && key === 'Somnia') ||
    (typeKey === 'weapon' && key === 'QuantumCatalyst')
  return [
    (strKey: string) => (
      <Translate
        ns={nogen ? `${typeKey}_${key}` : `${typeKey}_${key}_gen`}
        key18={strKey}
      />
    ),
    (strKey: string, values?: Record<string, string | number>) => (
      <Translate ns={`${typeKey}_${key}`} key18={strKey} values={values} />
    ),
  ]
}
