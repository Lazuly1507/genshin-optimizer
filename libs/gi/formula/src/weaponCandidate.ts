import { tag } from '@genshin-optimizer/game-opt/engine'
import type { WeaponKey } from '@genshin-optimizer/gi/consts'
import type { NumNode } from '@genshin-optimizer/pando/engine'
import { cmpGE, prod } from '@genshin-optimizer/pando/engine'
import { own } from './data/util'
import type { TagMapNodeEntries, TagMapNodeEntry } from './data/util'
import { weaponEntriesByKey } from './data/weapon'

/**
 * Extra entries that make candidate weapons visible to the optimizer
 * WITHOUT mirroring every weapon into the global data (a901b652 did
 * that via a shared `weapon` sheet and the detached DAG grew ~107x).
 *
 * The calc itself only rereads the equipped weapon's sheet into `agg`
 * (`weaponData`), so the objective already contains the equipped
 * weapon's contribution E_eq. For each distinct candidate key we add a
 * count-gated copy of that weapon's entries under `agg` (src pinned to
 * the optimized member `0`, so teammates never receive the candidate's
 * teamBuff/notOwnBuff as if they wielded it), plus one ungated negative
 * copy of the equipped weapon. Total = E_eq + gate_k * E_k - E_eq,
 * i.e. exactly the selected candidate's contribution: no leak from
 * unselected candidates, no double-count of the equipped weapon.
 * `addOnce` stack channels (stackIn/stackTmp/stackOut) are dropped by
 * both sheet.ts register() and copyEntries below, so the global
 * conditional-gated stackOut of the equipped weapon stays as-is; the
 * copied teamBuff/notOwnBuff entries carry the gated value directly.
 *
 * Returns [] when the only candidate is the equipped weapon itself
 * (optWeapon off), keeping the detached DAG bit-identical.
 */
export function weaponCandidateEntries(
  candidateKeys: readonly WeaponKey[],
  equippedKey: WeaponKey,
  src: string = '0'
): TagMapNodeEntries {
  const keys = [...new Set(candidateKeys)]
  if (!keys.length || (keys.length === 1 && keys[0] === equippedKey)) return []
  return [
    ...keys.flatMap((key) =>
      copyEntries(key, src, (value) =>
        cmpGE(own.common.count.sheet(key as never), 1, value)
      )
    ),
    ...copyEntries(equippedKey, src, (value) => prod(-1, value)),
  ]
}

function copyEntries(
  key: WeaponKey,
  src: string,
  wrap: (value: NumNode) => NumNode
): TagMapNodeEntries {
  return (weaponEntriesByKey[key] ?? []).flatMap(
    ({ tag: entryTag, value }: TagMapNodeEntry) => {
      // Display-only / identity entries never feed the objective or a
      // stat filter; copying them only bloats the DAG (and string
      // listings would collide on unique accumulators).
      if (value.op === 'const' && typeof value.ex === 'string') return []
      if (entryTag.qt === 'listing' || entryTag.qt === 'weapon') return []
      if (entryTag.qt === 'formula' && entryTag.q !== 'base') return []
      if (
        entryTag.qt === 'stackIn' ||
        entryTag.qt === 'stackTmp' ||
        entryTag.qt === 'stackOut'
      )
        return []
      // No weapon data file uses reread entries (verified by scan);
      // wrapping one would re-gather the whole sheet ungated.
      if ((value.op as string) === 'reread') return []
      // Preserve the weapon-sheet context for reads inside the value
      // (conditionals, refinement, sheet-scoped stats), mirroring how
      // the agg reread evaluates the original entry.
      let scoped = value as NumNode
      if (
        (scoped.op === 'tag' || scoped.op === 'read') &&
        !entryTag.et?.endsWith('Buff')
      )
        scoped = { ...scoped, tag: { ...scoped.tag, sheet: key } } as NumNode
      else scoped = tag(scoped, { sheet: key })
      return [
        {
          tag: { ...entryTag, sheet: 'agg' as const, src: src as never },
          value: wrap(scoped),
        },
      ]
    }
  )
}
