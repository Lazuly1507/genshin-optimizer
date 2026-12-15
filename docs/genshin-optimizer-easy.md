# Genshin Optimizer Easy (fork notes)

Fork of `frzyc/genshin-optimizer` (upstream commit `39eccbe`, 2026-11-22) on branch
`easy/lunaris-beta`. Goal: an easier-to-use optimizer that can import beta/unreleased
data from lunaris.moe (with **Show Unreleased ON**), including beta changes to
existing characters, cross-checked against the Chinese descriptions.

## Phase status

| Phase | Scope | Status |
|---|---|---|
| 1 | Upstream foundation, engine accuracy, build/test verification, docs | Done (see verification below) |
| 2 | Lunaris beta import/sync pipeline: add new beta entities **and patch existing characters**, ZH/EN description cross-check, coefficient-type classification, Beta/Beta-modified labels, validation report | Done for data 7.3.50 vs live 7.3.0 (see below); re-run per beta build |
| 3 | Simpler UI/UX on top of the verified engine/data | Done: `apps/easy-frontend` one-screen calculator, Show Unreleased on by default, Beta/Beta-modified labels |
| 4 | Extras: JSON import/export, quick build/weapon comparison, add-character/weapon templates, offline fallback | Done: build JSON import/export, saved comparison baseline, `tools/templates/`, bundled data snapshot + service worker |

## Architecture (upstream, reused as-is)

Nx monorepo, Yarn 3.4.1 workspaces, Node 24 (`.nvmrc`).

- `apps/frontend` — current Genshin Optimizer site (React + MUI), uses the
  Waverider engine (`libs/gi/wr`).
- `apps/gi-frontend` — newer frontend work.
- `libs/gi/wr` — Waverider calculation engine. Core hit formula
  (`libs/gi/wr/src/formula.ts`):

  ```
  dmg = (base + dmgInc) * (1 + dmgBonus) * critFactor * defFactor * resFactor * ampMulti
  ```

  - `dmgInc` (`*_dmgInc` stats): flat/base DMG increase, added to base.
  - `dmgBonus` (`*_dmg_` stats): DMG Bonus %, summed into one bucket.
  - There is **no generic independent-multiplier bucket** in Waverider yet
    (only reaction multipliers). Beta effects that multiply independently of
    DMG Bonus must not be folded into `*_dmg_`; Phase 2 adds a separate
    independent-multiplier path with tests:
    300% DMG Bonus + independent 150% => `(1+3.00) * (1+1.50) = 10`,
    **not** `1 + 3.00 + 1.50 = 5.5`.
- `libs/gi/formula` — Pando-engine Genshin implementation (newer engine).
- `libs/gi/sheets` — per-character/weapon/artifact modeling (buffs, conditionals).
- `libs/gi/stats` — extracted numeric data (`allStat_gen.json`: characters,
  weapons, artifacts) generated from the datamine pipeline (`libs/gi/dm`,
  git submodules: AnimeGameData2 + Hakushin data).
- `libs/gi/consts` — shared keys/types (elements, moves, stat keys).
- `libs/gi/good` — GOOD import format for scanner data.

## Windows quick start (no admin, no corepack)

Only Node.js 24 LTS is required. Yarn 3.4.1 already ships inside the repo
(`.yarn/releases/yarn-3.4.1.cjs`, referenced by `yarnPath` in `.yarnrc.yml`),
so `corepack enable` is **not** needed — on Windows it fails with
`EPERM ... C:\Program Files\nodejs\pnpx.CMD` unless PowerShell runs as
administrator, and that step can simply be skipped.

Do **not** tick "Automatically install the necessary tools…" in the Node
installer: it adds Chocolatey + Python + Visual Studio Build Tools/Windows
SDK (several GB) that this repo does not need; native dependencies ship
prebuilt for Windows.

Double-click one of the launchers in the repo root; each installs
dependencies on first run, then serves the **production preview** build
(not the Vite dev server — `nx serve` was observed hanging indefinitely at
"bundling dependencies…" on Windows, leaving a blank page):

- `run-easy.bat` — easy UI at http://localhost:4301
- `run-full.bat` — full upstream frontend at http://localhost:4300

First run builds once (slow); later runs reuse `dist/apps/<app>` and start
immediately. The launchers record the built commit in
`dist/apps/<app>/.built-commit` and rebuild automatically when it no longer
matches `git rev-parse HEAD`, so after `git pull` they never serve a stale
build and there is no need to delete `dist` by hand. If Nx asks
"Install Nx Console?", answer `n` — it asks only once and remembers the
answer.

Or run the same steps manually from PowerShell in the repo folder:

```powershell
node .yarn\releases\yarn-3.4.1.cjs install
node .yarn\releases\yarn-3.4.1.cjs nx preview frontend   # or: nx preview easy-frontend
```

Disk note: a full clone plus `node_modules` is roughly 5 GB. The intended
low-disk route is deploying this branch to GitHub Pages (full UI at the
site root, easy UI under `/easy/`) and deleting the local clone; user data
stays in the browser's localStorage either way.

## Build / test (verified 2026-12-15)

Standard upstream flow:

```bash
yarn install
yarn nx test gi-wr          # engine unit tests
yarn nx build frontend      # production build of the current site
yarn nx serve frontend      # dev server on http://localhost:4200
```

Verified in this fork's environment (Node v24.22.1):

- `nx test gi-wr`: **23/23 tests passed** (formula, differentiate, optimization).
- `nx build frontend`: **succeeded** (~28 s, output in `dist/apps/frontend`).

Environment note: if `yarn install` cannot reach the registry through a proxy,
`bun install --ignore-scripts` also works to populate `node_modules` from
`yarn.lock`; delete the generated `bun.lock` afterwards so Nx keeps using
`yarn.lock`. The repo also commits a Yarn cache under `.yarn/cache` for
offline installs.

## Updating game data (upstream way)

```bash
yarn reload-dm   # git submodule update --init   (datamine data)
yarn update-dm   # git submodule update --remote
```

Then regenerate stats/sheets following the upstream pipeline in `libs/gi/dm`
and `libs/gi/stats`. Phase 2 adds a Lunaris-based beta overlay on top of this
so unreleased data can be tested before it reaches the datamine pipeline,
without overwriting official data.

## Beta data rules (Phase 2 design)

1. **Show Unreleased ON** is the source dataset (data 7.3.50 / "New in 7.4
   compared with live 7.3" at time of writing), not the default released lists.
2. Beta data is an **overlay**: new entities are added with a `Beta` label;
   existing characters/weapons/artifacts whose numbers change are patched
   with a `Beta-modified` label and a visible old -> new diff. Turning
   Unreleased off returns exactly the official numbers.
3. Every coefficient is classified by type before modeling: talent scaling
   (%ATK/%HP/%DEF/%EM), flat/base DMG increase, DMG Bonus %, independent
   multiplier, CRIT, RES/DEF effects, reaction bonuses. Flat base DMG and
   DMG Bonus % are different coefficients and must never be conflated.
4. Descriptions are cross-checked **Chinese vs English** (Lunaris Settings ->
   Language -> 中文). The game's description phrasing is systematic; the
   classifier is built from recurring official ZH/EN templates validated
   against already-released characters, then applied to beta text. Unknown
   templates or ZH/EN conflicts are flagged in the validation report instead
   of being guessed.
5. Sync must validate schema (missing fields, changed structure) and report
   errors clearly; a failed sync never corrupts the official dataset.

## Phase 2 sync (verified 2026-12-15)

Endpoint layout (from the Lunaris site bundle; no public API docs):

```
GET https://api.lunaris.moe/data/version.json
GET https://api.lunaris.moe/data/{version}/charlist.json   (also weaponlist/artifactlist)
GET https://api.lunaris.moe/data/{version}/{en|chs}/char/{id}.json
GET https://api.lunaris.moe/data/{version}/{en|chs}/weapon/{id}.json
GET https://api.lunaris.moe/data/{version}/{en|chs}/artifact/{id}.json
```

Run it with:

```bash
bun tools/lunaris-sync/src/sync.ts            # cached, polite, low-rate
bun tools/lunaris-sync/src/sync.ts --refresh  # ignore cache after a beta update
```

It diffs the newest beta build against the live release and writes
`tools/lunaris-sync/data/beta-overlay.json` plus `sync-report.md`.
First verified run (7.3.50 vs 7.3.0): **4 added** (Pingmo 萍末, Qingping
青枰, two unnamed beta polearms), **11 beta-modified existing characters**
(Xiao, Zhongli, Chongyun, Ganyu, Keqing, Hu Tao, Yanfei, Yelan, Shenhe,
Xianyun, Anastasya), 458 unchanged, 0 errors. Unclassified or ZH/EN
conflicting coefficients are listed as warnings in the report and must be
reviewed before modeling — they are never guessed. The sync also caught
upstream data contamination (Jean's beta payload carrying Qingping
constellation entries const7-const12) and ignores stray constellation keys.

## Run / rebuild / upgrade

```bash
# 1. Update beta data from Lunaris (Show Unreleased dataset)
bun tools/lunaris-sync/src/sync.ts --refresh
# 2. Regenerate the easy UI data snapshot
python3 apps/easy-frontend/scripts/gen-data.py
# 3. Build + test
./node_modules/.bin/nx build easy-frontend
./node_modules/.bin/nx test easy-frontend
./node_modules/.bin/nx test gi-wr
cd tools/lunaris-sync && ../../node_modules/.bin/vitest run --config vitest.config.ts
# 4. Dev server
./node_modules/.bin/nx serve easy-frontend   # http://localhost:4201
```

After a new Genshin patch: re-run steps 1-3. The sync auto-detects the
newest beta build vs live release from `version.json`; review warnings in
`tools/lunaris-sync/data/sync-report.md` before modeling new mechanics.
To add an entity by hand, copy `tools/templates/new-character.json` or
`new-weapon.json`. Upstream engine updates: `git fetch origin && git merge
origin/main` on branch `easy/lunaris-beta` (our changes are isolated in
`apps/easy-frontend`, `tools/lunaris-sync`, `tools/templates`, `docs/`).
