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
