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

const FLAT_TARGET_STATS = new Set(['atk', 'hp', 'def', 'eleMas'])

function sanitizeCommentText(text: string): string {
  return text.replace(/[\r\n\u2028\u2029]+/g, ' ').trim()
}

function isFlatTargetStat(ef: EffectDefinition): boolean {
  return (
    ef.kind === 'stat-modifier' &&
    !ef.statSource &&
    ef.targetStat !== undefined &&
    FLAT_TARGET_STATS.has(mapTargetStatKey(ef.targetStat))
  )
}

function cleanPct(val: number): number {
  return Number((val / 100).toPrecision(12))
}

function refinementTable(values: readonly number[]): string {
  return `[-1, ${values.map((v) => cleanPct(v)).join(', ')}]`
}

function getTargetEffectIds(ef: EffectDefinition): readonly string[] {
  const ids: string[] = []
  if (ef.targetEffectId) ids.push(ef.targetEffectId)
  if (ef.targetEffectIds) {
    for (const id of ef.targetEffectIds) {
      if (!ids.includes(id)) ids.push(id)
    }
  }
  return ids
}

const INFUSION_PRIO_ELEMENTS: Record<
  'overridable' | 'team' | 'nonOverridable',
  ReadonlySet<string>
> = {
  overridable: new Set([
    'physical',
    'hydro',
    'pyro',
    'cryo',
    'electro',
    'anemo',
    'dendro',
    'geo',
  ]),
  team: new Set(['hydro', 'pyro', 'cryo', 'electro', 'anemo', 'dendro']),
  nonOverridable: new Set([
    'hydro',
    'pyro',
    'geo',
    'cryo',
    'electro',
    'anemo',
    'dendro',
  ]),
}

function resolveInfusionPrioExpr(ef: EffectDefinition): string | undefined {
  const ele = ef.targetFilter?.elements?.[0]
  if (!ele) return undefined
  const tier: 'overridable' | 'team' | 'nonOverridable' = ef.unoverridable
    ? ele === 'physical'
      ? 'overridable'
      : 'nonOverridable'
    : ef.recipient !== 'self' && INFUSION_PRIO_ELEMENTS.team.has(ele)
      ? 'team'
      : 'overridable'
  if (!INFUSION_PRIO_ELEMENTS[tier].has(ele)) return undefined
  return `infusionPrio.${tier}.${ele}`
}

function buildElementTargetFilter(ef: EffectDefinition): string[] {
  if (ef.kind !== 'stat-modifier') return []
  const rawElements = ef.targetFilter?.elements ?? []
  const includeEles: string[] = []
  const excludeEles: string[] = [...(ef.targetFilter?.excludeElements ?? [])]
  for (const raw of rawElements) {
    if (raw.startsWith('!')) {
      const stripped = raw.slice(1)
      if (stripped) excludeEles.push(stripped)
    } else if (raw) {
      includeEles.push(raw)
    }
  }
  const checks: string[] = []
  if (includeEles.length === 1) {
    checks.push(`cmpEq(target.char.ele, '${includeEles[0]}', 1)`)
  } else if (includeEles.length > 1) {
    const clauses = includeEles.map((e) => `cmpEq(target.char.ele, '${e}', 1)`)
    checks.push(`cmpGE(sum(${clauses.join(', ')}), 1, 1)`)
  }
  for (const ele of excludeEles) {
    checks.push(`cmpNE(target.char.ele, '${ele}', 1)`)
  }
  return checks
}

function buildValueExpression(
  ef: EffectDefinition,
  stackValue?: string,
  enhancementGate?: string
): string {
  const base = buildBaseValueExpression(ef, stackValue)
  if (!ef.enhancement) return base
  // Enhanced total replaces the base value in one node (never adds):
  // cmpGE(gate, 1, enhanced, base). Plain percent/flat values only —
  // validate-kits rejects enhancement with scaling/cap/copy fields.
  const enh = ef.enhancement.value
  const enhanced = isFlatTargetStat(ef)
    ? `constant(${enh})`
    : ef.kind === 'res-shred'
      ? `percent(${cleanPct(enh === 0 ? 0 : -Math.abs(enh))})`
      : `percent(${cleanPct(enh)})`
  return `cmpGE(${enhancementGate ?? '1'}, 1, ${enhanced}, ${base})`
}

function buildBaseValueExpression(
  ef: EffectDefinition,
  stackValue?: string
): string {
  if (ef.kind === 'infusion') {
    return resolveInfusionPrioExpr(ef) ?? '0'
  }

  if (ef.damageHit?.talentScaling) {
    const talent = ef.damageHit.talent ?? 'skill'
    const stat = mapStatSource(ef.statSource ?? 'total-atk')
    const table = `[${ef.damageHit.talentScaling.map((v) => cleanPct(v)).join(', ')}]`
    const multi = ef.damageHit.multiplierPercent ?? ef.value ?? 100
    return `prod(${stat}, percent(subscript(sum(own.char.${talent}, -1), ${table})), percent(${cleanPct(multi)}))`
  }

  const val = ef.value ?? 0
  const isResShred = ef.kind === 'res-shred'
  const isFlatStat = ef.kind === 'flat-dmg' || ef.statSource !== undefined

  if (!ef.statSource) {
    if (ef.commonFlag === 'radianceSc') {
      return '1'
    }
    const talentIdx = `sum(own.char.${ef.talent ?? 'skill'}, -1)`
    const formatSubscript = (
      idxExpr: string,
      vals: readonly number[],
      isRefinement = false
    ): string => {
      const makeTable = (nums: readonly number[]) =>
        isRefinement
          ? refinementTable(nums)
          : `[${nums.map((v) => cleanPct(v)).join(', ')}]`
      if (isResShred) {
        if (vals.every((v) => v <= 0)) {
          return `percent(subscript(${idxExpr}, ${makeTable(vals)}))`
        }
        return `prod(-1, percent(subscript(${idxExpr}, ${makeTable(vals.map((v) => Math.abs(v)))})))`
      }
      return `percent(subscript(${idxExpr}, ${makeTable(vals)}))`
    }

    let result: string
    if (isFlatTargetStat(ef)) {
      if (ef.stackValues && stackValue) {
        result = `subscript(sum(${stackValue}, -1), [${ef.stackValues.join(', ')}])`
      } else if (ef.refinementValues) {
        result = `subscript(own.weapon.refinement, [-1, ${ef.refinementValues.join(', ')}])`
      } else if (ef.talentScaling) {
        result = `subscript(${talentIdx}, [${ef.talentScaling.join(', ')}])`
      } else {
        result = `constant(${val})`
      }
    } else if (ef.stackValues && stackValue) {
      result = formatSubscript(`sum(${stackValue}, -1)`, ef.stackValues)
    } else if (ef.refinementValues) {
      result = formatSubscript('own.weapon.refinement', ef.refinementValues, true)
    } else if (ef.talentScaling) {
      result = formatSubscript(talentIdx, ef.talentScaling)
    } else {
      const signedVal = isResShred ? (val === 0 ? 0 : -Math.abs(val)) : val
      result = `percent(${cleanPct(signedVal)})`
    }

    if (ef.copyRatio !== undefined) {
      result = `prod(${result}, percent(${cleanPct(ef.copyRatio)}))`
    }
    return result
  }

  const unsignedVal = isResShred ? Math.abs(val) : val
  const valueNode = ef.talentScaling
    ? `percent(subscript(sum(own.char.${ef.talent ?? 'skill'}, -1), [${ef.talentScaling.map((v) => cleanPct(isResShred ? Math.abs(v) : v)).join(', ')}]))`
    : ef.stackValues && stackValue
      ? `percent(subscript(sum(${stackValue}, -1), [${ef.stackValues.map((v) => cleanPct(isResShred ? Math.abs(v) : v)).join(', ')}]))`
      : ef.refinementValues
        ? `percent(subscript(own.weapon.refinement, ${refinementTable(ef.refinementValues.map((v) => (isResShred ? Math.abs(v) : v)))}))`
        : `percent(${cleanPct(unsignedVal)})`

  const statNode = mapStatSource(ef.statSource)
  const isPctStat = PERCENT_SCALING_STATS.has(ef.statSource)
  const threshold = isPctStat ? (ef.threshold ?? 0) / 100 : (ef.threshold ?? 0)
  const step = isPctStat ? (ef.step ?? 1) / 100 : (ef.step ?? 1)

  let effectiveStat =
    threshold > 0 ? `max(sum(${statNode}, -${threshold}), 0)` : statNode
  if (ef.statCap !== undefined) {
    const statCapVal = isPctStat ? cleanPct(ef.statCap) : ef.statCap
    effectiveStat = `min(${effectiveStat}, ${statCapVal})`
  }

  const rawBonus =
    step !== 1
      ? `prod(${effectiveStat}, ${Number((1 / step).toPrecision(12))}, ${valueNode})`
      : `prod(${effectiveStat}, ${valueNode})`

  const isFlatCap = ef.capUnit === 'flat'
  const refinementCapValues = ef.refinementCapValues ?? ef.refinementCaps
  const capNode = refinementCapValues
    ? isFlatCap
      ? `subscript(own.weapon.refinement, [-1, ${refinementCapValues.map((v) => (isResShred ? Math.abs(v) : v)).join(', ')}])`
      : `percent(subscript(own.weapon.refinement, ${refinementTable(refinementCapValues.map((v) => (isResShred ? Math.abs(v) : v)))}))`
    : ef.cap !== undefined
      ? isFlatCap
        ? `constant(${isResShred ? Math.abs(ef.cap) : ef.cap})`
        : `percent(${cleanPct(isResShred ? Math.abs(ef.cap) : ef.cap)})`
      : undefined
  let finalBonus = capNode ? `min(${rawBonus}, ${capNode})` : rawBonus

  if (ef.dynamicCap) {
    const capStatNode = mapStatSource(ef.dynamicCap.stat)
    finalBonus = `min(${finalBonus}, prod(${capStatNode}, ${ef.dynamicCap.multiplier}))`
  }

  if (ef.copyRatio !== undefined) {
    finalBonus = `prod(${finalBonus}, percent(${cleanPct(ef.copyRatio)}))`
  }

  if (isResShred) {
    finalBonus = `prod(-1, ${finalBonus})`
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

  if (ef.maximumConstellation !== undefined) {
    out = `cmpGE(own.char.constellation, ${ef.maximumConstellation + 1}, 0, ${out})`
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
      (f) => `cmpGE(target.common.${f.toLowerCase()}, 1, 1)`
    )
    out = `prod(${checks.join(', ')}, ${out})`
  }

  const eleChecks = buildElementTargetFilter(ef)
  if (eleChecks.length > 0) {
    out = `prod(${eleChecks.join(', ')}, ${out})`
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

function buildTargetFilterTags(
  baseKey: string,
  filter?: EffectDefinition['targetFilter'],
  allowMovesAndElements = true
): string[] {
  if (filter?.reactions?.length) {
    if (allowMovesAndElements && filter.elements?.length) {
      return filter.reactions.flatMap((reaction) =>
        filter.elements!.map((ele) => `${baseKey}.${reaction}.${ele}`)
      )
    }
    return filter.reactions.map((reaction) => `${baseKey}.${reaction}`)
  }
  if (allowMovesAndElements) {
    if (filter?.moves?.length) {
      return filter.moves.map((move) => `${baseKey}.${move}`)
    }
    if (filter?.elements?.length) {
      return filter.elements.map((ele) => `${baseKey}.${ele}`)
    }
  }
  return [baseKey]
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
      if (ef.targetFilter?.moves?.length) {
        return ef.targetFilter.moves
          .map((move) => add(`${buff}.formula.base.${move}`))
          .join(',\n  ')
      }
      if (eles && eles.length > 0) {
        return eles
          .map((e) => add(`${buff}.formula.base.${e}`))
          .join(',\n  ')
      }
      return add(`${buff}.formula.base`)
    }
    case 'dmg-bonus': {
      if (ef.recipient === 'self-or-active') {
        const tags = buildTargetFilterTags('dmg_', ef.targetFilter)
        return tags
          .flatMap((tag) => [
            `ownBuff.premod.${tag}.add(${expr})`,
            `notOwnBuff.premod.${tag}.add(prod(destIsActive, ${expr}))`,
          ])
          .join(',\n  ')
      }
      const tags = buildTargetFilterTags('premod.dmg_', ef.targetFilter)
      return tags.map((tag) => add(`${buff}.${tag}`)).join(',\n  ')
    }
    case 'crit': {
      const critKey = ef.targetStat === 'critDmg' ? 'critDMG_' : 'critRate_'
      const tags = buildTargetFilterTags(
        `premod.${critKey}`,
        ef.targetFilter,
        false
      )
      return tags.map((tag) => add(`${buff}.${tag}`)).join(',\n  ')
    }
    case 'independent-multi': {
      const targetIds = getTargetEffectIds(ef)
      return targetIds.length > 0
        ? `// linked independent-multi ${ef.id} -> ${targetIds.join(', ')}: ${expr}`
        : `// independent-multi${ef.targetFilter?.moves?.length ? ` [${ef.targetFilter.moves.join(', ')}]` : ''}: multiply hit base by ${expr}`
    }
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
    case 'infusion': {
      const prioExpr = resolveInfusionPrioExpr(ef)
      if (!prioExpr) return `// infusion: ${ef.id}`
      return add(`${buff}.reaction.infusionIndex`)
    }
    case 'utility':
      if (ef.commonFlag === 'radianceSc') {
        return add('ownBuff.common.radianceSc')
      }
      return `// ${ef.kind}: ${ef.id}`
  }
}

function linkedMultiplierExpression(
  effect: EffectDefinition,
  stateCondition: string | undefined,
  stackValue?: string
): string {
  const value =
    effect.stackValues && stackValue
      ? `percent(subscript(sum(${stackValue}, -1), [${effect.stackValues.map((v) => cleanPct(v)).join(', ')}]))`
      : effect.refinementValues
        ? `percent(subscript(own.weapon.refinement, ${refinementTable(effect.refinementValues)}))`
        : `percent(${cleanPct(effect.value ?? 0)})`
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
  const stateConditionFor = (effectId: EffectDefinition['id']) => {
    const conditions = effectStateMap.get(effectId) ?? []
    const usesStackValues = data.effects.some(
      (effect) => effect.id === effectId && effect.stackValues !== undefined
    )
    const stackState = usesStackValues
      ? states.find((state) => state.maxStacks > 1 && state.effectIds.includes(effectId))
      : undefined
    const stackStateVar = stackState ? toSafeIdentifier(stackState.id) : undefined
    const gated = conditions.map((condition) =>
      stackStateVar && condition === stackStateVar
        ? `cmpGE(${stackStateVar}, 1, 1, 0)`
        : condition
    )
    return gated.length ? `prod(${gated.join(', ')})` : undefined
  }
  const enhancementGateFor = (ef: EffectDefinition) => {
    if (!ef.enhancement) return undefined
    const gates: string[] = []
    if (ef.enhancement.minimumConstellation !== undefined)
      gates.push(
        `cmpGE(own.char.constellation, ${ef.enhancement.minimumConstellation}, 1, 0)`
      )
    for (const stateId of ef.enhancement.stateIds ?? []) {
      const cond = stateCondMap.get(stateId as never)
      if (!cond) throw new Error(`enhancement state ${stateId} not found (${ef.id})`)
      const state = states.find((s) => s.id === stateId)
      gates.push(
        state && state.maxStacks > 1 ? `cmpGE(${cond}, 1, 1, 0)` : cond
      )
    }
    return gates.length ? `prod(${gates.join(', ')})` : '1'
  }
  const stackValueFor = (effectId: EffectDefinition['id']) => {
    if (!data.effects.some((effect) => effect.id === effectId && effect.stackValues)) return undefined
    const state = states.find(
      (candidate) => candidate.maxStacks > 1 && candidate.effectIds.includes(effectId)
    )
    return state ? toSafeIdentifier(state.id) : undefined
  }

  const warnings: string[] = []
  const entries: string[] = []
  let compiledEffectsCount = 0
  let skippedNeedsReviewCount = 0
  let betaAssumptionCount = 0
  let skippedNonCalcCount = 0
  const linkedMultipliers = new Map<string, EffectDefinition[]>()
  for (const ef of data.effects) {
    const targetIds = getTargetEffectIds(ef)
    if (ef.skipFormula || targetIds.length === 0) continue
    for (const targetId of targetIds) {
      const list = linkedMultipliers.get(targetId) ?? []
      list.push(ef)
      linkedMultipliers.set(targetId, list)
    }
  }

  for (const ef of data.effects) {
    if (ef.skipFormula) {
      skippedNonCalcCount++
      entries.push(
        [
          `// NON-CALC skipFormula: ${ef.id}`,
          `// sourceQuote.en: ${sanitizeCommentText(ef.sourceQuote.en)}`,
          `// sourceQuote.zh: ${sanitizeCommentText(ef.sourceQuote.zh)}`,
        ].join('\n  ')
      )
      continue
    }

    const targetIds = getTargetEffectIds(ef)
    if (targetIds.length > 0) {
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
      entries.push(`// Linked modifier ${ef.id} -> ${targetIds.join(', ')}`)
      continue
    }

    if (ef.audit.ambiguityFlag === 'NEEDS_REVIEW' && !ef.audit.betaAssumption) {
      skippedNeedsReviewCount++
      const reason = sanitizeCommentText(ef.audit.reason ?? 'Flagged for manual review')
      warnings.push(`[NEEDS_REVIEW] ${ef.id}: ${reason}`)
      entries.push(
        [
          `// TODO [NEEDS_REVIEW]: ${reason}`,
          `// sourceQuote.en: ${sanitizeCommentText(ef.sourceQuote.en)}`,
          `// sourceQuote.zh: ${sanitizeCommentText(ef.sourceQuote.zh)}`,
        ].join('\n  ')
      )
      continue
    }

    const stackVar = stackValueFor(ef.id)
    const baseExpr = buildValueExpression(ef, stackVar, enhancementGateFor(ef))
    const condExpr = stateConditionFor(ef.id)
    let entry: string
    if (ef.damageHit) {
      let hitBase = `prod(${baseExpr}, ${wrapConditions('1', ef, condExpr)})`
      for (const linked of linkedMultipliers.get(ef.id) ?? []) {
        if (linked.audit.ambiguityFlag === 'NEEDS_REVIEW' && !linked.audit.betaAssumption) continue
        hitBase = `prod(${hitBase}, ${linkedMultiplierExpression(linked, stateConditionFor(linked.id), stackValueFor(linked.id))})`
      }
      entry = `customDmg('${ef.damageHit.formulaName}', '${ef.damageHit.element}', '${ef.damageHit.move}', ${hitBase}, { cond: 'infer' })`
    } else if (ef.kind === 'independent-multi') {
      const multiExpr = linkedMultiplierExpression(ef, condExpr, stackVar)
      entry = buildTargetEntry(ef, multiExpr)
    } else {
      let effectExpr = wrapConditions(baseExpr, ef, condExpr)
      for (const linked of linkedMultipliers.get(ef.id) ?? []) {
        if (linked.audit.ambiguityFlag === 'NEEDS_REVIEW' && !linked.audit.betaAssumption) continue
        effectExpr = `prod(${effectExpr}, ${linkedMultiplierExpression(linked, stateConditionFor(linked.id), stackValueFor(linked.id))})`
      }
      entry = buildTargetEntry(ef, effectExpr)
    }
    if (ef.audit.betaAssumption) {
      betaAssumptionCount++
      const reason = sanitizeCommentText(ef.audit.reason ?? 'Confirm against beta parameter data')
      warnings.push(`[BETA_ASSUMPTION] ${ef.id}: ${reason}`)
      entries.push(`// BETA ASSUMPTION: ${reason}`)
    }
    entries.push(entry)
    compiledEffectsCount++
  }

  const usesTarget = data.effects.some(
    (ef) =>
      !ef.skipFormula &&
      !(ef.audit.ambiguityFlag === 'NEEDS_REVIEW' && !ef.audit.betaAssumption) &&
      (Boolean(ef.targetFilter?.factions?.length) ||
        buildElementTargetFilter(ef).length > 0)
  )
  const usesInfusionPrio = data.effects.some(
    (ef) =>
      !ef.skipFormula &&
      !(ef.audit.ambiguityFlag === 'NEEDS_REVIEW' && !ef.audit.betaAssumption) &&
      ef.kind === 'infusion' &&
      Boolean(resolveInfusionPrioExpr(ef))
  )

  const code = [
    `// AUTO-GENERATED by lunaris-sync pando-compiler.ts — DO NOT EDIT BY HAND`,
    `import { cmpEq, cmpGE, cmpNE, constant, max, min, prod, subscript, sum } from '@genshin-optimizer/pando/engine'`,
    ...(usesInfusionPrio
      ? [`import { infusionPrio } from '../../../../libs/gi/formula/src/data/common/dmg'`]
      : []),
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
    ...(usesTarget ? [`  target,`] : []),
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
