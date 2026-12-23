import { useDataManagerBase } from '@genshin-optimizer/common/database-ui'
import { notEmpty, toDecimal } from '@genshin-optimizer/common/util'
import type { Calculator } from '@genshin-optimizer/game-opt/engine'
import { CalcContext } from '@genshin-optimizer/game-opt/formula-ui'
import type {
  FormulaTextFunc,
  FullTagDisplayComponent,
  TagDisplayComponent,
  TagTitleColorFunc,
} from '@genshin-optimizer/game-opt/sheet-ui'
import {
  FormulaTextCacheContext,
  FormulaTextContext,
  FullTagDisplayContext,
  TagDisplayContext,
  TagTitleColorContext,
} from '@genshin-optimizer/game-opt/sheet-ui'
import type {
  ArtifactSetKey,
  ArtifactSlotKey,
  CharacterKey,
  SubstatKey,
} from '@genshin-optimizer/gi/consts'
import {
  allArtifactSetKeys,
  allElementWithPhyKeys,
} from '@genshin-optimizer/gi/consts'
import type {
  ICachedCharacter,
  PandoTeam,
  PandoTeamConditional,
  PandoTeammates,
} from '@genshin-optimizer/gi/db'
import { pandoTeammateMembers } from '@genshin-optimizer/gi/db'
import {
  useArtifacts,
  useDatabase,
  useWeapon,
} from '@genshin-optimizer/gi/db-ui'
import type {
  Member,
  Tag,
  TagMapNodeEntries,
} from '@genshin-optimizer/gi/formula'
import {
  artifactsData,
  beta7350Entry,
  charData,
  conditionalEntries,
  convert,
  enemyDebuff,
  genshinCalculatorWithEntries,
  isMember,
  isSheet,
  ownBuff,
  ownTag,
  pandoContextEntries,
  physicalResEntries,
  polestarStacksEntry,
  resonanceEntries,
  TEAM_PRESET,
  teamData,
  travelerMemberSrcs,
  unlockedTravelerKeys,
  weaponData,
  withMember,
} from '@genshin-optimizer/gi/formula'
import type { ContextType, ReactNode } from 'react'
import { useMemo } from 'react'
import { FullTagDisplay, TagDisplay } from '../components/TagDisplay'
import { formulaText } from '../formulaText'
import { pandoTeamMemberKeys } from '../hooks/forceOnField'
import { tagTitleColor } from '../tagLabel'
import { bonusStatsEntries } from './bonusStatsEntries'

const EMPTY_ENTRIES: TagMapNodeEntries = []

const fieldTitleColor: TagTitleColorFunc = (tag) =>
  tag ? tagTitleColor(tag as Tag) : undefined

/**
 * Gear override for one member (M5 loadout): the weapon/artifacts the
 * calc must use instead of `database.chars` equipped gear. A slot left
 * `undefined` is an EMPTY slot, never a fallback to the equipped piece;
 * `weaponId: undefined` is no weapon (the caller resolves the equipped
 * fallback itself, see `resolveMemberGear` in gi-db).
 */
export type CharCalcGearOverride = {
  weaponId?: string
  artIds: Record<ArtifactSlotKey, string | undefined>
}

export function CharCalcProvider({
  character,
  pandoTeam,
  equippedWeapon,
  equippedArtifacts,
  teammateGear,
  children,
}: {
  character: ICachedCharacter
  pandoTeam: PandoTeam
  equippedWeapon?: string
  equippedArtifacts?: Record<ArtifactSlotKey, string | undefined>
  /**
   * Per-teammate gear override, aligned with `pandoTeam.teammates`
   * (M5 loadout). `undefined` for a slot (or the whole prop) keeps the
   * equipped-gear behaviour bit for bit; the main character's override
   * stays the `equippedWeapon`/`equippedArtifacts` props above.
   */
  teammateGear?: ReadonlyArray<CharCalcGearOverride | undefined>
  children: ReactNode
}) {
  const database = useDatabase()
  const member0 = useCharacterAndEquipment(
    character,
    equippedWeapon,
    equippedArtifacts
  )
  const teammates: PandoTeammates = pandoTeam.teammates ?? ['', '', '']
  const teammate1 = useTeammateMemberEntries(
    teammates[0],
    pandoTeammateMembers[0],
    character.key,
    teammateGear?.[0]
  )
  const teammate2 = useTeammateMemberEntries(
    teammates[1],
    pandoTeammateMembers[1],
    character.key,
    teammateGear?.[1]
  )
  const teammate3 = useTeammateMemberEntries(
    teammates[2],
    pandoTeammateMembers[2],
    character.key,
    teammateGear?.[2]
  )
  const memberKeys = useMemo(() => pandoTeamMemberKeys(teammates), [teammates])
  const travelerSrcs = useMemo(
    () =>
      travelerMemberSrcs([
        { src: '0', charKey: character.key },
        ...pandoTeammateMembers.map((src, i) => ({
          src,
          charKey: teammates[i],
        })),
      ]),
    [character.key, teammates]
  )

  const calc = useMemo(
    () =>
      genshinCalculatorWithEntries([
        ...teamData(memberKeys),
        ...member0,
        ...teammate1,
        ...teammate2,
        ...teammate3,
        enemyDebuff.common.lvl.add(pandoTeam.enemyLvl),
        // Base RES pinned per element (M1b), the one injection site: the
        // optimizer consumes this very calc, so preview, stats table and
        // Generate cannot disagree. Shreds (VV, resonance, kits) already
        // add onto `preRes[ele]`; an unpinned entry here would leak the
        // base RES into every element again.
        ...allElementWithPhyKeys.map((ele) =>
          enemyDebuff.common.preRes[ele].add(pandoTeam.enemyRes[ele])
        ),
        enemyDebuff.common.defRed_.add(pandoTeam.enemyDefRed_),
        enemyDebuff.common.defIgn.add(pandoTeam.enemyDefIgn),
        enemyDebuff.reaction.amp.add(pandoTeam.amp),
        enemyDebuff.reaction.cata.add(pandoTeam.cata),
        ownBuff.common.critMode.add(pandoTeam.critMode),
        // Preset-scoped isActive so the optimization target alone can be
        // forced on-field (forceOnField); every production read pins a
        // preset (page tag / calc root below / solver frames+filters).
        ...pandoContextEntries({
          memberKeys,
          activeMember: pandoTeam.activeMember,
          presetActives: true,
          travelerSrcs,
          unlockedTravelers: unlockedTravelerKeys(
            (tk) => !!database.chars.get(tk)
          ),
        }),
        ...pandoTeam.conditionals.flatMap(
          ({ sheet, src, dst, condKey, condValue }) => {
            if (!isSheet(sheet) || !isMember(src)) return []
            if (dst !== null && !isMember(dst)) return []
            return [conditionalEntries(sheet, src, dst)(condKey, condValue)]
          }
        ),
        // Global beta gate, injected separately: its src/dst are null, so
        // the isMember(src) filter above would drop it, and it must never
        // be stored as a DB conditional. DB default is on (Unreleased).
        beta7350Entry(pandoTeam.beta7350),
        // Resonance ticks, same src/dst-null injection. The optimizer
        // consumes this very calc (useGiCalcContext -> createOptimizeConfig),
        // so display and Generate can never disagree on them.
        ...resonanceEntries(pandoTeam),
        // Polestar stacks, zero-is-off encoding: DB -1 (off) -> 0,
        // stack 0..12 -> 1..13 (stack 0 still grants +20% Cryo/Electro).
        polestarStacksEntry(
          pandoTeam.polestarStacks < 0 ? 0 : pandoTeam.polestarStacks + 1
        ),
        ...physicalResEntries(pandoTeam),
        // M1c manual bonus stats for the optimized character, `custom`
        // sheet at this one injection site: the optimizer detaches only
        // `dyn` artifact stats from this calc, so preview, stats table
        // and Generate share them exactly once. Empty = no entries.
        ...withMember('0', ...bonusStatsEntries(pandoTeam.bonusStats)),
      ]).withTag({ src: '0', preset: TEAM_PRESET }),
    [
      character.key,
      database,
      member0,
      memberKeys,
      pandoTeam,
      teammate1,
      teammate2,
      teammate3,
      travelerSrcs,
    ]
  )

  const formulaTextCache = useMemo(
    () => new Map() as NonNullable<ContextType<typeof FormulaTextCacheContext>>,
    [calc]
  )

  return (
    <GiSheetUiProviders formulaTextCache={formulaTextCache}>
      <CalcContext.Provider value={calc as Calculator}>
        {children}
      </CalcContext.Provider>
    </GiSheetUiProviders>
  )
}

/**
 * Minimal calculator with every artifact set count mocked to 4 so 2pc/4pc
 * conditionals can render in the optimizer set-config UI.
 */
export function CharCalcMockCountProvider({
  character,
  conditionals,
  beta7350 = false,
  children,
}: {
  character: ICachedCharacter
  conditionals: readonly PandoTeamConditional[]
  /**
   * Defaults off, matching the engine default (official 7.3.0), so a mock
   * calc never silently picks up beta deltas. Production callers must pass
   * the team's real `beta7350` explicitly.
   */
  beta7350?: boolean
  children: ReactNode
}) {
  const database = useDatabase()
  const calc = useMemo(
    () =>
      genshinCalculatorWithEntries([
        ...teamData(['0']),
        ...withMember(
          '0',
          ...charData(character),
          ...artifactsData([]),
          ...allArtifactSetKeys.map((set: ArtifactSetKey) =>
            convert(ownTag, { sheet: 'art', et: 'own' })
              .common.count.sheet(set)
              .add(4)
          )
        ),
        ownBuff.common.critMode.add('avg'),
        enemyDebuff.common.lvl.add(100),
        enemyDebuff.common.preRes.add(0.1),
        ...pandoContextEntries({
          memberKeys: ['0'],
          travelerSrcs: travelerMemberSrcs([
            { src: '0', charKey: character.key },
          ]),
          unlockedTravelers: unlockedTravelerKeys(
            (tk) => !!database.chars.get(tk)
          ),
        }),
        ...conditionals.flatMap(({ sheet, src, dst, condKey, condValue }) => {
          if (!isSheet(sheet) || !isMember(src)) return []
          if (dst !== null && !isMember(dst)) return []
          return [conditionalEntries(sheet, src, dst)(condKey, condValue)]
        }),
        // Separate from the isMember(src)-filtered conditionals above:
        // the gate entry has src/dst null.
        beta7350Entry(beta7350),
      ]).withTag({ src: '0' }),
    [beta7350, character, conditionals, database]
  )

  const formulaTextCache = useMemo(
    () => new Map() as NonNullable<ContextType<typeof FormulaTextCacheContext>>,
    [calc]
  )

  return (
    <GiSheetUiProviders formulaTextCache={formulaTextCache}>
      <CalcContext.Provider value={calc as Calculator}>
        {children}
      </CalcContext.Provider>
    </GiSheetUiProviders>
  )
}

export function GiSheetUiProviders({
  children,
  formulaTextCache,
}: {
  children: ReactNode
  formulaTextCache: ContextType<typeof FormulaTextCacheContext>
}) {
  return (
    <FormulaTextCacheContext.Provider value={formulaTextCache}>
      <FormulaTextContext.Provider value={formulaText as FormulaTextFunc}>
        <TagDisplayContext.Provider value={TagDisplay as TagDisplayComponent}>
          <FullTagDisplayContext.Provider
            value={FullTagDisplay as FullTagDisplayComponent}
          >
            <TagTitleColorContext.Provider value={fieldTitleColor}>
              {children}
            </TagTitleColorContext.Provider>
          </FullTagDisplayContext.Provider>
        </TagDisplayContext.Provider>
      </FormulaTextContext.Provider>
    </FormulaTextCacheContext.Provider>
  )
}

function useCharacterAndEquipment(
  character: ICachedCharacter,
  equippedWeapon: string | undefined,
  equippedArtifacts: Record<ArtifactSlotKey, string | undefined> | undefined
) {
  const weapon = useWeapon(equippedWeapon ?? character.equippedWeapon)
  const arts = useArtifacts(equippedArtifacts ?? character.equippedArtifacts)
  return useMemo(
    (): TagMapNodeEntries =>
      memberAndEquipmentEntries('0', character, weapon, arts),
    [arts, character, weapon]
  )
}

function useTeammateMemberEntries(
  teammateKey: CharacterKey | '',
  src: Member,
  mainCharacterKey: CharacterKey,
  gear?: CharCalcGearOverride
) {
  const database = useDatabase()
  const character = useDataManagerBase(
    database.chars,
    teammateKey as CharacterKey
  )
  // Loadout override (M5): ids come from the resolved gear, so an
  // `undefined` slot subscribes to '' and stays empty — the equipped
  // piece in that slot must not leak back into the calc. No override
  // reads equipped gear exactly as before.
  const weapon = useWeapon(gear ? gear.weaponId : character?.equippedWeapon)
  const arts = useArtifacts(gear ? gear.artIds : character?.equippedArtifacts)
  return useMemo(() => {
    if (
      !teammateKey ||
      !character ||
      teammateKey === mainCharacterKey ||
      !isMember(src)
    )
      return EMPTY_ENTRIES
    return memberAndEquipmentEntries(src, character, weapon, arts)
  }, [arts, character, mainCharacterKey, src, teammateKey, weapon])
}

function memberAndEquipmentEntries(
  src: Member,
  character: ICachedCharacter,
  weapon: ReturnType<typeof useWeapon>,
  arts: ReturnType<typeof useArtifacts>
): TagMapNodeEntries {
  const artList = Object.values(arts)
    .filter(notEmpty)
    .map((art) => ({
      set: art.setKey,
      stats: [
        {
          key: art.mainStatKey,
          value: toDecimal(art.mainStatVal, art.mainStatKey),
        },
        ...art.substats
          .filter((s): s is typeof s & { key: SubstatKey } => !!s.key)
          .map((s) => ({
            key: s.key,
            value: toDecimal(s.accurateValue || s.value, s.key),
          })),
      ],
    }))
  return withMember(
    src,
    ...charData(character),
    ...(weapon ? weaponData(weapon) : []),
    ...artifactsData(artList)
  )
}
