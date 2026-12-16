# Character Kit Domain Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Build an object-oriented, source-auditable kit model and deterministic mechanics evaluator that can verify ability/state/effect/formula behavior against UI values.

**Architecture:** Keep Lunaris as a source adapter and preserve raw versioned payloads. Normalize selected full kits into immutable composed domain objects; execute generic `State`, `Effect`, and `Formula` classes in a runtime context that emits an evaluation trace. Model artifact set bonuses (Empyrean Sojourn 4pc) via `ArtifactSetDefinition` rather than inside a character kit, and prove the design on Hu Tao, Yelan, Pingmo, minimal Citlali (negative control), and Empyrean Sojourn 4pc before broadening roster support or integrating with the production damage engine.

**Tech Stack:** TypeScript, existing Lunaris sync pipeline, Vitest, existing Cypress headless UI project.

**Spec:** `docs/superpowers/specs/2026-12-16-kit-domain-engine-design.md`

## Global Constraints

- Preserve raw upstream payloads, locale, entity path, and exact source version.
- Stable IDs are locale-independent; names and descriptions are localized evidence.
- Definitions are immutable/serializable; runtime instances own mutable state.
- Unknown/conflicting mechanics are reported and excluded from confident evaluation.
- Never use the evaluator's own output as its only expected-value oracle.
- Do not migrate production GO sheet calculations during this first milestone.
- Do not commit `import.json` or generated user data.

## Review Focus

- **Localization sentence mismatch:** pair source evidence by stable upstream path/key, not sentence order; test missing and extra EN/ZH content.
- **Patch drift:** reject mixed live/beta source versions in one kit and retain raw snapshots for diffing.
- **State leakage:** turn off, expire, and reset effects; test that the next evaluation returns exactly to baseline.
- **Duplicate/non-stacking effects:** two activators for one named state must follow explicit stack policy; test max/replace/non-stack cases.
- **Unsupported formulas:** preserve unknown expression/effect types and fail the affected evaluation with a traceable diagnostic instead of zero or a guess.

---

### Task 1: Domain identity, evidence, and composed kit definitions

**Files:**
- Create: `tools/lunaris-sync/tsconfig.json` (`noEmit: true` typecheck config covering `src/` and `test/`)
- Create: `tools/lunaris-sync/src/domain/identity.ts`
- Create: `tools/lunaris-sync/src/domain/evidence.ts`
- Create: `tools/lunaris-sync/src/domain/kit.ts`
- Test: `tools/lunaris-sync/test/domain/kit.test.ts`

**Interfaces:**
- `EntityId`, `AbilityId`, `StateId`, and `EffectId` are branded/namespaced string IDs.
- `SourceEvidence` records source entity/version/locale/path/raw text/extraction/classification/review status.
- `CharacterKit` owns immutable `Ability[]`, `TriggerDefinition[]`, `StateDefinition[]`, `EffectDefinition[]`, and localized metadata.
- `ArtifactSetDefinition` shares `TriggerDefinition[]`, `StateDefinition[]`, and `EffectDefinition[]` with `CharacterKit` so set bonuses stay separate from character kits.
- `Ability` owns explicit `HitDefinition[]`; each hit has damage type, hit role, talent reference, and formula root ID.

- [x] Test uniqueness, locale-independent identity, source path retention, and kit/artifact composition for duplicate IDs and missing source evidence.
- [x] Implement immutable definitions and validation that reports duplicate IDs and broken formula/state/effect/trigger references.
- [x] Run `yarn vitest run --config tools/lunaris-sync/vitest.config.ts tools/lunaris-sync/test/domain/kit.test.ts` and `yarn tsc -p tools/lunaris-sync/tsconfig.json --noEmit` and confirm pass.

### Task 2: Formula expression objects and explainable evaluation

**Files:**
- Create: `tools/lunaris-sync/src/domain/formula.ts`
- Test: `tools/lunaris-sync/test/domain/formula.test.ts`

**Interfaces:**
- `Formula.evaluate(context): EvaluationResult` returns numeric value plus node trace.
- Expression classes: `Constant`, `ReadStat`, `Add`, `Multiply`, `ScaleFromStat`, `Cap`, and `Conditional`.
- Evaluation errors identify the formula node and missing input; they never coerce missing values to zero.

- [x] Test `(base + flat) * (1 + summedBonus) * product(independentMultipliers)` with independent hand-calculated anchors, including `(1 + 300%) * (1 + 150%) = ×10`, not `1 + 300% + 150% = ×5.5`.
- [x] Test percent/flat unit mismatch, caps, conditional branches, and missing-stat diagnostics.
- [x] Implement expression nodes and deterministic trace output.
- [x] Run `yarn vitest run --config tools/lunaris-sync/vitest.config.ts tools/lunaris-sync/test/domain/formula.test.ts` and confirm all intermediate values match the oracle.

### Task 3: Trigger, runtime state, and polymorphic effects

**Files:**
- Create: `tools/lunaris-sync/src/domain/state.ts`
- Create: `tools/lunaris-sync/src/domain/effect.ts`
- Create: `tools/lunaris-sync/src/domain/runtime.ts`
- Test: `tools/lunaris-sync/test/domain/runtime.test.ts`

**Interfaces:**
- `BattleContext.dispatch(event)` evaluates matching trigger predicates and updates runtime states using a deterministic simulation clock for durations, ICDs, and time-ramping effects.
- `RuntimeState` supports explicit activation, expiration, duration, stack policy, and ICD.
- `Effect.apply(snapshot, recipient): EffectResult` is polymorphic; first set includes `StatModifier`, `DamageBonus`, `FlatDamage`, `IndependentMultiplier`, and `ResistanceShred`.
- Stat resolution runs in explicit dependency order (base stats → `%`/flat stat modifiers → dependent conversions such as Max HP → capped Flat ATK) so dependent effects never read stale stats.
- UI toggle commands and simulated game events invoke the same state transition API.

- [x] Test on/off/reset, expiration, stack cap/refresh, ICD, recipient filters, dependent stat-conversion order, and non-stacking duplicate activators.
- [x] Test that inactive effects contribute zero and turning off restores the exact baseline.
- [x] Implement an event queue with deterministic event ordering and effect result trace.
- [x] Run `yarn vitest run --config tools/lunaris-sync/vitest.config.ts tools/lunaris-sync/test/domain/runtime.test.ts` and confirm deterministic repeatability.

### Task 4: Versioned kit ingestion adapter and roster snapshot

**Files:**
- Modify: `tools/lunaris-sync/src/lunaris.ts`
- Create: `tools/lunaris-sync/src/domain/ingest.ts`
- Modify: `tools/lunaris-sync/src/sync.ts` (add `--snapshot` / `--domain-report` flags while preserving existing `beta-overlay.json` output)
- Modify: `tools/lunaris-sync/.gitignore` (ignore `data/snapshots/` raw downloads; keep small synthetic test fixtures checked in)
- Test: `tools/lunaris-sync/test/domain/ingest.test.ts`

**Interfaces:**
- `fetchRosterSnapshot(version, locale): RawRosterSnapshot` returns the complete selected version/locale payload and acquisition metadata, stored under `tools/lunaris-sync/data/snapshots/<version>/<locale>/`.
- `normalizeKit(snapshot): CharacterKitDraft` maps stable upstream paths and multiplier entries to domain IDs/evidence without interpreting uncertain prose as effects.
- Existing `Coefficient[]` report can remain a derived audit view during the first milestone, not runtime source of truth.

- [x] Test stable mapping by upstream path, missing locale payload, unknown description preservation, and rejection of mixed-version payloads.
- [x] Implement cached snapshot acquisition under `data/snapshots/<version>/<locale>/` for the chosen version and all available character kits in EN/ZH; preserve raw files separate from normalized definitions.
- [x] Generate roster completeness and unresolved-classification reports without breaking existing `beta-overlay.json` / `sync-report.md` generation; do not auto-create effects from unclassified text.
- [x] Run `yarn vitest run --config tools/lunaris-sync/vitest.config.ts tools/lunaris-sync/test/domain/ingest.test.ts` with checked-in synthetic fixtures; run a cache-backed real-source sync with `--snapshot --domain-report` and review counts/warnings.

### Task 5: Vertical slice fixtures and integration oracle

**Files:**
- Create: `tools/lunaris-sync/src/domain/fixtures/hu-tao.ts`
- Create: `tools/lunaris-sync/src/domain/fixtures/yelan.ts`
- Create: `tools/lunaris-sync/src/domain/fixtures/pingmo.ts`
- Create: `tools/lunaris-sync/src/domain/fixtures/citlali.ts` (minimal character definition as negative recipient-filter control)
- Create: `tools/lunaris-sync/src/domain/fixtures/empyrean-sojourn.ts` (`ArtifactSetDefinition` for Empyrean Sojourn 4pc)
- Test: `tools/lunaris-sync/test/domain/kit-scenarios.test.ts`
- Modify: `apps/frontend-e2e/src/e2e/beta-agent-qa.cy.ts`

**Interfaces:**
- `createSampleBattleContext()` constructs the 4-member team (`HuTao`, `Yelan`, `Pingmo`, `Citlali`) with `Empyrean Sojourn 4pc` equipped on Pingmo and baseline from versioned definitions.
- Scenario fixtures explicitly encode the Paramita/Flutter By state relationship (including Hu Tao's 100% CRIT Rate cap: `Math.min(100, base + 12) - base`), recipient filters, and Empyrean 4pc effect.
- `EvaluationTrace` links UI test observations to scenario IDs (`scenarioId` field added to `recordDelta` JSON output in `beta-agent-qa.cy.ts`) without deriving expected values from the production evaluator.

- [x] Hand-derive scenario oracles from reviewed source evidence for +12 CRIT Rate non-stacking (with 100% CRIT Rate cap on Hu Tao) and +30 DMG Bonus recipient filter (`HuTao`/`Yelan`/`Pingmo` affected, `Citlali` unaffected).
- [x] Test affected and unaffected recipients, before/after state, and restoration to baseline in the domain runtime.
- [x] Compare the same rendered stat changes through the existing screenshot-free Cypress UI path and include `scenarioId` in `[agent-qa]` JSON output.
- [x] Run all domain tests (`yarn vitest run --config tools/lunaris-sync/vitest.config.ts`) and the focused Cypress spec; confirm `screenshots=0`, `video=false`, and user source import unchanged.

### Task 6: Documentation and completion gate

**Files:**
- Modify: `tools/lunaris-sync/AGENT-QA.md`
- Modify: `docs/superpowers/specs/2026-12-16-kit-domain-engine-design.md`

- [x] Document source refresh, snapshot/version selection, domain test commands, trace fields, and unresolved review workflow.
- [x] Report roster coverage separately from mechanics/oracle coverage; do not call the first slice a full audit.
- [x] Run `yarn tsc -p tools/lunaris-sync/tsconfig.json --noEmit`, `yarn vitest run --config tools/lunaris-sync/vitest.config.ts`, and focused Cypress UI tests; inspect diff and ensure user files and `data/snapshots/` are not staged.
