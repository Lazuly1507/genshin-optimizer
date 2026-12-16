# Agent-driven beta QA design

## Intent

Enable an agent to exercise the full Genshin Optimizer UI and verify beta calculations without relying on screenshots or visual clicking. The automation should use semantic DOM selectors, trigger real controls, capture rendered numeric outputs, and compare deltas against explicit expected behavior.

## Goals

- Import a user-selected GOOD JSON into Cypress's isolated browser profile without modifying the source file or the user's normal browser database.
- Find the requested sample team from imported members instead of hard-coding its team ID.
- Toggle source/personal/team beta controls and compare rendered stats numerically for affected and unaffected recipients; later slices can add damage-row oracles.
- Emit deterministic Cypress assertions and console-readable before/after values.
- Preserve the full frontend and existing Cypress setup.

## Non-goals

- No screenshot-based assertions or screenshot artifacts.
- No replacement of existing manual visual design review.
- No claiming semantic correctness for descriptions lacking an explicit expected-value oracle or trustworthy source classification.
- No use of or edits to personal import data in committed fixtures.

## Approach

Extend the existing Cypress frontend E2E project. Tests use its isolated browser context and the real app import flow, then query rendered controls and values through DOM/text selectors. This is preferred over a separate browser framework or direct database mutation because it exercises the shipped UI and engine together while requiring no screenshot loop.

## Constraints

- Use `import.json` as read-only test input; do not add it to Git.
- Seed only the browser instance launched by Cypress.
- Every numerical assertion must name the metric, recipient, control state, baseline, and expected delta/tolerance.
- Report unsupported/ambiguous mechanics as unverified rather than passing them by default.
