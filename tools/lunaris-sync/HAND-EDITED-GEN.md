# Hand-edited `*_gen` content — a regen will lose it

Root `AGENTS.md` rule 2 says never hand-edit `*_gen`. The content below
predates that rule (beta 7.3.50 integration, December 2026) and is still
load-bearing. `tools/lunaris-sync` cannot currently reproduce any of it,
so regenerating these files from game data — or a future beta sync that
overwrites them — silently deletes beta characters, sets and text fixes.
Recorded 2026-12-20 (M0a); fixing `lunaris-sync` to emit this properly is
deliberately **not** part of M0a.

## What is hand-edited

- **`libs/gi/stats/src/allStat_gen.json`** — Pingmo, Qingping, Anastasya
  (10000149) and Danica (10000147, both hand-fitted base stats +
  skillParam tables from the raw Lunaris cache, 2026-12-24) and the two
  7.3 artifact sets (Epochal Advent, Empyrean Sojourn) were added by
  hand. This is also why the M0a gate runs `gi-formula:gen-file` with
  `--exclude-task-dependencies`: the `gi-stats:gen-file` dependency
  would rewrite this file from the GenshinData submodule.
- **Localization `_gen`** (`libs/gi/dm-localization/assets/locales/`) —
  `char_Pingmo_gen.json`, `char_Qingping_gen.json`,
  `artifact_EpochalAdvent_gen.json`,
  `artifact_EmpyreanSojourn_gen.json`, `char_Anastasya_gen.json` and
  `char_Danica_gen.json` (plus the Anastasya/Danica entries in
  `charNames_gen.json`) exist only as
  hand-written files
  (en/vi/chs), including the proper beta descriptions.
- **`ef4350ae`** (local `c08e5b48`, the beta7350 audit patch) hand-edited
  `en/char_Xianyun_gen.json` and `en/char_Qingping_gen.json`. Xianyun's
  official EN description lives in `_gen`, so a future beta sync may
  overwrite that fix without any diff looking suspicious.

## Before any regen or beta sync

1. Diff the regenerated tree against this list; treat a disappearing
   Pingmo/Qingping/set entry as a stop, not a cleanup.
2. Prefer moving each item to a non-`_gen` overlay (rule 2) or teaching
   `lunaris-sync` to emit it, and delete the line here in the same commit.
3. `libs/gi/formula/src/meta.ts` and `formulaCatalog.ts` are the opposite
   case: fully generated from the formula `entries`, and the M0a gate
   (`tools/ci/check-gi-frontend.mjs`) fails if they are stale. Never
   hand-edit those two.
