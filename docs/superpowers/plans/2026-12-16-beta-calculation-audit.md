# Beta Calculation Audit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Make beta mechanic claims easy to compare against the app's production formula calculator with independent numeric oracles and actionable mismatch output.

**Architecture:** Add a calculator-side audit helper in `libs/gi/formula`. Claims carry source provenance, a production formula tag, expected value, and tolerance; evaluation reads the actual value from `Calculator`. Do not use the kit-domain evaluator as the oracle and do not alter production formulas.

**Tech Stack:** TypeScript, existing Pando calculator, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-16-beta-calculation-audit-design.md`

## Global Constraints

- Keep the app's production `Calculator` authoritative for actual values.
- Keep expected values independently hand-derived.
- Preserve exact beta version, locale, source path, and description text in each claim.
- Do not infer runtime effects from unreviewed prose or change production behavior.
- Do not model one test per team composition; audit individual mechanic claims with minimal inputs.

## Review Focus

- Missing/non-numeric app formula result: reject with formula/source identity rather than treating as zero.
- Tolerance boundary: compare absolute difference inclusively and report delta/tolerance.
- Beta source drift: claim retains version, locale, path, and exact text for re-review.
- Wrong formula reference: mismatch output identifies the production formula tag used.
- Formula failure: preserve the original calculator error and include claim identity when wrapping it.

---

### Task 1: Typed audit claims and production calculator evaluator

**Files:**
- Create: `libs/gi/formula/src/betaCalculationAudit.ts`
- Create: `libs/gi/formula/src/betaCalculationAudit.spec.ts`

**Interfaces:**
- `BetaCalculationAuditClaim` has `id`, `source: { entityId, version, locale: 'en' | 'chs', path, text }`, `formula: Read`, `expected: number`, and `tolerance: number`.
- `evaluateBetaCalculationAudit(calculator: Calculator, claim): BetaCalculationAuditResult` returns `actual`, `delta`, `matches`, provenance, and the printable formula reference.
- `formatBetaCalculationAuditMismatch(result): string` emits a concise message with claim ID, source path/version/locale, formula reference, expected, actual, delta, and tolerance.
- A non-number or non-finite computed value raises a diagnostic error containing claim/source/formula identity; calculator exceptions remain visible with the same identity.

- [x] Write tests for exact match, inclusive tolerance boundary, mismatch diagnostics with source + formula, non-numeric result, and calculator exception context.
- [x] Run the new spec and observe it fail because the audit API is absent.
- [x] Implement the helper using the production `Calculator.compute()` and formula `Read`; no dependency on the kit-domain runtime.
- [x] Run the new spec and confirm all behaviors pass.

### Task 2: Documentation and regression gate

**Files:**
- Modify: `libs/gi/formula/src/index.ts`
- Modify: `tools/lunaris-sync/AGENT-QA.md`

- [x] Export the audit API and document the workflow: select a stable beta source path, record reviewed description, hand-calculate expected value, construct minimum production calculator inputs, evaluate referenced app formula, and review mismatch trace.
- [x] Run focused formula audit spec and existing formula project tests: 17 files, 110 passed, 8 skipped. TypeScript check was attempted but reports errors in unrelated existing formula/util/spec/config files; no diagnostics referenced the new audit files. Inspect the final diff.
