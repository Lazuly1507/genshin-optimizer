import type { ParsedKitFile } from '../domain/ingest'
import type {
  EffectDefinition,
  FieldPresence,
  PartyTagCondition,
  RecipientScope,
  StateDefinition,
} from '../domain/kit'

export interface CompiledKitOutput {
  readonly characterKey: string
  readonly code: string
  readonly compiledEffectsCount: number
  readonly skippedNeedsReviewCount: number
  readonly warnings: readonly string[]
}

function toSafeIdentifier(raw: string): string {
  const tail = raw.includes(':') ? raw.split(':').pop()! : raw
  return tail.replace(/[^a-zA-Z0-9_]/g, '_')
}

function mapBuffTarget(scope: RecipientScope): string {
  switch (scope) {
    case 'self':
      return 'ownBuff'
    case 'other-allies':
      return 'notOwnBuff'
    case 'party':
    case 'active':
    case 'party-filtered':
      return 'teamBuff'
  }
}

const PERCENT_SCALING_STATS = new Set([
  'enerRech',
  'enerRech_',
  'critRate',
  'critRate_',
  'critDMG',
  'critDMG_',
  'heal_',
])

function mapStatSource(statSource: string): string {
  switch (statSource) {
    case 'base-atk':
      return 'own.base.atk.withTag({ ele: null })'
    case 'total-atk':
      return 'own.final.atk.withTag({ ele: null })'
    case 'base-hp':
      return 'own.base.hp.withTag({ ele: null })'
    case 'hp':
      return 'own.final.hp.withTag({ ele: null })'
    case 'base-def':
      return 'own.base.def.withTag({ ele: null })'
    case 'def':
      return 'own.final.def.withTag({ ele: null })'
    case 'eleMas':
      return 'own.final.eleMas.withTag({ ele: null })'
    case 'enerRech':
    case 'enerRech_':
      return 'own.final.enerRech_.withTag({ ele: null })'
    case 'critRate':
    case 'critRate_':
      return 'own.final.critRate_.withTag({ ele: null })'
    case 'critDMG':
    case 'critDMG_':
      return 'own.final.critDMG_.withTag({ ele: null })'
    case 'heal_':
      return 'own.final.heal_.withTag({ ele: null })'
    default:
      return `own.final.${statSource}.withTag({ ele: null })`
  }
}

function mapTargetStatKey(targetStat: string | undefined): string {
  switch (targetStat) {
    case 'critRate':
      return 'critRate_'
    case 'critDmg':
      return 'critDMG_'
    case 'atkPct':
      return 'atk_'
    case 'hpPct':
      return 'hp_'
    case 'defPct':
      return 'def_'
    default:
      return targetStat ?? 'atk'
  }
}

function cleanPct(val: number): number {
  return Number((val / 100).toPrecision(12))
}

function buildValueExpression(ef: EffectDefinition): string {
  const val = ef.value ?? 0
  const isFlatStat = ef.kind === 'flat-dmg' || ef.statSource !== undefined
  const valueNode = `percent(${cleanPct(val)})`

  if (!ef.statSource) {
    return ef.kind === 'stat-modifier' && ef.targetStat === 'atk'
      ? `constant(${val})`
      : valueNode
  }

  const statNode = mapStatSource(ef.statSource)
  const isPctStat = PERCENT_SCALING_STATS.has(ef.statSource)
  const threshold = isPctStat ? (ef.threshold ?? 0) / 100 : (ef.threshold ?? 0)
  const step = isPctStat ? (ef.step ?? 1) / 100 : (ef.step ?? 1)

  const effectiveStat =
    threshold > 0 ? `max(sum(${statNode}, -${threshold}), 0)` : statNode

  const rawBonus =
    step !== 1
      ? `prod(${effectiveStat}, ${Number((1 / step).toPrecision(12))}, ${valueNode})`
      : `prod(${effectiveStat}, ${valueNode})`

  let finalBonus =
    ef.cap !== undefined
      ? `min(${rawBonus}, percent(${cleanPct(ef.cap)}))`
      : rawBonus

  if (ef.dynamicCap) {
    const capStatNode = mapStatSource(ef.dynamicCap.stat)
    finalBonus = `min(${finalBonus}, prod(${capStatNode}, ${ef.dynamicCap.multiplier}))`
  }

  return isFlatStat ? finalBonus : finalBonus
}

function wrapConditions(
  expr: string,
  ef: EffectDefinition,
  stateCondExpr?: string
): string {
  let out = expr

  if (stateCondExpr) {
    out = `prod(${stateCondExpr}, ${out})`
  }

  if (ef.casterOnField === 'ON_FIELD') {
    out = `isActive.ifOn(${out})`
  } else if (ef.casterOnField === 'OFF_FIELD') {
    out = `prod(isActive.ifOff(1), ${out})`
  }

  if (ef.recipient === 'active' || ef.targetOnField === 'ON_FIELD') {
    out = `prod(destIsActive, ${out})`
  } else if (ef.targetOnField === 'OFF_FIELD') {
    out = `prod(sum(1, prod(-1, destIsActive)), ${out})`
  }

  if (ef.modeCondition) {
    const groupVar = toSafeIdentifier(ef.modeCondition.group)
    out = `cmpEq(${groupVar}.map({ '${ef.modeCondition.value}': 1 }), 1, ${out}, 0)`
  }

  if (ef.partyTagCondition) {
    out = wrapPartyTagCondition(out, ef.partyTagCondition)
  }

  if (ef.targetFilter?.factions && ef.targetFilter.factions.length > 0) {
    const checks = ef.targetFilter.factions.map(
      (f) => `cmpGE(own.common.${f.toLowerCase()}, 1, 1)`
    )
    out = `prod(${checks.join(', ')}, ${out})`
  }

  return out
}

function wrapPartyTagCondition(
  expr: string,
  cond: PartyTagCondition
): string {
  const tagNode = `team.common.${cond.tag.toLowerCase()}`
  if (cond.mode === 'THRESHOLD') {
    return `cmpGE(${tagNode}, ${cond.minCount}, ${expr})`
  }
  const capped =
    cond.maxCount !== null ? `min(${tagNode}, ${cond.maxCount})` : tagNode
  return `prod(${capped}, ${expr})`
}

function buildTargetEntry(ef: EffectDefinition, expr: string): string {
  const buff = mapBuffTarget(ef.recipient)
  const eles = ef.targetFilter?.elements

  switch (ef.kind) {
    case 'stat-modifier': {
      const statKey = mapTargetStatKey(ef.targetStat)
      const tier =
        statKey === 'atk' && ef.recipient === 'party' ? 'final' : 'premod'
      return `${buff}.${tier}.${statKey}.add(${expr})`
    }
    case 'flat-dmg': {
      if (eles && eles.length > 0) {
        return eles
          .map((e) => `${buff}.formula.base.${e}.add(${expr})`)
          .join(',\n  ')
      }
      return `${buff}.formula.base.add(${expr})`
    }
    case 'dmg-bonus': {
      if (eles && eles.length > 0) {
        return eles
          .map((e) => `${buff}.premod.dmg_.${e}.add(${expr})`)
          .join(',\n  ')
      }
      return `${buff}.premod.dmg_.add(${expr})`
    }
    case 'crit': {
      const critKey = ef.targetStat === 'critDmg' ? 'critDMG_' : 'critRate_'
      return `${buff}.premod.${critKey}.add(${expr})`
    }
    case 'independent-multi':
      return `// independent-multi: multiply hit base by sum(1, ${expr})`
    case 'reaction-bonus':
      return `${buff}.reaction.bonus.add(${expr})`
    case 'def-shred':
      return `enemyDebuff.common.defRed_.add(${expr})`
    case 'def-ignore':
      return `enemyDebuff.common.defIgn.add(${expr})`
    case 'res-shred':
      if (eles && eles.length > 0) {
        return eles
          .map((e) => `enemyDebuff.common.preRes.${e}.add(${expr})`)
          .join(',\n  ')
      }
      return `enemyDebuff.common.preRes.add(${expr})`
    case 'healing':
      return `${buff}.premod.incHeal_.add(${expr})`
    case 'post-dmg-record': {
      const meta = ef.postDmgMeta ?? {
        canCrit: false,
        inheritsDmgBonus: false,
      }
      return `// post-dmg-record (canCrit=${meta.canCrit}, inheritsDmgBonus=${meta.inheritsDmgBonus}): ${expr}`
    }
    case 'infusion':
    case 'utility':
      return `// ${ef.kind}: ${ef.id}`
  }
}

function buildStateConditionals(
  states: readonly StateDefinition[],
  characterKey: string
): {
  declarations: string[]
  stateCondMap: Map<string, string>
} {
  const declarations: string[] = []
  const stateCondMap = new Map<string, string>()

  const boolKeys: string[] = []
  for (const st of states) {
    const varName = toSafeIdentifier(st.id)
    const needsCond =
      st.durationSec !== undefined ||
      st.maxStacks > 1 ||
      (st.triggerQuota !== undefined && st.triggerQuota !== null)

    if (!needsCond) continue

    if (st.maxStacks > 1) {
      declarations.push(
        `const { ${varName} } = allNumConditionals('${characterKey}', true, 0, ${st.maxStacks})`
      )
      stateCondMap.set(st.id, varName)
    } else {
      boolKeys.push(varName)
      stateCondMap.set(st.id, `${varName}.ifOn(1)`)
    }
  }

  if (boolKeys.length > 0) {
    declarations.unshift(
      `const { ${boolKeys.join(', ')} } = allBoolConditionals('${characterKey}')`
    )
  }

  return { declarations, stateCondMap }
}

function buildModeConditionals(
  effects: readonly EffectDefinition[],
  characterKey: string
): string[] {
  const groups = new Map<string, Set<string>>()
  for (const ef of effects) {
    if (ef.audit.ambiguityFlag === 'NEEDS_REVIEW' || !ef.modeCondition) continue
    const group = toSafeIdentifier(ef.modeCondition.group)
    const set = groups.get(group) ?? new Set<string>()
    for (const opt of ef.modeCondition.options) set.add(opt)
    groups.set(group, set)
  }

  const declarations: string[] = []
  for (const [group, opts] of groups.entries()) {
    const optList = [...opts].map((o) => `'${o}'`).join(', ')
    declarations.push(
      `const { ${group} } = allListConditionals('${characterKey}', [${optList}])`
    )
  }
  return declarations
}

/**
 * Compiles a validated ParsedKitFile into TypeScript `TagMapNodeEntries`
 * compatible with `@genshin-optimizer/gi/formula`.
 */
export function compileKitToPando(data: ParsedKitFile): CompiledKitOutput {
  const states = data.states ?? []
  const { declarations: stateDecls, stateCondMap } = buildStateConditionals(
    states,
    data.characterKey
  )
  const modeDecls = buildModeConditionals(data.effects, data.characterKey)
  const declarations = [...stateDecls, ...modeDecls]

  const effectStateMap = new Map<string, string>()
  for (const st of states) {
    const condExpr = stateCondMap.get(st.id)
    if (!condExpr) continue
    for (const efId of st.effectIds) {
      effectStateMap.set(efId, condExpr)
    }
  }

  const warnings: string[] = []
  const entries: string[] = []
  let compiledEffectsCount = 0
  let skippedNeedsReviewCount = 0

  for (const ef of data.effects) {
    if (ef.audit.ambiguityFlag === 'NEEDS_REVIEW') {
      skippedNeedsReviewCount++
      const reason = ef.audit.reason ?? 'Flagged for manual review'
      warnings.push(`[NEEDS_REVIEW] ${ef.id}: ${reason}`)
      entries.push(
        [
          `// TODO [NEEDS_REVIEW]: ${reason}`,
          `// sourceQuote.en: ${ef.sourceQuote.en}`,
          `// sourceQuote.zh: ${ef.sourceQuote.zh}`,
        ].join('\n  ')
      )
      continue
    }

    const baseExpr = buildValueExpression(ef)
    const condExpr = effectStateMap.get(ef.id)
    const wrappedExpr = wrapConditions(baseExpr, ef, condExpr)
    const entry = buildTargetEntry(ef, wrappedExpr)
    entries.push(entry)
    compiledEffectsCount++
  }

  const code = [
    `// AUTO-GENERATED by lunaris-sync pando-compiler.ts — DO NOT EDIT BY HAND`,
    `import { cmpEq, cmpGE, constant, max, min, prod, sum } from '@genshin-optimizer/pando/engine'`,
    `import { destIsActive, isActive } from '../../../../libs/gi/formula/src/data/common/conds'`,
    `import type { TagMapNodeEntries } from '../../../../libs/gi/formula/src/data/util'`,
    `import {`,
    `  allBoolConditionals,`,
    `  allListConditionals,`,
    `  allNumConditionals,`,
    `  enemyDebuff,`,
    `  notOwnBuff,`,
    `  own,`,
    `  ownBuff,`,
    `  percent,`,
    `  team,`,
    `  teamBuff,`,
    `} from '../../../../libs/gi/formula/src/data/util'`,
    ``,
    ...declarations,
    ``,
    `export const ${data.characterKey}CompiledEntries: TagMapNodeEntries = [`,
    ...entries.map((e) => `  ${e},`),
    `]`,
    ``,
  ].join('\n')

  return {
    characterKey: data.characterKey,
    code,
    compiledEffectsCount,
    skippedNeedsReviewCount,
    warnings,
  }
}
