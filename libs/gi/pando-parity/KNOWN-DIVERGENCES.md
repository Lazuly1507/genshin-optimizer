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

## Reactions after M1.6a (2026-12-20)

Classic transformative DMG in Pando now follows the live formula checked
against the Genshin Impact Wiki, KQM TCL and gcsim (links and date in
`libs/gi/formula/src/data/common/reaction.ts`), which agrees with the WR
oracle coefficients: Overloaded 2.75, Shattered 3, Electro-Charged 2,
Superconduct 1.5, Swirl 0.6, Burning 0.25, Bloom 2, Burgeon/Hyperbloom 3,
times level multiplier, `1 + 16·EM/(EM+2000) + Reaction Bonus`, the RES
multiplier of the element dealt, and reaction-specific CRIT only.
Amplifying and Catalyze bonuses are connected the same way. Remaining,
deliberate gaps — a parity assert on reaction hits must allowlist these,
not "fix" them by copying sheets:

- **Flat Reaction Additive Base DMG Bonus, classic transformative: fixed
  in M2.5a (2026-12-20).** `trans.dmgInc` is added after
  `coeff x level x (1 + EM + Reaction Bonus)` and before RES / reaction
  CRIT (Wiki "Damage" and the WR oracle agree; link in `prep.ts`). A sweep
  of the frozen sheets found exactly two classic writers — Lauma Pale Hymn
  (+C2) Bloom/Hyperbloom/Burgeon and Yumemizuki Mizuki C1 Swirl — and both
  are connected, team-wide, once per hit. This agrees with WR, so it is not
  a divergence; it is recorded here because the previous entry said those
  hits were low. **Lunar/Stellar flat is still not connected** and must not
  be wired into `trans.dmgInc` by analogy: WR separates `_dmgInc` /
  `_reactionDmgInc` / `_directDmgInc`, the Wiki's indirect formula lists no
  additive term, and the listings here are unmodeled (below). Affected:
  Mizuki C1 Stellar Swirl (param only), Illuga Lunar-Crystallize _direct_
  flat, Qiqi C6 Stellar-Conduct (WR also has a Stellar Swirl half Pando
  lacks), Valeriy Stellar-Conduct and Vodyanitsa Stellar Swirl — the last
  four still sit in `formula.base.<reaction>`, which no reaction formula
  reads. Lauma / Columbina C4 / Linnea C1 / Zibai / Cyno A4 flat reaches
  only their own direct listings, never a teammate's direct hit.
- **WR `transDef`** is a `frac` that is approximately, not exactly, 1;
  Pando ignores DEF exactly, as the live formula does.
- **Lunar/Stellar are not re-modeled.** Live indirect DMG uses a
  `6·EM/(EM+2000)` curve, the contributor's standard CRIT, a separate
  Reaction Base DMG Bonus bucket (Pando kits fold `baseDmg_` /
  `specialDmg_` into `dmg_`), and contributor ranking (highest ×0.6,
  2nd ×0.3, 3rd/4th ×0.05); direct talent hits still go through ordinary
  `customDmg`. Lunar-Charged stays 1.8 in Pando, which is the solo-highest
  value of the live coefficient 3 (3 × 0.6), while WR lists the unranked 3;
  Stellar Swirl 0.75 is the unranked initial hit (vortex 2 / 3 missing),
  Lunar-Crystallize (live 1.6) is still 0, and Lunar-Bloom /
  Stellar-Conduct have no indirect DMG. M1.6a only gave these listings the
  shared RES / Reaction Bonus / reaction-CRIT plumbing; the individual vs
  solo convention is James's call for a later milestone.

## What parity may claim

- **Top-1** from the WR/sheets side is trustworthy. **Top-5/10 across
  multiple workers is not a parity standard** — ordering there is not
  stable enough to assert against.
- The parity suite pins the WR side to the Official beta state and locks
  solo finals; it does not prove team-context or snapshot behaviour.
