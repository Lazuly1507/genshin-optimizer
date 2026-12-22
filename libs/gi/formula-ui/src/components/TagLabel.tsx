import { iconInlineProps } from '@genshin-optimizer/common/svgicons'
import { shouldShowDevComponents } from '@genshin-optimizer/common/util'
import type { Tag } from '@genshin-optimizer/gi/formula'
import { Translate } from '@genshin-optimizer/gi/i18n'
import { StatIcon } from '@genshin-optimizer/gi/svgicons'
import { localizedStatPaths } from '@genshin-optimizer/gi/ui'
import {
  catalogListingDisplayTitle,
  extraStatLabelKeys,
  getTagLabel,
  isGrowCurveKey,
  listingLabelI18n,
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
  // Listing names only: a stat tag keyed `skill` is the talent level,
  // not the Skill hit (see listingLabelI18n).
  const listing =
    localized || extra || !tag.name ? undefined : listingLabelI18n(key)
  const mapped = localized || extra || listing ? undefined : tagLabelStr(key)
  if (!localized && !extra && !listing && !mapped) {
    warnUnresolvedTagLabel(tag, key)
    // Never paint the percent() dummy query as a title.
    if (key === '_' || isGrowCurveKey(key) || shouldShowDevComponents)
      return null
    return <>{key}</>
  }
  return (
    <span>
      <StatIcon statKey={key} iconProps={iconInlineProps} />{' '}
      {localized ? (
        <Translate ns="statKey_gen" key18={key} />
      ) : extra ? (
        <Translate ns="sheet" key18={`extraStatLabel.${key}`} />
      ) : listing ? (
        <>
          <Translate
            ns="sheet"
            key18={`listingLabel.${listing.key}`}
            values={listing.values}
          />
          {listing.ele && (
            <>
              {' ('}
              <Translate ns="sheet" key18={`elementBadge.${listing.ele}`} />
              {')'}
            </>
          )}
        </>
      ) : (
        mapped
      )}
    </span>
  )
}

/**
 * Title for a catalog listing with no authored sheet row. This used to be
 * stored as the English `catalogListingDisplayTitle` string in the tag
 * field map, which `TagDisplay` then preferred over `TagLabel` — so the
 * localized `sheet.listingLabel` keys never rendered and vi/chs showed
 * "Elemental Skill" / "Hit 1" / "CD" for every unauthored listing. The
 * English string stays only for names with no i18n pattern (humanized
 * custom hits) and for plain-text search (`tagPlainDisplayTitle`).
 */
export function CatalogListingTitle({ name }: { name: string }) {
  const listing = listingLabelI18n(name)
  if (!listing) return <>{catalogListingDisplayTitle(name)}</>
  return (
    <>
      <Translate
        ns="sheet"
        key18={`listingLabel.${listing.key}`}
        values={listing.values}
      />
      {listing.ele && (
        <>
          {' ('}
          <Translate ns="sheet" key18={`elementBadge.${listing.ele}`} />
          {')'}
        </>
      )}
    </>
  )
}
