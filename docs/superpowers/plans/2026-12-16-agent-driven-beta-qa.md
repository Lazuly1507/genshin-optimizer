# Agent-driven beta QA Implementation Plan

> **For agentic workers:** Execute inline; implement each step and verify it before proceeding.

**Goal:** Add screenshot-free, repeatable E2E checks that import a supplied GOOD snapshot, operate the real UI, and assert numeric beta deltas.

**Architecture:** Reuse the repository's Cypress frontend E2E project. Read an explicit import-file path from Cypress environment, import through Settings, locate the sample team by its four character keys, then use semantic text/DOM locators to toggle controls and inspect rendered metrics.

**Tech Stack:** TypeScript, Cypress, existing Nx frontend E2E target.

**Spec:** `docs/superpowers/specs/2026-12-16-agent-driven-beta-qa-design.md`

## Global Constraints

- Never mutate or commit the supplied import file.
- Exercise app behavior through UI controls; no direct state injection.
- Do not use screenshots as evidence or selectors.
- Numeric assertions require explicit expected deltas and unaffected-recipient checks.
- Ambiguous/unclassified mechanics remain flagged, not passed.

## Review Focus

- A foreign or malformed import path must fail with a clear Cypress assertion, not silently fall back to empty data.
- Team lookup must fail if the sample composition is absent or ambiguous.
- Toggling an effect must restore its original state and not corrupt the imported persistent test profile.
- A control that changes labels but not calculated output must fail the numeric-delta assertion.
- Recipients outside the beta eligibility set must remain unchanged.

---

### Task 1: Cypress import and team selection

**Files:**
- Create: `apps/frontend-e2e/src/e2e/beta-agent-qa.cy.ts`
- Modify: `apps/frontend-e2e/cypress.config.ts` only if environment forwarding is required.

**Interfaces:**
- Uses explicit `CYPRESS_GO_QA_IMPORT` path.
- Derives the team by joining `teams[].loadoutData[].teamCharId` to `teamchars[].key`.

- [ ] Load and validate the import JSON; require exactly one team containing Hu Tao, Yelan, Pingmo, and Citlali.
- [ ] Import via the Settings UI and open the derived team.
- [ ] Run Cypress against a fresh browser context and confirm the visible team composition.

### Task 2: DOM-driven numeric toggle assertions

**Files:**
- Modify: `apps/frontend-e2e/src/e2e/beta-agent-qa.cy.ts`

- [ ] Add reusable DOM helpers for finding a named conditional control and reading a named rendered stat/damage value.
- [ ] Toggle Hu Tao Paramita and assert her CRIT Rate rises by 12 percentage points while the post-state Flutter By condition remains separate.
- [ ] Toggle Pingmo Empyrean Sojourn's beta 4pc; assert +30 percentage points elemental DMG bonus on Hu Tao/Yelan/Pingmo and zero on Citlali; toggle back and assert all return to baseline.
- [ ] Log compact JSON records with test name, recipient, metric, before, after, delta, expected, and pass/fail.

### Task 3: Reproducible run instructions

**Files:**
- Create: `tools/lunaris-sync/AGENT-QA.md`

- [ ] Document Windows command using the supplied import path and short Nx socket directory.
- [ ] Document what the E2E suite proves and what remains manual/oracle-blocked.
- [ ] Run the focused E2E and relevant existing tests; confirm imported source remains unchanged and untracked.
