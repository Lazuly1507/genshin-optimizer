# Beta Calculation Audit Design

## Intent

Make it straightforward to check a new beta mechanic description against the calculator the app actually uses, while keeping the expected result independent from that calculator.

## Approaches

1. **Recommended — calculator-side audit harness.** Keep source claims with beta version/path/text, evaluate the app's production `Calculator`, and report expected vs actual with a tolerance. It reuses Pando/GO formulas and does not modify runtime behavior.
2. **Promote the kit-domain evaluator to the oracle.** Rejected because it would compare one new formula implementation against another, not the app's real calculation system.
3. **Only add browser scenarios.** Rejected as the primary layer because DOM tests are slower and do not expose the production formula trace; keep browser checks for important end-to-end confirmation.

## Design

Add a small typed audit claim and evaluator in `libs/gi/formula`. Each claim records stable source identity (`entityId`, beta `version`, `locale`, `path`, exact description text), an app formula `Tag`, a hand-derived numeric expected value, and an absolute tolerance. The evaluator reads the value through the production `Calculator`, returns a structured comparison result, and formats mismatches with source provenance and app formula identity. Tests construct the calculator using existing formula test utilities, not the kit-domain runtime.

## Goals and non-goals

- Goal: make each manually reviewed beta mechanic easy to register and check against the actual app formula engine.
- Goal: make failures point directly to the beta text/path and app formula tag.
- Non-goal: infer effects or numeric oracles automatically from prose.
- Non-goal: change production calculations, character sheets, or UI.
- Non-goal: write one scenario per team composition; claims describe mechanics and select only the minimum calculator inputs needed to exercise them.

## Constraints and success

No new dependencies. Existing formulas stay authoritative for actual values. The hand-derived expectation remains an independent oracle. A test proves exact match and a mismatch report includes both source and formula reference. Existing formula tests and typecheck pass.
