# Agent-driven beta UI and calculation checks

The focused Cypress spec operates the real full frontend through DOM text and
buttons. It imports the supplied GOOD file into Cypress's isolated browser
profile; it does not edit the source file or the user's normal browser storage.
Screenshots and video recording are disabled for this run.

Start the production preview in one terminal, then run the spec from
`apps/frontend-e2e` in another PowerShell terminal:

```powershell
# Terminal 1 (repository root)
yarn nx preview frontend

# Terminal 2
Set-Location apps/frontend-e2e
$env:CYPRESS_GO_QA_IMPORT = (Resolve-Path ..\..\import.json).Path
yarn cypress run --config baseUrl=http://localhost:4300 --spec src/e2e/beta-agent-qa.cy.ts
```

The test requires exactly one four-member team containing Hu Tao, Yelan,
Pingmo, and Citlali. It verifies the imported Paramita/Flutter By/Panorama
conditions, checks the capped +12 percentage-point CRIT Rate effect and the
non-stacking behavior, and checks the Empyrean Sojourn beta 4pc's +30% DMG
Bonus recipient filter against the actual rendered stats. Each measurement is
emitted as one `[agent-qa]` JSON line. This first slice does not yet validate
damage-row formulas or optimizer/quick-artifact workflows.

This is an executable, repeatable sample—not proof that every beta tick,
weapon, artifact set, optimizer workflow, locale string, or source description
has been audited. Expand the spec with a named numeric oracle for each
additional behavior. Unknown/conflicting Lunaris descriptions remain manual
review items; no screenshot is used as a substitute for that oracle.

## Kit domain engine & versioned snapshots

- **Source refresh & snapshots:** Run `bun tools/lunaris-sync/src/sync.ts --snapshot --domain-report` (add `--refresh` to bypass `.cache/`) to persist raw versioned EN/CHS payloads under `tools/lunaris-sync/data/snapshots/<version>/<locale>/` (git-ignored) and write `tools/lunaris-sync/data/domain-roster-report.json`. If Bun is unavailable, run the same entry point with `node ./node_modules/jiti/lib/jiti-cli.mjs tools/lunaris-sync/src/sync.ts --snapshot --domain-report` from the repository root.
- **Domain tests & typecheck:**
  ```powershell
  node ./node_modules/vitest/vitest.mjs run --root tools/lunaris-sync
  node ./node_modules/typescript/bin/tsc -p tools/lunaris-sync/tsconfig.json --noEmit
  ```
- **Trace & scenario linking:** `BattleContext.evaluateFormula()` emits `EvaluationTrace` (`memberId`, `timestampSec`, `resolved.activeStates`, `resolved.effectResults`, `formulaTrace`, `value`). Cypress `recordDelta` emits `scenarioId` in each `[agent-qa]` JSON line (`hutao.paramita.self_crit_cap`, `hutao.paramita_flutter_by.non_stacking`, `empyrean.4pc.eligible_buff`, `empyrean.4pc.recipient_filter_excluded`, `empyrean.4pc.restored_baseline`).
- **Compare a beta claim with the app calculator:** Add a `BetaCalculationAuditClaim` beside formula tests with beta `version`, `locale`, `entityId`, exact source `path`/`text`, the app's formula `Read`, an independently hand-calculated `expected` value, and explicit absolute `tolerance`. Build the calculator with the existing `genshinCalculatorWithEntries()` helpers, then call `evaluateBetaCalculationAudit(calculator, claim)`; assert `result.matches` and include `formatBetaCalculationAuditMismatch(result)` in assertion failures. This evaluates the production formula engine directly; it does not use the separate kit-domain evaluator as its oracle.
- **Unresolved review workflow & coverage:** `normalizeKit()` maps stable upstream paths and preserves prose descriptions as `unresolvedDescriptions` (`reviewStatus: 'pending'`) without guessing runtime `Effect`s. Roster completeness (`domain-roster-report.json`) is reported separately from verified mechanics/oracle coverage (currently the 4-member Hu Tao / Yelan / Pingmo / Citlali + Empyrean 4pc vertical slice).
