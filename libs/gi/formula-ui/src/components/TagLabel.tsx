import { iconInlineProps } from '@genshin-optimizer/common/svgicons'
import { shouldShowDevComponents } from '@genshin-optimizer/common/util'
import type { Tag } from '@genshin-optimizer/gi/formula'
import { Translate } from '@genshin-optimizer/gi/i18n'
import { StatIcon } from '@genshin-optimizer/gi/svgicons'
import { localizedStatPaths } from '@genshin-optimizer/gi/ui'
import {
  extraStatLabelKeys,
  getTagLabel,
  tagLabelStr,
  warnUnresolvedTagLabel,
} from '../tagLabel'

/**
 * Default tag → label: `getTagLabel`, then the localized `statKey_gen`
 * name when one exists (vi/en/chs/...), else production GI `KeyMap` /
 * extra Pando labels (`sheet.extraStatLabel`, vi/en/chs). KeyMap alone left the whole stat
 * table in English even though `statKey_gen` covers every stat path in
 * `localizedStatPaths` (M1.5a).
 * Authored sheet titles are resolved before this in `TagDisplay`.
 */
export function TagLabel({ tag }: { tag: Tag }) {
  const key = getTagLabel(tag)
  if (!key) return null
  const localized = localizedStatPaths.has(key)
  const extra = !localized && extraStatLabelKeys.has(key)
  const mapped = localized || extra ? undefined : tagLabelStr(key)
  if (!localized && !extra && !mapped) {
    warnUnresolvedTagLabel(tag, key)
    // Never paint the percent() dummy query as a title.
    if (key === '_' || shouldShowDevComponents) return null
    return <>{key}</>
  }
  return (
    <span>
      <StatIcon statKey={key} iconProps={iconInlineProps} />{' '}
      {localized ? (
        <Translate ns="statKey_gen" key18={key} />
      ) : extra ? (
        <Translate ns="sheet" key18={`extraStatLabel.${key}`} />
      ) : (
        mapped
      )}
    </span>
  )
}
