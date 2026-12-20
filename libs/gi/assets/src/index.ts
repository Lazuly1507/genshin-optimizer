import type {
  ArtifactSetKey,
  ArtifactSlotKey,
  CharacterKey,
  GenderKey,
  WeaponKey,
} from '@genshin-optimizer/gi/consts'
import { charKeyToLocGenderedCharKey } from '@genshin-optimizer/gi/consts'
import {
  betaArtifactAssets,
  betaCharAssets,
  betaWeaponAssets,
} from './beta7350'
import artifacts from './gen/artifacts'
import chars from './gen/chars'
import weapons from './gen/weapons'

export * from './assets'

type characterAssetKey =
  | 'icon'
  | 'iconSide'
  | 'banner'
  | 'bar'
  | 'skill'
  | 'burst'
  | 'passive1'
  | 'passive2'
  | 'passive3'
  | 'lockedPassive'
  | 'constellation1'
  | 'constellation2'
  | 'constellation3'
  | 'constellation4'
  | 'constellation5'
  | 'constellation6'
  | 'sprint'
  | 'passive'
export function characterAsset(
  ck: CharacterKey,
  asset: characterAssetKey,
  gender: GenderKey = 'F'
) {
  // Frozen beta copies win over the remote URLs in the generated indexes
  // (see ./beta7350). None of the beta characters is gendered.
  const beta = betaCharAssets[ck]?.[asset]
  if (beta) return beta
  switch (asset) {
    case 'icon':
    case 'iconSide':
      return chars[charKeyToLocGenderedCharKey(ck, gender)][asset] //gender specific
    default:
      return (chars[ck] as Record<characterAssetKey, string>)[asset]
  }
}
export function artifactAsset(ak: ArtifactSetKey, slotKey: ArtifactSlotKey) {
  const beta = betaArtifactAssets[ak]?.[slotKey]
  if (beta) return beta
  if (
    ak === 'PrayersForDestiny' ||
    ak === 'PrayersForIllumination' ||
    ak === 'PrayersForWisdom' ||
    ak === 'PrayersToSpringtime'
  )
    return artifacts[ak].circlet
  else return artifacts[ak][slotKey]
}
export function artifactDefIcon(setKey: ArtifactSetKey) {
  return artifactAsset(setKey, 'flower') || artifactAsset(setKey, 'circlet')
}
export function weaponAsset(wk: WeaponKey, empowered = true) {
  const key = empowered ? 'awakenIcon' : 'icon'
  return (
    betaWeaponAssets[wk]?.[key] ??
    betaWeaponAssets[wk]?.['icon'] ??
    weapons[wk][key] ??
    weapons[wk]['icon']
  )
}
