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
// Yin (洞阴) Enlightened character in the party. Grand Accord (大合仪):
// ZH glossary "若此前8秒内，另一名拥有与之相反的启玄特性的角色也施放过
// 元素战技或元素爆发，则会使队伍中的角色获得持续30秒的大合仪效果；
// 该效果每18秒至多触发一次" -- trigger window 8s, duration 30s, ICD 18s
// (EN glossary still shows "Xs" for the window; ZH is decisive).
// Both are manual conditionals, default off, because the engine does not
// track Enlightened team composition yet.
//
// Accord/Grand Accord can be toggled per character (personal conditional)
// or once for the whole team in Team Settings (team conditional under
// ['resonance', ...], see enlightenmentSheet in Resonance.tsx). The two
// are combined with a boolean OR (max of 0/1 nodes), so enabling both the
// team toggle and a character's own toggle never stacks the effect twice.
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import type { NumNode } from '@genshin-optimizer/gi/wr'
import {
  constant,
  equal,
  greaterEq,
  infoMut,
  lookup,
  max,
  prod,
  target,
  unequal,
} from '@genshin-optimizer/gi/wr'
import type { IFieldDisplay } from '../fieldDisplay'
import { cond, condReadNode } from '../SheetUtil'
import type { DocumentSection } from '../sheet'
import type { ICharacterTemplate } from './charTemplates'

/** Team-level Accord toggle path (Team Settings > Enlightenment card). */
export const teamBetaAccordPath = ['resonance', 'BetaAccord']
/** Team-level Grand Accord toggle path (Team Settings > Enlightenment card). */
export const teamBetaGrandAccordPath = ['resonance', 'BetaGrandAccord']

const condTeamAccord = condReadNode(teamBetaAccordPath)
const condTeamGrandAccord = condReadNode(teamBetaGrandAccordPath)

export function betaConds(key: CharacterKey) {
  const [condBetaPath, condBeta] = cond(key, 'beta')
  const [condAccordPath, condAccord] = cond(key, 'accord')
  const [condGrandAccordPath, condGrandAccord] = cond(key, 'grandAccord')
  const betaOn = unequal(condBeta, 'official', 1)
  // OR of personal and team toggles: max() keeps this a 0/1 gate.
  const accordOn = greaterEq(
    betaOn,
    1,
    max(equal(condAccord, 'on', 1), equal(condTeamAccord, 'on', 1))
  )
  const grandAccordOn = greaterEq(
    betaOn,
    1,
    max(equal(condGrandAccord, 'on', 1), equal(condTeamGrandAccord, 'on', 1))
  )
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

/** Enlightened (启玄) characters in beta 7.3.50: 10 existing + Pingmo/Qingping. */
export const enlightenedCharKeys = [
  'Xiao',
  'Zhongli',
  'Chongyun',
  'Ganyu',
  'Keqing',
  'HuTao',
  'Yanfei',
  'Yelan',
  'Shenhe',
  'Xianyun',
  'Pingmo',
  'Qingping',
] as const

/**
 * Restrict a teamBuff node to Enlightened recipients only, so buffs whose
 * description says "Enlightened party members" do not leak to the whole
 * team. Returns 0 for non-Enlightened targets.
 */
export const enlightenedGate = lookup(
  target.charKey,
  Object.fromEntries(enlightenedCharKeys.map((k) => [k, constant(1)])),
  0
)

export function enlightenedTarget<T extends Parameters<typeof prod>[0]>(
  node: T
) {
  return prod(node, enlightenedGate)
}

/**
 * Label an independent-multiplier factor ("deals X% of original DMG") so the
 * formula tooltip shows e.g. "Hệ số nhân độc lập 1.100 = 1 + 0.100" instead
 * of a bare (1 + 0.100). Display only; the node value is unchanged.
 */
export function independentMulti(node: NumNode | number): NumNode {
  const info = { path: 'independentMulti', pivot: true } as const
  return typeof node === 'number' ? constant(node, info) : infoMut(node, info)
}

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
      name: ct.ch('beta.condName'),
      states: {
        official: {
          name: ct.ch('beta.officialName'),
          fields: [
            {
              text: ct.ch('beta.officialText'),
            },
          ],
        },
      },
    }),
    ct.condTem('lockedPassive', {
      path: conds.condAccordPath,
      value: conds.condAccord,
      teamBuff: opts.teamBuff,
      name: ct.ch('beta.accordName'),
      states: {
        on: {
          fields: opts.accordFields ?? [{ text: ct.ch('beta.accordOnText') }],
        },
      },
    }),
    ct.condTem('lockedPassive', {
      path: conds.condGrandAccordPath,
      value: conds.condGrandAccord,
      teamBuff: opts.teamBuff,
      name: ct.ch('beta.grandAccordName'),
      states: {
        on: {
          fields: opts.grandAccordFields ?? [
            { text: ct.ch('beta.grandAccordOnText') },
          ],
        },
      },
    }),
    // When Accord/Grand Accord is enabled from Team Settings instead of
    // this character's own toggle, the conditional state above stays off
    // and its fields would not render even though the numbers apply.
    // Show the same fields in a plain section in that case (personal
    // toggle off + effective gate on), without duplicating them when the
    // personal toggle is on.
    ...(opts.accordFields
      ? [
          {
            canShow: prod(conds.accordOn, unequal(conds.condAccord, 'on', 1)),
            fields: opts.accordFields,
          } as DocumentSection,
        ]
      : []),
    ...(opts.grandAccordFields
      ? [
          {
            canShow: prod(
              conds.grandAccordOn,
              unequal(conds.condGrandAccord, 'on', 1)
            ),
            fields: opts.grandAccordFields,
          } as DocumentSection,
        ]
      : []),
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
