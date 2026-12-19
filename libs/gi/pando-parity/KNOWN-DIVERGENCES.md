# Known Pando ↔ sheets divergences (do not "fix" parity by copying sheets)

`libs/gi/sheets` is a frozen oracle (root `AGENTS.md`, rule 2): read it,
never edit or re-audit it, and never model a beta/live update in it. This
note exists so a parity difference in the areas below is recognised as
already-decided instead of being investigated again — or, worse, "fixed"
by making Pando reproduce a sheets bug. Recorded 2026-12-20 (M0a) from
the beta 7.3.50 audits and James's 2A decision.

## 7 real bugs on the sheets side (Pando is correct)

1. **Qingping A4** — sheets stacks the bonus to 444%, about 216% ATK too
   much.
2. **Shenhe** — C4 double-counted at 10%/stack (correct: 5%); C6 not
   filtered by element; quill without the 5-move filter.
3. **Zhongli C2** — the +50% is team-wide in sheets. Pando provisionally
   keeps it on-field only, pending a recheck of the beta 7.3.50 wording
   (EN and CHS). This is the one entry here that may still move; do not
   resolve it from live-game sources (rule 11).
4. **Chongyun** — blade is 0 while off-field in sheets.
5. **Ganyu** — no Cryo-count condition, and multi-target stacking.
6. **Sara C6 and Candace Q** — team-wide in sheets (Sara C6 +60% Electro
   CRIT DMG should not reach the whole team; Candace Q likewise).
7. **Empyrean Sojourn** — gap when the wearer is not Enlightened.

## 2A is the long-term standard (6 characters diverge by design)

Pando `baseMulti` is `talent × stat`, flat DMG is added exactly once, and
an independent multiplier never multiplies flat DMG or catalyze. Sheets
computes this differently for **Yanfei, Xiao, Ganyu, HuTao, Keqing and
Zhongli** — e.g. secondary hits deemed X DMG (Yanfei A4, Xiao Feathered)
do not take the 2.4× / 1.2× in Pando. These are oracle exceptions, not
Pando bugs: parity expectations must allowlist them, and no independent
multiplier may be invented where the text does not state "X% of original
DMG".

## What parity may claim

- **Top-1** from the WR/sheets side is trustworthy. **Top-5/10 across
  multiple workers is not a parity standard** — ordering there is not
  stable enough to assert against.
- The parity suite pins the WR side to the Official beta state and locks
  solo finals; it does not prove team-context or snapshot behaviour.
