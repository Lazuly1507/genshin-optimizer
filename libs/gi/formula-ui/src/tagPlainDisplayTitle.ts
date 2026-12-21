import type { Tag } from '@genshin-optimizer/gi/formula'
import { tagFieldSubset } from './char/tagFieldMap'
import {
  catalogListingDisplayTitle,
  elementBadgeLabel,
  getTagLabel,
  moveBadgeLabel,
  tagLabelStr,
} from './tagLabel'

/** Plain English (or sheet-authored) title for a tag — mirrors `TagDisplay` / `TagLabel`. */
export function tagPlainDisplayTitle(tag: Tag): string {
  // `(1)` / `(2)` hit suffix: keep it in plain text too, so search and
  // non-React labels can tell same-named hits apart (see TagDisplay).
  let suffix = ''
  for (const field of tagFieldSubset(tag)) {
    if (typeof field.subtitle === 'string' && field.subtitle)
      suffix = ` ${field.subtitle}`
    if (typeof field.title === 'string') return `${field.title}${suffix}`
    if (suffix) break
  }
  const key = getTagLabel(tag)
  const mapped = tagLabelStr(key)
  if (mapped) return `${mapped}${suffix}`
  if (tag.name) return `${catalogListingDisplayTitle(tag.name)}${suffix}`
  return `${key}${suffix}`
}

export function tagPlainDisplaySearchParts(tag: Tag): string[] {
  const parts = [tagPlainDisplayTitle(tag)]
  if (tag.move) parts.push(moveBadgeLabel(tag.move))
  if (tag.ele) parts.push(elementBadgeLabel(tag.ele))
  if (tag.name) parts.push(catalogListingDisplayTitle(tag.name))
  return parts
}
