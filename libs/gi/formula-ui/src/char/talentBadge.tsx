import { SqBadge } from '@genshin-optimizer/common/ui'
import { evalIfFunc } from '@genshin-optimizer/common/util'
import type { Document } from '@genshin-optimizer/game-opt/sheet-ui'
import type { TalentSheetElementKey } from './consts'

/**
 * Short talent badge (`C6`, `A4`, ...) for a conditional tick, so a tick
 * whose localized condition text does not name its constellation/passive
 * (Furina's C6 read only "After using Elemental Skill", M1.6b) still says
 * which talent it belongs to, in the mechanics column and on teammate
 * cards alike.
 *
 * An explicit marker in the conditional name wins over the sheet section:
 * several ticks live outside their own section (Keqing `c4MarkedHit` and
 * Shenhe `c6_quill_triggered` in `lockedPassive`, Clorinde `c6AfterSkill`
 * under skill). Checked over all 531 sheet conditionals: name and section
 * never disagree. Skill/burst/auto/lockedPassive ticks with no marker get
 * no badge rather than a guessed one (`a0*` stellar ticks included).
 */
export function condTalentBadge(
  name: string,
  talentKey: TalentSheetElementKey
): string | undefined {
  const cons = /constellation([1-6])/i.exec(name)
  if (cons) return `C${cons[1]}`
  const asc = /(?:ascension|asc)([14])/i.exec(name)
  if (asc) return `A${asc[1]}`
  const passive = /passive([12])/i.exec(name)
  if (passive) return passive[1] === '1' ? 'A1' : 'A4'
  // Leading (`c6`, `c2p`, `a4Stacks`), `_`-separated (`c6_quill...`) and
  // embedded uppercase (`DilucC6`, `lockC6Oz`, `RosariaA4`) markers.
  // Ascension passives are only A1/A4, so `a2`/`a3` are never badges.
  for (const re of [
    /^([caCA])([1-6])(?=$|[^0-9])/,
    /(?:^|_)([caCA])([1-6])(?=$|[^0-9])/,
    /([CA])([1-6])(?=$|[A-Z_])/,
  ]) {
    const m = re.exec(name)
    if (m && (m[1]!.toLowerCase() === 'c' || m[2] === '1' || m[2] === '4'))
      return `${m[1]!.toUpperCase()}${m[2]}`
  }
  const section = /^constellation([1-6])$/.exec(talentKey)
  if (section) return `C${section[1]}`
  if (talentKey === 'passive1') return 'A1'
  if (talentKey === 'passive2') return 'A4'
  return undefined
}

/** Conditional document with its talent badge in front of the tick label. */
export function withTalentBadge(
  document: Document,
  talentKey: TalentSheetElementKey
): Document {
  if (document.type !== 'conditional') return document
  const badge = condTalentBadge(document.conditional.metadata.name, talentKey)
  if (!badge) return document
  const { label } = document.conditional
  return {
    ...document,
    conditional: {
      ...document.conditional,
      // One span: num ticks lay the label out with flex space-between,
      // which stretched a bare badge fragment into a tall block.
      label: (calc, value) => (
        <span>
          {/* Dark chip, not the primary SqBadge: bool ticks are primary
              buttons, so a primary badge was invisible on them. */}
          <SqBadge
            sx={{
              mr: 0.75,
              backgroundColor: 'rgba(0,0,0,0.4)',
              color: '#fff',
              fontWeight: 700,
            }}
          >
            {badge}
          </SqBadge>
          {evalIfFunc(label, calc, value)}
        </span>
      ),
    },
  }
}
