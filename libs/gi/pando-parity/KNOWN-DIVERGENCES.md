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
3. **Zhongli C2** — the +50% is team-wide in sheets. Decided: Pando
   keeps it on-field only until the live version is verified. The raw
   EN/CHS `accord_c2_shielded_dmg_bonus` has no "Active characters" /
   当前场上角色 clause (unlike `accord_p4_lithic_unity`); the gate
   follows the Jade Shield / Lithic Unity convention. Do not resolve it
   from live-game sources before that check (rule 11).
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
  hits were low. **Lunar/Stellar flat: pipeline done in M3.7a
  (2026-12-21), kits not migrated.** WR separates `_dmgInc` /
  `_reactionDmgInc` / `_directDmgInc` and Pando now mirrors that exactly
  (`trans.dmgInc` / `trans.reactionDmgInc` / `trans.directDmgInc`, plain
  bucket read by both halves, `trans.indirectFlat` structurally 0 for the
  `multi: 0` listings, no clamp on flat or total). Connected writers are
  still only the M3.6 Stellar Swirl indirect flats (Mizuki C1, Vodyanitsa
  A4, Qiqi C6 half — their direct half lands automatically when those
  kits' direct hits migrate, no second writer). Still unmigrated: Illuga
  Lunar-Crystallize _direct_ flat, Qiqi C6 + Valeriy Stellar-Conduct, and
  the Lauma / Columbina C4 / Linnea C1 / Zibai / Cyno A4 flats, which reach
  only their own direct listings, never a teammate's direct hit. The
  Wiki's indirect equation still lists no additive term (M3.6 caveat
  below).
- **WR `transDef`** is `frac(99999999, (5xlevel+500) x (1-defRed) x
  (1-defIgn))`, about 0.99999 at level 90 — approximately, not exactly, 1.
  Pando has never had it (classic, indirect or direct) and ignores DEF
  exactly, as the live formula does; M3.7a deliberately did not add it to
  `formula.special`, so no existing number moved silently. A parity assert
  against a WR reaction hit must allow that ~0.001% (more with DEF shred /
  ignore in the WR graph).
- **Lunar-Charged is solo 1.8, locked M2.5b (James, 2026-12-20); the rest
  of Lunar/Stellar is not re-modeled.** Live indirect DMG (Wiki "Damage",
  https://genshin-impact.fandom.com/wiki/Damage, crawled 2026-12-20) is
  per-contributor coefficient 3 for Lunar-Charged, ranked highest x0.6 +
  2nd x0.3 + 3rd/4th x0.05 with missing participants omitted, so one
  contributor is exactly 3 x 0.6 = 1.8. The Pando listing means "this
  character alone, highest contributor"; WR lists the unranked 3, so
  parity must allowlist the 0.6 and nobody may "fix" 1.8 back to 3. Team
  indirect DMG is **not modeled** — no contributor detection, ranking or
  other seats' stats, and no approximation of it inside the listing — so
  the real team hit is higher whenever someone else contributed. The solo
  listing's own plumbing has since been fixed in stages: the
  `6·EM/(EM+2000)` curve in M3.6a (classic 16 untouched), and in M3.7a the
  WR `special.ts` pipeline — separate `baseDmg_` (coefficient part only)
  and `specialDmg_` (outside, after CRIT) buckets, scoped flats, the
  direct `formula.special` / `customSpecial` hit, and standard CRIT
  (`total + variant + resist`, CR clamped 0..1, CD unclamped,
  `stellarconduct_electro` on the Electro half only; classic stays
  reaction-only). Standard CRIT is the one M3.7a change that moves real
  numbers today: Lunar-Charged / Stellar Swirl avg and crit listings now
  take the trigger's CRIT stats, and artifact CRIT enters their solver
  graph. What remains is kit
  migration, not plumbing: no kit writes the new buckets yet (the folded
  `baseDmg_` / `specialDmg_` amounts stay in `dmg_`, additive with the EM
  curve, so indirect reads `x(1+0)` and nothing is lost or
  double-counted), direct talent hits still go through ordinary
  `customDmg`, Stellar `_mult_` / Polestar has no writer (direct
  multiplier 1), and WR has no `elevated_` stat to model. M2.5b
  audited Electro `postRes` + shred, `dmg_.lunarcharged`-only Reaction
  Bonus, DEF ignored and the level multiplier as correct, and pinned them
  as convention/plumbing goldens, not live-exact numbers. Stellar Swirl
  0.75 is still the unranked initial hit (vortex 2 / 3 missing, no solo
  convention picked), Lunar-Crystallize is still 0 through M3.7 by
  James's decision — WR lists it at 1.6 both indirect
  (`transformativeReactions` multi, `trans.ts`) and direct (`lunar.ts`,
  which `formula.special` does use), so this is a reported, deliberate
  gap until a solo/ranking convention is picked — and Lunar-Bloom /
  Stellar-Conduct have no indirect DMG.

## What parity may claim

- **Top-1** from the WR/sheets side is trustworthy. **Top-5/10 across
  multiple workers is not a parity standard** — ordering there is not
  stable enough to assert against.
- The parity suite pins the WR side to the Official beta state and locks
  solo finals; it does not prove team-context or snapshot behaviour.

## M3.6 (2026-12-21) — indirect EM curve + Stellar Swirl flat only

Live check 2026-12-21: Wiki "Damage"
(https://genshin-impact.fandom.com/wiki/Damage), KQM Lunar guide
(https://keqingmains.com/misc/lunar/, Luna VI), WR `special.ts`. Lunar and
Stellar DO exist live and share `6*EM/(EM+2000)`; indirect coefficients
LC 3, LCrys 1.6, SS initial 0.75 / vortex 2 / 3, ranked 0.6/0.3/0.05/0.05;
Lunar-Bloom and Stellar-Conduct have no indirect DMG. Done: separate
per-reaction `transBase` branch (classic 16 untouched, solo LC 1.8 kept,
SS 0.75 unranked, LCrys/LB/SC still 0), and plain-`_dmgInc` Stellar Swirl
flats Mizuki C1, Vodyanitsa A4, Qiqi C6 half (WR gates: C6+Revelation+tick+
active teammate; `lockStellarRadianceSc` does not gate it). Caveat: Wiki's
component table lists an indirect Reaction Additive Base Bonus but its
indirect equation omits it, and ranking is unmodeled — flats ride unranked.

Explicitly NOT done in M3.6 (James's scope stop), list only:
- 7 Lunar kits whose `baseDmg_`/`specialDmg_` still fold into `dmg_`, with
  standard CRIT and direct hits unmigrated: **Columbina, Flins, Ineffa,
  Lauma, Nefer, Zibai, Linnea** (Stellar analogues Odette, Sandrone,
  TravelerCryo, Vesna, Mitya, Vodyanitsa C6 likewise).
- Direct/`directDmgInc` flats: Illuga LCrys direct, Lauma/Columbina/Zibai/
  Cyno own direct overlays, Qiqi C6 + Valeriy Stellar-Conduct (multi 0 —
  never wire into `trans.dmgInc`), Linnea C1 LCrys (listing 0 until a solo
  convention for 1.6 is picked), SS vortex 2/3, contributor ranking.
- Beta 7.3.50 kits (Pingmo/Qingping etc.) untouched; no live source was
  used to overwrite beta data.

## M3.7b (2026-12-21) — eight Lunar kits migrated; what remains

Done, superseding the "kits not migrated" notes above for Lunar only:
**Columbina, Flins, Ineffa, Lauma, Nefer, Zibai, Linnea, Illuga** write
`trans.baseDmg_` / `trans.specialDmg_` / `trans.dmgInc` /
`trans.directDmgInc` in their WR buckets (real Reaction Bonus stays
`premod.dmg_.lunar*`: Columbina domain, Flins A1, Ineffa C1, Lauma C2
Gleam, Zibai C2 Shift), and 25 direct listings are `formula.special`
(catalog/meta regenerated, dim `dmg` -> `special`; Nefer
`skill_nefer2Dmg` carries both dims, mutually exclusive by C6).
Lauma C6 and Linnea C6 special are team-wide per WR, Illuga's Lunar flat
is `directDmgInc` (Geo flat stays talent Additive Base), Linnea C1 team
flat and Lauma Pale Hymn Lunar flat now reach teammates' direct hits.
Pinned by `libs/gi/formula/src/lunarKits.spec.ts` (WR assembly, CRIT /
RES / no DEF, listing-local flats, indirect Lunar-Bloom /
Lunar-Crystallize 0). The "no kit migrated" comments in `reaction.ts` /
`prep.ts` / `tag.ts` / `sheet.ts` were corrected in M3.7c.

Still open, deliberate:

- **Saved targets from before M3.7b:** refs with dim `dmg` for the 24
  listings that became `special`-only no longer validate, so there is
  simply no target until it is re-picked (no wrong number). Picking a
  target in the UI is safe: `refFromJoinedRow` takes the live listing's
  dim, so Nefer C6 picks `special`, below C6 `dmg`. An old Nefer
  `skill_nefer2Dmg` `dmg` target still validates at C6 and computes the
  inactive half (nonzero, shared base; M3.7c hid it on the sheet, it did
  not zero the read) — re-pick the Special Reaction dim there.
- **Linnea C1 DEF — closed:** the C1 team/lumi flats now read
  `own.final.def.withTag({ ele: null })` (WR `total.def`); A4 eleMas
  stays `premod.def` agg (WR `premod.def`). No DEF writer reads
  `trans.dmgInc` or final DEF, so no cycle. Pinned in
  `lunarKits.spec.ts` (DEF% / flat DEF buffs and artifact DEF move the
  flat by coefficient x final DEF).
- **Polestar / Stellar `_mult_`, SS vortex, contributor ranking**
  unchanged (the Stellar kits, Cyno A4 and Qiqi C6 + Valeriy
  Stellar-Conduct migrated in M3.7d below);
  **Lunar-Crystallize indirect stays 0** through M3.7 by James's
  decision (WR 1.6), and `transDef` (~0.99999) is still not modeled.
- **UI outside this milestone:** `[object Object]` in 9 formula-ui
  sheets (template string around a ReactNode, e.g. `Ineffa.tsx:38`) and
  the "Elemental Skill" fallback title where a sheet UI has no skill row
  (`tagLabel` hard fallback) are display bugs that pre-date the
  migration; not fixed in M3.7b.

## M3.7c (2026-12-21) — listing-local overlays live; what is still not gated

Done: `name: null` dropped from exactly the two erase maps in
`libs/gi/formula/src/data/common/reaction.ts` — `reactionOnly` and the
standard (Lunar/Stellar) trans CRIT read — with no branch and no change
to the `name: null` in `conds.ts` / `read.ts` / `tag.ts` / `util.ts`.
`move` / `region` / the other reaction dimensions stay erased. Why this
cannot leak: a kit `extra` overlay carries its listing's `name`, sibling
listings carry a different one, and an indirect listing carries
`name: <trans>`; a named writer without the reaction dimension appears
in both `reactionOnly` reads and cancels, like an untagged one. Zibai C1
stride `lunarcrystallize_dmg_` (+220% Reaction Bonus inside the 6EM
curve: 3.5 at EM 0 with C2 Shift, coefficient part only, flats
untouched) and Linnea C2 crush lumi `critDMG_` (+150%, crush CRIT DMG 2.4
against hammer's 0.9 team-only) are therefore gathered, in their correct
buckets, with shift4Gleam / burst skill2 / hammer / pummeler / the
indirect listings pinned unchanged and a classic Lauma Bloom hit pinned
absolute (`lunarKits.spec.ts`, M3.7c block). Also: Nefer's sheet shows
only the active `skill_nefer2Dmg` half (`showIf` on the field refs,
mirroring the formula `cond`), and Zibai `skill_shift4GleamDmg` carries
moonsign 2 as its listing `cond` (WR `greaterEq(tally.moonsign, 2, …)`),
so below moonsign 2 it is neither listed nor pickable.

Honest limits, deliberate (James scoped M3.7c to UI/`cond`; no
`formula.gate` pipeline was built):

- **`cond: ''` and `showIf` gate listing and display, never the value.**
  Nefer's inactive `skill_nefer2Dmg` half read directly — or through an
  old saved target on that dim — is still nonzero, because
  `formula.base` is shared by name and both pipelines read the active
  half's base. The optimizer listing, the catalog rows (joined from the
  live listing) and now the talent sheet all show only the active half;
  only a direct read of the wrong dim is wrong.
- **Zibai `skill_shift4GleamDmg` direct read below moonsign 2:** the
  listing is cond-gated and the base keeps its own moonsign gate, but an
  external Lunar-Crystallize flat would still make a direct read nonzero
  where WR is 0. In a real team that state is unreachable with Zibai
  present — the flat writers (Illuga direct, Linnea C1) are moonsign
  characters themselves, so moonsign is already 2 — which leaves a
  theoretical/custom flat only.
- **Sandrone C2 beam (resolved in M3.7d):** the warning recorded here
  — a named+`move` overlay stays dead in the reaction reads, which
  erase `move` — was handled at migration time with a no-move copy of
  the overlay on the Stellar beam hits; see M3.7d below. The general
  rule stands: drop the `move` tag and pin the hit, do not un-erase
  `move` (WR reads no move DMG%/CRIT into a special hit).

## M3.7d (2026-12-21) — twelve Stellar kits migrated; what remains

Done, superseding the "Stellar kits not migrated" notes above:
**Cyno, Mitya, Odette, Qiqi, Sandrone, TravelerCryo, Valeriy, Vesna,
Vodyanitsa, Wriothesley, Yae Miko, Yumemizuki Mizuki** write their WR
buckets (`trans.baseDmg_` / `trans.specialDmg_` / plain
`trans.dmgInc`; real Reaction Bonus stays `premod.dmg_.stellar*`), 41
direct listings became `formula.special` and Wriothesley's five
Stellar-Conduct hits (`a1_hit3`, `a1_hit5`, `a1_lusterDmg`, `c6_hit5`,
`c6_lusterDmg`, plus the `c1Luster` / `c15Hit` conditionals) exist in
Pando for the first time — meta/catalog regenerated, listing labels
vi/en/chs, no new dim (`special` already labeled). Sandrone's C2 beam
`critDMG_` has a no-move copy on the four Stellar beam hits (the
M3.7c warning), Wriothesley's C1 `stellarconduct_dmg_` and C6 fist
CRIT are listing-local overlays on the attached pairs only (hit3 has
none, as in WR), Valeriy's `critDMG_.stellarconduct.electro` reaches
the Electro half only, and the M3.6 Stellar Swirl flats (Vodyanitsa
A4, Qiqi C6, Mizuki C1) now land in direct hits through the same
single plain-`dmgInc` writer, indirect unregressed. Pinned by
`libs/gi/formula/src/stellarKits.spec.ts` (WR assembly, SC
Electro+Cryo, SS Anemo+Cryo, CRIT / no DEF, overlay scoping, indirect
flats). Stellar kit migration is complete; Alyosha / Diona / Ifa and
artifact/weapon writers were out of scope and untouched.

Still open, deliberate:

- **Polestar `stellarconduct_mult_` migrated** (WR sheets
  `Reaction.tsx` tables + `stellar.ts`/`special.ts` shape; live
  wording chưa xác minh beyond WR): team cond `polestarStacks`
  zero-is-off (0 = off, 1..13 = stack 0..12), gate
  tally.cryo + tally.electro >= 1, direct multiplier `1 + _mult_`
  in `trans.directMulti`, plus teamBuff Cryo/Electro DMG Bonus
  (stack 0 = +20%). `stellarswirl_mult_` stays 1 (no WR writer
  anywhere). `superconduct` / `oppInsidePole` migrated (WR
  Reaction.tsx:86-200): either tick -40% Physical RES, OR logic
  never -80%, gate cryo+electro >= 1, no party-size requirement;
  live wording chưa xác minh beyond WR, especially the
  non-stacking exclusion. **SS vortex 2/3** (0.75 unranked initial only),
  **contributor ranking** (no team indirect DMG), **`transDef`**
  (~0.99999, DEF ignored exactly), and **`cond: ''` direct reads**
  (listing/display gating only, as in M3.7c — a direct read or old
  saved target on a cond-off Stellar listing can still be nonzero).
- **Saved targets from before M3.7d:** refs with dim `dmg` for the 41
  listings that became `special`-only no longer validate, so there is
  simply no target until it is re-picked (no wrong number), exactly
  as in M3.7b.
- **Valeriy / Qiqi Stellar-Conduct `trans.dmgInc`:** now wired to
  direct hits, but the SC indirect listing stays the structural 0
  (`multi: 0`, `trans.indirectFlat` 0) — the flats invent no indirect
  hit, and that is not a bug to "fix".
- **Cyno A4:** the bolt flat moved from `formula.base` to the
  listing-local `trans.dmgInc` `extra` (WR plain
  `stellarconduct_dmgInc` overlay), scope unchanged — his own direct
  bolt only, never a teammate, sibling or indirect listing. The A4
  EM read is now `final.eleMas` (WR `total.eleMas`, closed): final-tier
  team EM (Nahida A1, Sucrose A4, Mizuki, Key of Khaj-Nisut) counts;
  no eleMas writer reads `formula.base` / `trans.dmgInc`, so no cycle,
  and the boltStellar flat did not move buckets. Pinned in
  `stellarKits.spec.ts`.

Divergences found during the migration (the first two closed in the
M3.7d fixup, the rest recorded, not fixed):

- **Odette C6 team special — closed in the M3.7d fixup
  (2026-12-21):** `c6Team` is now WR's plain `teamBuff` (no
  `unequal(target.charKey, key)` guard, sheets Odette:308-320/524),
  still gated on Marvelous Splendor, so Odette stacks the 25% team
  half on her ungated-beyond-C6 20% `c6Self` (45% with Splendor on,
  20% off, teammate 25%). No parity allowlist needed for her own C6
  Stellar hits on this account. One shape difference remains, shared
  with her A1 self half: WR gates on the conditional being set at all
  (`unequal(condA1TeamSplendor, undefined)`, including an explicit
  0-stack pick), Pando's numeric conditional cannot tell unset from 0
  and gates on stacks ≥ 1.
- **Vesna C3/C5 and Vodyanitsa C3/C5 talent boosts — closed in the
  M3.7d fixup (2026-12-21):** both are C3 Elemental Skill +3 / C5
  Elemental Burst +3 per wording and WR (`skillC3`/`burstC5`), in the
  formula files and the hand-written `talentBoosts.ts` card table
  (its drift test re-parses the formula source).
- **Valeriy CRIT active gate:** Pando's dest-active gate on the C6
  CRIT writers differs from WR; kept as-is.
- **Wriothesley ordinary talent gaps** pre-date M3.7d (only the
  Stellar-Conduct nodes were added); not fixed here.
- **Missing formula-ui sheet fields, pre-existing:** Wriothesley
  (the five Stellar listings and both C1 conditionals have catalog
  labels but no authored sheet field/tick), Cyno, TravelerCryo locked
  passive, Qiqi `burst_stellar`, Mizuki, Odette C1. The optimizer
  catalog still lists the hits; the talent sheets do not show them.

## Decisions recorded 2026-12-24

- **Nefer / Zibai `cond`/`showIf`:** decided not to force 0 at the
  formula layer. The UI/`listFormulas` already hide the inactive
  `skill_nefer2Dmg` half and `skill_shift4GleamDmg` below its gate; an
  old saved target on the wrong dim is handled by re-picking it.
- **Stat Filter group B:** the five low-cost keys opened in `41b5f222`
  (`incHeal_`, `moveSPD_`, `cdRed_`, `<ele>_res_` as character RES,
  `<reaction>_dmg_`) stay as-is. `baseDmg_` / `specialDmg_` are
  postponed indefinitely; the merged `transformative_dmg_` and
  `elevated_` are dropped, not to be invented.

## Anastasya (10000149) — deferred pieces (2026-12-24)

Production kit is ungated (base kit independent of `static.beta7350`)
and hand-written in `libs/gi/formula/src/data/char/Anastasya.ts`.
Deliberately not modeled, do not guess:

- **P2 Lament for the Lost, whole passive:** Polestar Field further
  enhancement per buff grant + Starlight Prism instant buff (no numeric
  parameter in the payload; note `10000133` is Sandrone, Cryo Claymore,
  not a Starlight Prism entity — the parsed-kit NEEDS_REVIEW note that
  implies otherwise is wrong), Stellar Vortex / Drifting Vortex Lv.2
  upgrade, and Stellar Swirl base reaction multiplier +10%. The +10%
  bucket is unverified (direct multiplier vs indirect coefficient vs
  `trans.baseDmg_`, additive vs multiplicative against
  `polestarStacks`), so the shared `reaction.ts` sheet is untouched and
  `stellarswirl` directMulti stays 1.
- **Sealed Accolades sharing:** the dynamic division among un-Sealed
  members (1/(4-k)), the 8s post-Seal linger, C1's no-dispel clause and
  the C1 self-Seal "300% of original bonuses" clause (ambiguous: 300%
  of the split share = one full Accolades per teammate, vs 300% of the
  whole) are not simulated. `accoladesShare` is a manual one-share
  conditional, default off, granting one extra full Accolades value
  (C0-C3: +12% CRIT DMG, C1 Cryo ATK +15% / non-Cryo EM +60; C4+ x1.3).
- **C6 Honor Accolades possession:** "considered to possess the
  Accolades of all party members" for the Doom stage-3 proc is not
  simulated (tick Accolades / share manually). The proc listing itself
  is 250% of Doom stage 3, with C2 Honor 130% applied on top
  (BETA ASSUMPTION in the formula file).
- **Elevation bucket:** C2 +5% / C6 Love +10% party-wide and C6 Honor
  +20% self are `trans.specialDmg_` (Odette C6 precedent, additive
  within the bucket); whether Elevation stacks additively or
  multiplicatively per source is unverified. `formula.special` and the
  indirect pipeline both read `trans.specialDmg_`, so no pipeline gap.

## Danica (10000147) — beta assumptions (2026-12-24)

Pure-beta kit hand-written in `libs/gi/formula/src/data/char/Danica.ts`
from the raw Lunaris EN/CHS cache; registered in
`beta7350CharacterKeys` (quick-create hides her when beta is off).
Unverified buckets, wired conservatively and pinned in
`danica.spec.ts` — do not treat as confirmed:

- **Q Cleaner Will to Purge DMG +70.27% (Lv.10):** bucket unverified.
  Wired as a listing-local `premod.dmg_.stellarconduct` overlay on the
  Purge listings only (Zibai C1 precedent), so it cannot leak into
  ordinary `dmg_` or other Stellar-Conduct hits.
- **C2 Raise a Chorus 500%:** read as the TOTAL flat for Danica's
  Cleaner Stellar-Conduct hit (team 80% + own top-up 420%), never
  80 + 500. Stack consumption timing (10 stacks, reset rules) is not
  simulated; the flat applies while the Storm Anchor tick is on.
- **C6 Royal Guard Stellar-Conduct DMG +10%/1000 ATK (cap 40%):**
  bucket unverified; wired as `premod.dmg_.stellarconduct`
  (Reaction Bonus), destIsActive-gated to the on-field member.
- **C1 Q enhancement:** Royal Guard +100% / Cleaner +120% multiply the
  capped values (cap 400 -> 800 at Lv.10); whether the cap itself is
  enhanced is unverified.
- **P3 base Stellar-Conduct DMG:** continuous linear 0.7%/100 ATK cap
  14% (Anastasya/Odette shape), not stepped tiers. Stellar-Conduct
  only, per text; no Stellar Swirl writer.
- **Utility not modeled as numbers:** C1/C4 energy regeneration,
  Will to Cleanse accumulation rates, form-change restrictions, and
  the C4 shield-on-Cleaner-entry timing (shield listing is not
  form-gated). HP base fit is off by 1 at Lv.31/Lv.89 in the beta
  payload rounding.
