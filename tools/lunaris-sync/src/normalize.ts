import { classifyDescription } from './classify'
import type { Coefficient, GameEntity } from './types'

type Json = Record<string, any>

function stripMarkup(text: string): string {
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/\{LINK#[^}]+\}/g, '')
    .replace(/\{\/LINK\}/g, '')
    .replace(/\\n/g, '\n')
    .trim()
}

/**
 * Extract classifiable coefficients from paired ZH/EN descriptions.
 * Sentences are paired by order; a sentence with a number becomes one
 * coefficient whose type comes from the ZH template (EN cross-checked).
 */
export function coefficientsFromDescriptions(
  descZh: string | undefined,
  descEn: string | undefined,
  source: string
): Coefficient[] {
  const split = (t?: string) =>
    stripMarkup(t ?? '')
      .split(/(?<=[。;；\n])|(?<=\.)\s+(?=[A-Z])/) 
      .map((s) => s.trim())
      .filter((s) => /\d/.test(s))
  const zhSentences = split(descZh)
  const enSentences = split(descEn)
  const out: Coefficient[] = []
  const n = Math.max(zhSentences.length, enSentences.length)
  for (let i = 0; i < n; i++) {
    let textZh = zhSentences[i]
    let textEn = enSentences[i]
    // Sentence counts can differ between languages; a "Chinese" sentence
    // with no CJK characters is actually English spillover.
    if (textZh && !/[\u4e00-\u9fff]/.test(textZh)) {
      textEn = textEn ?? textZh
      textZh = undefined
    }
    if (!textZh && !textEn) continue
    const c = classifyDescription(textZh, textEn)
    if (c.value === undefined) continue
    out.push({
      type: c.type,
      value: c.value,
      isPercent: c.isPercent ?? false,
      scalingStat: c.scalingStat,
      textZh: textZh ? `[${source}] ${textZh}` : undefined,
      textEn: textEn ? `[${source}] ${textEn}` : undefined,
      matchedTemplate: c.matchedTemplate,
      confidence: c.confidence,
    })
  }
  return out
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
        coefficients.push(
          ...coefficientsFromDescriptions(
            zhGroup[key]?.description,
            enGroup[key]?.description,
            `${group}.${key}`
          )
        )
      }
    }
    for (const slot of ['normalattack', 'elementalskill', 'elementalburst']) {
      coefficients.push(
        ...coefficientsFromDescriptions(
          detailChs?.skills?.[slot]?.description,
          detailEn?.skills?.[slot]?.description,
          `skills.${slot}`
        )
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
  if (kind === 'weapon') {
    const zhRef: Json = detailChs?.passive?.refinements ?? {}
    const enRef: Json = detailEn?.passive?.refinements ?? {}
    for (const r of Object.keys({ ...zhRef, ...enRef })) {
      coefficients.push(
        ...coefficientsFromDescriptions(
          zhRef[r]?.description,
          enRef[r]?.description,
          `passive.R${r}`
        )
      )
    }
  } else {
    const zhBonus: Json = detailChs?.info?.setBonuses ?? {}
    const enBonus: Json = detailEn?.info?.setBonuses ?? {}
    for (const pc of Object.keys({ ...zhBonus, ...enBonus })) {
      coefficients.push(
        ...coefficientsFromDescriptions(
          zhBonus[pc]?.description,
          enBonus[pc]?.description,
          `setBonus.${pc}`
        )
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
    baseStats: listEntry.ascensionStats,
    coefficients,
  }
}
