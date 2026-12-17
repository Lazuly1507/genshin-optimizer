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
  readonly betaAssumptionCount: number
  readonly skippedNonCalcCount: number
  readonly subFaction?: ParsedKitFile['subFaction']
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
    case 'self-or-active':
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

function refinementTable(values: readonly number[]): string {
  return `[-1, ${values.map((v) => cleanPct(v)).join(', ')}]`
}

function buildValueExpression(ef: EffectDefinition): string {
  if (ef.damageHit?.talentScaling) {
    const talent = ef.damageHit.talent ?? 'skill'
    const stat = mapStatSource(ef.statSource ?? 'total-atk')
    const table = `[${ef.damageHit.talentScaling.map((v) => cleanPct(v)).join(', ')}]`
    const multi = ef.damageHit.multiplierPercent ?? ef.value ?? 100
    return `prod(${stat}, percent(subscript(sum(own.char.${talent}, -1), ${table})), percent(${cleanPct(multi)}))`
  }

  const val = ef.value ?? 0
  const isFlatStat = ef.kind === 'flat-dmg' || ef.statSource !== undefined
  const valueNode = ef.refinementValues
    ? `percent(subscript(own.weapon.refinement, ${refinementTable(ef.refinementValues)}))`
    : `percent(${cleanPct(val)})`

  if (!ef.statSource) {
    let result = ef.kind === 'stat-modifier' && ef.targetStat === 'atk'
      ? `constant(${val})`
      : valueNode
    if (ef.copyRatio !== undefined) {
      result = `prod(${result}, percent(${cleanPct(ef.copyRatio)}))`
    }
    return result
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

  const refinementCapValues = ef.refinementCapValues ?? ef.refinementCaps
  const capNode = refinementCapValues
    ? `percent(subscript(own.weapon.refinement, ${refinementTable(refinementCapValues)}))`
    : ef.cap !== undefined
      ? `percent(${cleanPct(ef.cap)})`
      : undefined
  let finalBonus = capNode ? `min(${rawBonus}, ${capNode})` : rawBonus

  if (ef.dynamicCap) {
    const capStatNode = mapStatSource(ef.dynamicCap.stat)
    finalBonus = `min(${finalBonus}, prod(${capStatNode}, ${ef.dynamicCap.multiplier}))`
  }

  if (ef.copyRatio !== undefined) {
    finalBonus = `prod(${finalBonus}, percent(${cleanPct(ef.copyRatio)}))`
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

  if (ef.minimumConstellation !== undefined) {
    out = `cmpGE(own.char.constellation, ${ef.minimumConstellation}, ${out}, 0)`
  }

  if (ef.casterFaction) {
    const wearerFaction = `own.common.count.${ef.casterFaction.faction.toLowerCase()}`
    out = ef.casterFaction.bonusPercent !== undefined
      ? `cmpGE(${wearerFaction}, 1, prod(${out}, sum(1, percent(${cleanPct(ef.casterFaction.bonusPercent)}))), ${out})`
      : `cmpGE(${wearerFaction}, 1, ${out})`
  }

  if (
    ef.recipient === 'active' ||
    (ef.recipient !== 'self-or-active' && ef.targetOnField === 'ON_FIELD')
  ) {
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
  const add = (node: string) =>
    ef.addOnce
      ? `${node}.addOnce('${ef.addOnce}', ${expr})`
      : `${node}.add(${expr})`

  switch (ef.kind) {
    case 'stat-modifier': {
      const statKey = mapTargetStatKey(ef.targetStat)
      const tier =
        statKey === 'atk' && ef.recipient === 'party' ? 'final' : 'premod'
      if (ef.recipient === 'self-or-active') {
        return [
          `ownBuff.${tier}.${statKey}.add(${expr})`,
          `notOwnBuff.${tier}.${statKey}.add(prod(destIsActive, ${expr}))`,
        ].join(',\n  ')
      }
      return add(`${buff}.${tier}.${statKey}`)
    }
    case 'flat-dmg': {
      if (eles && eles.length > 0) {
        return eles
          .map((e) => add(`${buff}.formula.base.${e}`))
          .join(',\n  ')
      }
      return add(`${buff}.formula.base`)
    }
    case 'dmg-bonus': {
      if (ef.recipient === 'self-or-active') {
        const tags = ef.targetFilter?.moves?.length
          ? ef.targetFilter.moves.map((move) => `dmg_.${move}`)
          : eles?.length
            ? eles.map((e) => `dmg_.${e}`)
            : ['dmg_']
        return tags
          .flatMap((tag) => [
            `ownBuff.premod.${tag}.add(${expr})`,
            `notOwnBuff.premod.${tag}.add(prod(destIsActive, ${expr}))`,
          ])
          .join(',\n  ')
      }
      const tags = ef.targetFilter?.moves?.length
        ? ef.targetFilter.moves.map((m) => `premod.dmg_.${m}`)
        : eles?.length
          ? eles.map((e) => `premod.dmg_.${e}`)
          : ['premod.dmg_']
      return tags.map((tag) => add(`${buff}.${tag}`)).join(',\n  ')
    }
    case 'crit': {
      const critKey = ef.targetStat === 'critDmg' ? 'critDMG_' : 'critRate_'
      return add(`${buff}.premod.${critKey}`)
    }
    case 'independent-multi':
      return ef.targetEffectId
        ? `// linked independent-multi ${ef.id} -> ${ef.targetEffectId}: ${expr}`
        : `// independent-multi: multiply hit base by sum(1, ${expr})`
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

function linkedMultiplierExpression(
  effect: EffectDefinition,
  stateCondition: string | undefined
): string {
  const value = `percent(${cleanPct(effect.value ?? 0)})`
  const factor =
    effect.kind === 'independent-multi' ? value : `sum(1, ${value})`
  const condition = wrapConditions('1', effect, stateCondition)
  return `sum(1, prod(${condition}, sum(${factor}, -1)))`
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
    if (ef.skipFormula || ef.audit.ambiguityFlag === 'NEEDS_REVIEW' || !ef.modeCondition) continue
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

  const effectStateMap = new Map<string, string[]>()
  for (const st of states) {
    const condExpr = stateCondMap.get(st.id)
    if (!condExpr) continue
    for (const efId of st.effectIds) {
      const conditions = effectStateMap.get(efId) ?? []
      conditions.push(condExpr)
      effectStateMap.set(efId, conditions)
    }
  }
  const stateConditionFor = (effectId: string) => {
    const conditions = effectStateMap.get(effectId) ?? []
    return conditions.length ? `prod(${conditions.join(', ')})` : undefined
  }

  const warnings: string[] = []
  const entries: string[] = []
  let compiledEffectsCount = 0
  let skippedNeedsReviewCount = 0
  let betaAssumptionCount = 0
  let skippedNonCalcCount = 0
  const linkedMultipliers = new Map<string, EffectDefinition[]>()
  for (const ef of data.effects) {
    if (ef.skipFormula || !ef.targetEffectId) continue
    const list = linkedMultipliers.get(ef.targetEffectId) ?? []
    list.push(ef)
    linkedMultipliers.set(ef.targetEffectId, list)
  }

  for (const ef of data.effects) {
    if (ef.skipFormula) {
      skippedNonCalcCount++
      entries.push(
        [
          `// NON-CALC skipFormula: ${ef.id}`,
          `// sourceQuote.en: ${ef.sourceQuote.en}`,
          `// sourceQuote.zh: ${ef.sourceQuote.zh}`,
        ].join('\n  ')
      )
      continue
    }

    if (ef.targetEffectId) {
      if (ef.audit.ambiguityFlag === 'NEEDS_REVIEW' && !ef.audit.betaAssumption) {
        skippedNeedsReviewCount++
        warnings.push(`[NEEDS_REVIEW] ${ef.id}: ${ef.audit.reason ?? 'Flagged for manual review'}`)
      } else {
        compiledEffectsCount++
        if (ef.audit.betaAssumption) {
          betaAssumptionCount++
          warnings.push(`[BETA_ASSUMPTION] ${ef.id}: ${ef.audit.reason ?? 'Assumption requires beta confirmation'}`)
        }
      }
      entries.push(`// Linked modifier ${ef.id} -> ${ef.targetEffectId}`)
      continue
    }

    if (ef.audit.ambiguityFlag === 'NEEDS_REVIEW' && !ef.audit.betaAssumption) {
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
    const condExpr = stateConditionFor(ef.id)
    let entry: string
    if (ef.damageHit) {
      let hitBase = `prod(${baseExpr}, ${wrapConditions('1', ef, condExpr)})`
      for (const linked of linkedMultipliers.get(ef.id) ?? []) {
        if (linked.audit.ambiguityFlag === 'NEEDS_REVIEW' && !linked.audit.betaAssumption) continue
        hitBase = `prod(${hitBase}, ${linkedMultiplierExpression(linked, stateConditionFor(linked.id))})`
      }
      entry = `customDmg('${ef.damageHit.formulaName}', '${ef.damageHit.element}', '${ef.damageHit.move}', ${hitBase}, { cond: 'infer' })`
    } else {
      let effectExpr = wrapConditions(baseExpr, ef, stateConditionFor(ef.id))
      for (const linked of linkedMultipliers.get(ef.id) ?? []) {
        if (linked.audit.ambiguityFlag === 'NEEDS_REVIEW' && !linked.audit.betaAssumption) continue
        effectExpr = `prod(${effectExpr}, ${linkedMultiplierExpression(linked, stateConditionFor(linked.id))})`
      }
      entry = buildTargetEntry(ef, effectExpr)
    }
    if (ef.audit.betaAssumption) {
      betaAssumptionCount++
      warnings.push(`[BETA_ASSUMPTION] ${ef.id}: ${ef.audit.reason ?? 'Assumption requires beta confirmation'}`)
      entries.push(`// BETA ASSUMPTION: ${ef.audit.reason ?? 'Confirm against beta parameter data'}`)
    }
    entries.push(entry)
    compiledEffectsCount++
  }

  const code = [
    `// AUTO-GENERATED by lunaris-sync pando-compiler.ts — DO NOT EDIT BY HAND`,
    `import { cmpEq, cmpGE, constant, max, min, prod, subscript, sum } from '@genshin-optimizer/pando/engine'`,
    `import { customDmg } from '../../../../libs/gi/formula/src/data/util'`,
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
    ...(data.subFaction
      ? [`export const ${data.characterKey}SubFaction = '${data.subFaction}' as const`, ``]
      : []),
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
    betaAssumptionCount,
    skippedNonCalcCount,
    subFaction: data.subFaction,
    warnings,
  }
}
