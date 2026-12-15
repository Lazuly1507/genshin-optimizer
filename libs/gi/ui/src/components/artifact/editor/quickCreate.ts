import type {
  ArtifactRarity,
  ArtifactSetKey,
  ArtifactSlotKey,
  MainStatKey,
  SubstatKey,
} from '@genshin-optimizer/gi/consts'
import {
  allArtifactSlotKeys,
  artMaxLevel,
  artSlotMainKeys,
} from '@genshin-optimizer/gi/consts'
import type { IArtifact } from '@genshin-optimizer/gi/good'
import { getArtSetStat } from '@genshin-optimizer/gi/stats'
import { getSubstatRange } from '@genshin-optimizer/gi/util'

export type QuickSubstat = { key: SubstatKey | ''; value: number }
export type QuickPiece = {
  slotKey: ArtifactSlotKey
  mainStatKey: MainStatKey
  substats: QuickSubstat[]
}

export type QuickCreateErrorCode =
  | 'duplicateSubstat'
  | 'substatEqualsMain'
  | 'valueRange'
  | 'valueMissing'
  | 'tooFewSubstats'
  | 'levelRange'
  | 'setSlot'
  | 'mainStat'

export type QuickCreateError = {
  code: QuickCreateErrorCode
  params?: Record<string, number>
}

const defaultMainStats: Record<ArtifactSlotKey, MainStatKey> = {
  flower: 'hp',
  plume: 'atk',
  sands: 'atk_',
  goblet: 'pyro_dmg_',
  circlet: 'critRate_',
}

const defaultSubstatValues: Partial<Record<SubstatKey, number>> = {
  critRate_: 7,
  critDMG_: 14,
  atk_: 10.5,
  enerRech_: 11,
  hp_: 10.5,
  eleMas: 42,
  def_: 13.1,
  atk: 35,
  hp: 538,
  def: 42,
}

const defaultSubstatKeys: Record<ArtifactSlotKey, SubstatKey[]> = {
  flower: ['critRate_', 'critDMG_', 'atk_', 'enerRech_'],
  plume: ['critRate_', 'critDMG_', 'atk_', 'enerRech_'],
  sands: ['critRate_', 'critDMG_', 'atk', 'enerRech_'],
  goblet: ['critRate_', 'critDMG_', 'atk_', 'enerRech_'],
  circlet: ['critDMG_', 'atk_', 'enerRech_', 'eleMas'],
}

export function defaultQuickPieces(): QuickPiece[] {
  return allArtifactSlotKeys.map((slotKey) => ({
    slotKey,
    mainStatKey: defaultMainStats[slotKey],
    substats: defaultSubstatKeys[slotKey].map((key) => ({
      key,
      value: defaultSubstatValues[key] ?? 0,
    })),
  }))
}

export function validateQuickPiece(
  piece: QuickPiece,
  setKey: ArtifactSetKey,
  rarity: ArtifactRarity,
  level: number
): QuickCreateError[] {
  const errors: QuickCreateError[] = []
  const setStat = getArtSetStat(setKey)
  if (!setStat.slots.includes(piece.slotKey)) errors.push({ code: 'setSlot' })
  if (!setStat.rarities.includes(rarity)) errors.push({ code: 'setSlot' })
  if (
    !Number.isFinite(level) ||
    level < 0 ||
    level > artMaxLevel[rarity]
  )
    errors.push({
      code: 'levelRange',
      params: { max: artMaxLevel[rarity] },
    })
  if (!artSlotMainKeys[piece.slotKey].includes(piece.mainStatKey))
    errors.push({ code: 'mainStat' })

  const filled = piece.substats.filter((s) => s.key)
  if (filled.length < 3) errors.push({ code: 'tooFewSubstats' })
  const keys = filled.map((s) => s.key)
  if (new Set(keys).size !== keys.length)
    errors.push({ code: 'duplicateSubstat' })
  if (keys.includes(piece.mainStatKey as SubstatKey))
    errors.push({ code: 'substatEqualsMain' })
  for (const sub of filled) {
    if (!Number.isFinite(sub.value) || sub.value <= 0) {
      errors.push({ code: 'valueMissing' })
      continue
    }
    const { low, high } = getSubstatRange(rarity, sub.key as SubstatKey)
    if (sub.value < low || sub.value > high)
      errors.push({ code: 'valueRange', params: { low, high } })
  }
  // Dedupe identical codes (keep first params) for display.
  const seen = new Set<string>()
  return errors.filter((e) => {
    const id = e.code + JSON.stringify(e.params ?? {})
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })
}

export function quickPiecesToArtifacts(
  pieces: QuickPiece[],
  setKey: ArtifactSetKey,
  rarity: ArtifactRarity,
  level: number
): IArtifact[] {
  return pieces.map((piece) => ({
    setKey,
    rarity,
    level,
    slotKey: piece.slotKey,
    mainStatKey: piece.mainStatKey,
    substats: piece.substats.map((s) =>
      s.key ? { key: s.key, value: s.value } : { key: '' as const, value: 0 }
    ),
    location: '',
    lock: false,
  }))
}
