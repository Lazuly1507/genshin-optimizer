import { classifyDescription } from './classify'
import {
  alignDescriptionClauses,
  isReportableUnmatchedClause,
} from './description-align'
import type { Coefficient, DescriptionAlignmentIssue, GameEntity } from './types'

type Json = Record<string, any>

interface ParsedDescriptions {
  readonly coefficients: Coefficient[]
  readonly alignmentIssues: DescriptionAlignmentIssue[]
}

function parseDescriptions(
  descZh: string | undefined,
  descEn: string | undefined,
  source: string
): ParsedDescriptions {
  const coefficients: Coefficient[] = []
  const alignmentIssues: DescriptionAlignmentIssue[] = []
  for (const clause of alignDescriptionClauses(descZh, descEn)) {
    const { textZh, textEn, alignment } = clause
    const unmatchedText = textZh ?? textEn
    if (
      alignment !== 'matched' &&
      unmatchedText &&
      isReportableUnmatchedClause(unmatchedText)
    ) {
      alignmentIssues.push({
        source,
        language: alignment === 'zh-only' ? 'zh' : 'en',
        text: unmatchedText,
      })
    }
    if (!/\d/.test(`${textZh ?? ''}${textEn ?? ''}`)) continue

    const classification = classifyDescription(textZh, textEn)
    if (classification.value === undefined) continue
    coefficients.push({
      type: classification.type,
      value: classification.value,
      isPercent: classification.isPercent ?? false,
      scalingStat: classification.scalingStat,
      textZh: textZh ? `[${source}] ${textZh}` : undefined,
      textEn: textEn ? `[${source}] ${textEn}` : undefined,
      matchedTemplate: classification.matchedTemplate,
      alignment:
        alignment === 'matched' || !isReportableUnmatchedClause(unmatchedText ?? '')
          ? undefined
          : alignment,
      confidence: classification.confidence,
    })
  }
  return { coefficients, alignmentIssues }
}

/** Extracts classifiable coefficients from semantically aligned ZH/EN clauses. */
export function coefficientsFromDescriptions(
  descZh: string | undefined,
  descEn: string | undefined,
  source: string
): Coefficient[] {
  return parseDescriptions(descZh, descEn, source).coefficients
}

/** Talent multipliers at Lv.10 (index 9), paired ZH/EN by order. */
export function coefficientsFromMultipliers(
  skillsZh: Json | undefined,
  skillsEn: Json | undefined
): Coefficient[] {
  const out: Coefficient[] = []
  for (const slot of ['normalattack', 'elementalskill', 'elementalburst']) {
    const zhMult: Json = skillsZh?.[slot]?.multipliers ?? {}
    const enMult: Json = skillsEn?.[slot]?.multipliers ?? {}
    const zhLabels = Object.keys(zhMult)
    const enLabels = Object.keys(enMult)
    zhLabels.forEach((zhLabel, i) => {
      const enLabel = enLabels[i]
      const zhVal = zhMult[zhLabel]?.[9]
      const enVal = enLabel ? enMult[enLabel]?.[9] : undefined
      const numeric = Number(String(zhVal ?? '').replace(/[^0-9.]/g, ''))
      if (!Number.isFinite(numeric)) return
      out.push({
        type: 'talent-scaling',
        value: numeric,
        isPercent: String(zhVal).includes('%'),
        textZh: `[${slot}] ${zhLabel}: ${zhVal}`,
        textEn: enLabel ? `[${slot}] ${enLabel}: ${enVal}` : undefined,
        matchedTemplate: 'multipliers-table-lv10',
        confidence: enVal === zhVal ? 'high' : 'medium',
      })
    })
  }
  return out
}

export function normalizeCharacter(
  id: string,
  listEntry: Json,
  detailEn: Json | undefined,
  detailChs: Json | undefined,
  status: GameEntity['status'],
  dataVersion: string,
  liveVersion: string
): GameEntity {
  const coefficients: Coefficient[] = []
  const descriptionAlignmentIssues: DescriptionAlignmentIssue[] = []
  const appendDescriptions = (zh: string | undefined, en: string | undefined, source: string) => {
    const parsed = parseDescriptions(zh, en, source)
    coefficients.push(...parsed.coefficients)
    descriptionAlignmentIssues.push(...parsed.alignmentIssues)
  }
  if (detailEn || detailChs) {
    coefficients.push(
      ...coefficientsFromMultipliers(detailChs?.skills, detailEn?.skills)
    )
    for (const group of ['passives', 'constellations'] as const) {
      const zhGroup: Json = detailChs?.[group] ?? {}
      const enGroup: Json = detailEn?.[group] ?? {}
      // Only real slots: beta payloads have been seen carrying stray
      // const7+ entries belonging to another character.
      const keys =
        group === 'constellations'
          ? ['const1', 'const2', 'const3', 'const4', 'const5', 'const6']
          : ['p1', 'p2', 'p3', 'p4']
      for (const key of keys) {
        appendDescriptions(
          zhGroup[key]?.description,
          enGroup[key]?.description,
          `${group}.${key}`
        )
      }
    }
    for (const slot of ['normalattack', 'elementalskill', 'elementalburst']) {
      appendDescriptions(
        detailChs?.skills?.[slot]?.description,
        detailEn?.skills?.[slot]?.description,
        `skills.${slot}`
      )
    }
  }
  const attrs: Json[] = detailEn?.info?.attributes ?? []
  const maxAttr = attrs[attrs.length - 1]
  return {
    id: Number(id),
    kind: 'character',
    name: listEntry.enName ?? detailEn?.info?.name ?? id,
    nameZh: listEntry.chsName ?? detailChs?.info?.name,
    status,
    dataVersion,
    liveVersion,
    descriptionAlignmentIssues,
    baseStats: maxAttr
      ? {
          hp: Number(maxAttr.hp),
          atk: Number(maxAttr.atk),
          def: Number(maxAttr.def),
        }
      : listEntry.ascensionStats,
    coefficients,
  }
}

export function normalizeWeaponOrArtifact(
  id: string,
  kind: 'weapon' | 'artifact',
  listEntry: Json,
  detailEn: Json | undefined,
  detailChs: Json | undefined,
  status: GameEntity['status'],
  dataVersion: string,
  liveVersion: string
): GameEntity {
  const coefficients: Coefficient[] = []
  const descriptionAlignmentIssues: DescriptionAlignmentIssue[] = []
  const appendDescriptions = (zh: string | undefined, en: string | undefined, source: string) => {
    const parsed = parseDescriptions(zh, en, source)
    coefficients.push(...parsed.coefficients)
    descriptionAlignmentIssues.push(...parsed.alignmentIssues)
  }
  if (kind === 'weapon') {
    const zhRef: Json = detailChs?.passive?.refinements ?? {}
    const enRef: Json = detailEn?.passive?.refinements ?? {}
    for (const r of Object.keys({ ...zhRef, ...enRef })) {
      appendDescriptions(
        zhRef[r]?.description,
        enRef[r]?.description,
        `passive.R${r}`
      )
    }
  } else {
    const zhBonus: Json = detailChs?.info?.setBonuses ?? {}
    const enBonus: Json = detailEn?.info?.setBonuses ?? {}
    for (const pc of Object.keys({ ...zhBonus, ...enBonus })) {
      appendDescriptions(
        zhBonus[pc]?.description,
        enBonus[pc]?.description,
        `setBonus.${pc}`
      )
    }
  }
  return {
    id: Number(id),
    kind,
    name: listEntry.enName ?? id,
    nameZh: listEntry.chsName,
    status,
    dataVersion,
    liveVersion,
    descriptionAlignmentIssues,
    baseStats: listEntry.ascensionStats,
    coefficients,
  }
}
