// Beta (Lunaris Unreleased) overlay helpers for existing characters.
//
// Data source: Lunaris 7.3.50 (Unreleased ON, upcoming 7.4) diffed against
// live 7.3.0 on 2026-12-15, EN cross-checked against CHS. Beta constants are
// declared in each character sheet (dmBeta) instead of editing the generated
// official stats, so turning beta off restores official numbers exactly.
//
// Beta is ON by default: the `beta` conditional only has an `official`
// state, and betaOn is 1 whenever that state is not selected (including
// old saves where the conditional was never touched).
//
// Accord (小合仪) requires at least one Radiant Yang (显阳) and one Profound
// Yin (洞阴) Enlightened character in the party. Grand Accord (大合仪) is
// the 30s window after a Yang and a Yin character each use Skill/Burst
// within an unspecified interval (Lunaris glossary still shows "Xs").
// Both are manual conditionals, default off, because the engine does not
// track Enlightened team composition yet.
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { equal, greaterEq, unequal } from '@genshin-optimizer/gi/wr'
import { cond } from '../SheetUtil'
import type { IFieldDisplay } from '../fieldDisplay'
import type { DocumentSection } from '../sheet'
import type { ICharacterTemplate } from './charTemplates'

export function betaConds(key: CharacterKey) {
  const [condBetaPath, condBeta] = cond(key, 'beta')
  const [condAccordPath, condAccord] = cond(key, 'accord')
  const [condGrandAccordPath, condGrandAccord] = cond(key, 'grandAccord')
  const betaOn = unequal(condBeta, 'official', 1)
  const accordOn = greaterEq(betaOn, 1, equal(condAccord, 'on', 1))
  const grandAccordOn = greaterEq(betaOn, 1, equal(condGrandAccord, 'on', 1))
  return {
    condBetaPath,
    condBeta,
    condAccordPath,
    condAccord,
    condGrandAccordPath,
    condGrandAccord,
    betaOn,
    accordOn,
    grandAccordOn,
  }
}

export type BetaConds = ReturnType<typeof betaConds>

/** Gate a beta-only node behind betaOn (and optionally Accord/Grand Accord). */
export function betaGate(
  conds: BetaConds,
  node: Parameters<typeof greaterEq>[2],
  accord: 'accord' | 'grandAccord' | undefined = undefined
) {
  const gate =
    accord === 'accord'
      ? conds.accordOn
      : accord === 'grandAccord'
        ? conds.grandAccordOn
        : conds.betaOn
  return greaterEq(gate, 1, node)
}

/**
 * Conditional UI sections for the beta overlay, attached to the
 * lockedPassive (Enlightenment) talent element. `fields` are display
 * fields shown under the Accord state (buff nodes etc.).
 */
export function betaSections(
  ct: ICharacterTemplate,
  conds: BetaConds,
  opts: {
    accordFields?: IFieldDisplay[]
    grandAccordFields?: IFieldDisplay[]
    betaFields?: IFieldDisplay[]
    teamBuff?: boolean
  } = {}
): DocumentSection[] {
  return [
    ct.condTem('lockedPassive', {
      path: conds.condBetaPath,
      value: conds.condBeta,
      teamBuff: opts.teamBuff,
      name: 'Beta 7.3.50 (Beta-modified, mặc định bật)',
      states: {
        official: {
          name: 'Official — tắt beta',
          fields: [
            {
              text: 'Tắt toàn bộ thay đổi beta, quay về số chính thức 7.3.0.',
            },
          ],
        },
      },
    }),
    ct.condTem('lockedPassive', {
      path: conds.condAccordPath,
      value: conds.condAccord,
      teamBuff: opts.teamBuff,
      name: 'Accord 小合仪 (đội có ≥1 Radiant Yang 显阳 + ≥1 Profound Yin 洞阴)',
      states: {
        on: {
          fields: opts.accordFields ?? [
            { text: 'Accord đang bật (chỉ có tác dụng khi beta bật).' },
          ],
        },
      },
    }),
    ct.condTem('lockedPassive', {
      path: conds.condGrandAccordPath,
      value: conds.condGrandAccord,
      teamBuff: opts.teamBuff,
      name: 'Grand Accord 大合仪 (cửa sổ 30s)',
      states: {
        on: {
          fields: opts.grandAccordFields ?? [
            { text: 'Grand Accord đang bật (chỉ có tác dụng khi beta bật).' },
          ],
        },
      },
    }),
    ...(opts.betaFields
      ? [
          {
            canShow: conds.betaOn,
            fields: opts.betaFields,
          } as DocumentSection,
        ]
      : []),
  ]
}
