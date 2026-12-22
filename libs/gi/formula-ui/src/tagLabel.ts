import { shouldShowDevComponents } from "@genshin-optimizer/common/util";
import type { ElementWithPhyKey } from "@genshin-optimizer/gi/consts";
import type { Tag } from "@genshin-optimizer/gi/formula";
import {
  elementalData,
  type HitMoveKey,
  hitMoves,
  KeyMap,
} from "@genshin-optimizer/gi/keymap";

/** Pando-only display keys that are not Waverider `KeyMap` stats. */
const extraStatLabels: Record<string, string> = {
  char_lvl: "Character Level",
  weapon_lvl: "Weapon Level",
  resMulti_: "Enemy DMG RES Multiplier",
  critMulti: "Crit Multiplier",
  enemyLevel: "Enemy Level",
  levelCurve: "Level growth multiplier",
};
for (const [ele, { name }] of Object.entries(elementalData)) {
  extraStatLabels[`${ele}_resMulti_`] = `Enemy ${name} DMG RES Multiplier`;
}
// Lunar/Stellar pipeline nodes (M3.7a): KeyMap names these buckets in
// English only and statKey_gen has none of them, so route every composed
// `<trans>_<q>` key through sheet.extraStatLabel (vi/en/chs) instead of
// painting the English KeyMap name in vi/chs tooltips.
extraStatLabels.base_transformative_multi_ = "Base Transformative Multiplier";
const lunarStellarNames: Record<string, string> = {
  lunarcharged: "Lunar-Charged",
  lunarbloom: "Lunar-Bloom",
  lunarcrystallize: "Lunar-Crystallize",
  stellarconduct: "Stellar-Conduct",
  stellarswirl: "Stellar Swirl",
};
const lunarStellarSuffixes: Record<string, string> = {
  baseDmg_: "Base DMG Multiplier",
  specialDmg_: "Special DMG Bonus",
  directDmgInc: "Direct DMG Increase",
  reactionDmgInc: "Reaction DMG Increase",
  dmg_: "DMG Bonus",
  dmgInc: "DMG Increase",
  critRate_: "Crit Rate",
  critDMG_: "Crit DMG",
  multi_: "Multiplier",
};
for (const [trans, name] of Object.entries(lunarStellarNames))
  for (const [q, suffix] of Object.entries(lunarStellarSuffixes))
    extraStatLabels[`${trans}_${q}`] = `${name} ${suffix}`;

/**
 * Keys localized in `sheet.extraStatLabel` (vi/en/chs, M1.6b). The English
 * map above stays only as the plain-text/search fallback (`tagLabelStr`);
 * anything rendered goes through i18n in `TagLabel`.
 */
export const extraStatLabelKeys = new Set(Object.keys(extraStatLabels));

const chargedListingLabels: Record<string, string> = {
  charged_cyclic: "Cyclic Charged Attack DMG",
  charged_final: "Final Charged Attack DMG",
  charged_spin: "Spinning Charged Attack DMG",
  charged_spinning: "Spinning Charged Attack DMG",
  charged_aimed: "Aimed Shot",
  charged_aimedCharged: "Fully-Charged Aimed Shot",
  charged_fullyAimed: "Fully-Charged Aimed Shot",
  charged_stam: "Charged Attack Stamina Cost",
  charged_duration: "Charged Attack Duration",
};

// Wriothesley's Stellar-Conduct listings (M3.7d) have no authored sheet
// field yet, so without these the catalog would humanize the raw names.
// Names are unique across the catalog; en from `char_Wriothesley.json`
// (`lusterDmg` / `icicleDmg`), vi/chs in `sheet.listingLabel` from the
// repo's own Wriothesley text (Cú Đấm Huy Hoàng / 天辉·凌跃拳).
const stellarListingLabels: Record<string, string> = {
  a1_hit3: "Stellar-Conduct 3-Hit DMG",
  a1_hit5: "Stellar-Conduct 5-Hit DMG",
  a1_lusterDmg: "Luster: Vaulting Fist DMG",
  c6_hit5: "Stellar-Conduct 5-Hit Icicle DMG",
  c6_lusterDmg: "Luster: Vaulting Fist Icicle DMG",
};

// Generic listing names shared across characters/weapons (2026-12-22
// audit: 608 unauthored listings humanized to English; these patterns
// plus the element-suffix recursion below cover the generic share).
// vi/chs in `sheet.listingLabel`; burst_press/burst_throw use Yelan's
// official talent text (Sát Thương Kỹ Năng / Xúc Xắc Tinh Tế).
const genericListingLabels: Record<string, string> = {
  skill_press: "Elemental Skill Press DMG",
  skill_hold: "Elemental Skill Hold DMG",
  burst_press: "Skill DMG",
  burst_throw: "Exquisite Throw DMG",
  burst_dmg1: "Elemental Burst DMG 1",
  charged: "Charged Attack DMG",
  c1: "Constellation 1 DMG",
  c2: "Constellation 2 DMG",
  c4: "Constellation 4 DMG",
  c6: "Constellation 6 DMG",
  lockedPassive: "Locked Passive DMG",
  lockedPassive_dmg1: "Locked Passive DMG 1",
  lockedPassive_dmg2: "Locked Passive DMG 2",
  lockedPassive_heal: "Locked Passive Healing",
  dmg: "DMG",
  dmg_: "DMG Bonus",
  dmgAoe: "AoE DMG",
  dmgOnCryoOp: "DMG against Cryo-affected opponents",
  heal: "Healing",
  healing: "Healing",
  shield: "Shield",
  hitDmg: "Hit DMG",
  foam: "Sea-Dyed Foam DMG",
};

const plungingListingLabels: Record<string, string> = {
  plunging_dmg: "Plunging Attack DMG",
  plunging_low: "Low Plunge DMG",
  plunging_high: "High Plunge DMG",
};

/** Fallback English title for Pando formula listing `name`s without a sheet row. */
export function formulaListingLabel(name: string): string | undefined {
  const normal = /^normal_(\d+)$/.exec(name);
  if (normal) return `Hit ${Number(normal[1]) + 1}`;

  const chargedNum = /^charged_(\d+)$/.exec(name);
  if (chargedNum) return `Charged Attack Hit ${chargedNum[1]}`;

  const charged = chargedListingLabels[name];
  if (charged) return charged;

  const plunging = plungingListingLabels[name];
  if (plunging) return plunging;

  const stellar = stellarListingLabels[name];
  if (stellar) return stellar;

  if (name === "hit") return genericListingLabels.hitDmg;
  const generic = genericListingLabels[name];
  if (generic) return generic;

  const skillDmg = /^skill_dmg(\d+)$/.exec(name);
  if (skillDmg) return `Elemental Skill DMG ${skillDmg[1]}`;
  const skillHold = /^skill_hold(\d+)$/.exec(name);
  if (skillHold) return `Elemental Skill Hold DMG ${skillHold[1]}`;

  if (name === "skill") return "Elemental Skill";
  if (name === "burst") return "Elemental Burst";

  if (name.endsWith("_cd")) return "CD";
  if (name.endsWith("_duration")) return "Duration";
  if (name.endsWith("_enerCost")) return "Energy Cost";
  if (name.endsWith("_stam") || name.endsWith("_stamina")) {
    return "Stamina Cost";
  }

  return undefined;
}

/** Last-resort English title for catalog listing `name`s (optimize panel / tooltips). */
export function humanizeListingName(name: string): string {
  return name
    .replace(/_/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function catalogListingDisplayTitle(name: string): string {
  return formulaListingLabel(name) ?? humanizeListingName(name);
}

/** Raw game-data curve ids (`GROW_CURVE_HP_S5`, …) are internal static
 * node names, never display text (M3a). */
export const isGrowCurveKey = (key: string) => key.startsWith("GROW_CURVE_");

/** Resolve a `getTagLabel` key to the English title shown in formula text. */
export function tagLabelStr(key: string): string | undefined {
  if (isGrowCurveKey(key)) return extraStatLabels.levelCurve;
  return KeyMap.getStr(key) ?? extraStatLabels[key] ?? formulaListingLabel(key);
}

/**
 * Localized (`sheet.listingLabel`, vi/en/chs) form of
 * `formulaListingLabel`, for rendered tooltips/rows. Returns undefined
 * when KeyMap already names the key or no listing pattern matches, so
 * the English map stays only the plain-text/search fallback.
 * `skill` / `burst` and the generic listing maps come first: KeyMap names
 * some of those keys too (`skill`/`burst` as the talent *level* stats,
 * `dmg_` as the DMG Bonus stat), which made the branches below dead code
 * and left unauthored listings in English (Skill/Burst, and the four
 * weapon `dmg_` listings found by the 2026-12-22 reverse audit). Callers
 * must only pass listing names here (`TagLabel` gates on `tag.name`),
 * never stat keys.
 */
export function listingLabelI18n(
  name: string,
): { key: string; values?: Record<string, number>; ele?: string } | undefined {
  // Element-suffixed variants (`normal_0_pyro`, `plunging_low_electro`):
  // 235 of the 608 humanized listings in the 2026-12-22 audit. Resolve
  // the base label and let the renderer append the element name.
  const eleSuffix =
    /^(.+)_(anemo|geo|electro|hydro|pyro|cryo|dendro|physical)$/.exec(name);
  if (eleSuffix) {
    const base = listingLabelI18n(eleSuffix[1]);
    if (base) return { ...base, ele: eleSuffix[2] };
  }
  if (name === "skill" || name === "burst") return { key: name };
  if (
    chargedListingLabels[name] ||
    plungingListingLabels[name] ||
    stellarListingLabels[name] ||
    genericListingLabels[name]
  )
    return { key: name };
  if (KeyMap.getStr(name) || extraStatLabels[name]) return undefined;
  const normal = /^normal_(\d+)$/.exec(name);
  if (normal) return { key: "hit", values: { n: Number(normal[1]) + 1 } };
  const chargedNum = /^charged_(\d+)$/.exec(name);
  if (chargedNum)
    return { key: "chargedHit", values: { n: Number(chargedNum[1]) } };
  if (name === "hit") return { key: "hitDmg" };
  const skillDmg = /^skill_dmg(\d+)$/.exec(name);
  if (skillDmg) return { key: "skillDmg", values: { n: Number(skillDmg[1]) } };
  const skillHold = /^skill_hold(\d+)$/.exec(name);
  if (skillHold)
    return { key: "skillHold", values: { n: Number(skillHold[1]) } };
  if (name.endsWith("_cd")) return { key: "cd" };
  if (name.endsWith("_duration")) return { key: "duration" };
  if (name.endsWith("_enerCost")) return { key: "enerCost" };
  if (name.endsWith("_stam") || name.endsWith("_stamina"))
    return { key: "stam" };
  return undefined;
}

/** Stat highlight / KeyMap key for listing stat rows (not named formula hits). */
export function statKeyFromListingTag(tag: Tag): string {
  if (tag.name) return "";
  // Reaction nodes (M3.7a): KeyMap already names every
  // `<trans>_<q>` bucket (`lunarcharged_baseDmg_`, `_specialDmg_`,
  // `_directDmgInc`, `_reactionDmgInc`, `_dmgInc`, `_dmg_`, CRIT), so
  // compose that key instead of painting the raw `q` or the element
  // stat the hit happens to deal. The three pipeline nodes without a
  // KeyMap stat of their own take the WR name of the same factor.
  if (tag.q === "transMulti") return "base_transformative_multi_";
  if (tag["trans"] && tag.q) {
    const q =
      tag.q === "multi" || tag.q === "directMulti"
        ? "multi_"
        : tag.q === "indirectFlat"
          ? "dmgInc"
          : tag.q === "cappedCritRate_"
            ? "critRate_"
            : tag.q;
    const composed = `${tag["trans"]}_${q}`;
    if (tagLabelStr(composed)) return composed;
  }
  if (tag.ele && tag.q === "dmg_") return `${tag.ele}_dmg_`;
  if (tag.ele && tag.q) {
    const composed = `${tag.ele}_${tag.q}`;
    if (tagLabelStr(composed)) return composed;
  }
  if (tag.q === "cappedCritRate_") return "critRate_";
  return tag.q ?? "";
}

export function getTagLabel(tag: Tag | undefined | null): string {
  if (!tag) return "";
  const { et, q, qt, name, ele } = tag;
  if (et === "own" && qt === "formula" && q !== "base") {
    const n = name ?? q ?? "";
    return isGrowCurveKey(n) ? "levelCurve" : n;
  }
  if (q === "lvl") {
    if (et === "enemy") return "enemyLevel";
    if (qt === "weapon") return "weapon_lvl";
    return "char_lvl";
  }
  if (q === "def_mult_") return "enemyDef_multi_";
  if (q === "postRes") return ele ? `${ele}_resMulti_` : "resMulti_";
  if (q === "preRes") return ele ? `${ele}_enemyRes_` : "";
  if (q === "defRed_") return "enemyDefRed_";
  if (q === "defIgn") return "enemyDefIgn_";
  if (q === "critMulti") return "critMulti";
  const label = statKeyFromListingTag(tag) || q || qt || "";
  // Static level-curve nodes are named by their raw game-data id.
  return isGrowCurveKey(label) ? "levelCurve" : label;
}

/**
 * Log when a tag would render as a raw key. `q: '_'` (percent() dummy) always
 * errors; other unmapped keys only in dev (ZZZ `warnUnresolvedTagLabel`).
 */
export function warnUnresolvedTagLabel(tag: Tag, label: string): void {
  if (!label) return;
  if (tagLabelStr(label)) return;
  if (label !== "_" && !shouldShowDevComponents) return;
  console.error(
    "[gi-formula-ui] Unresolved tag label: expected a KeyMap entry or sheet title",
    { tag, label },
  );
}

/** Element / reaction / heal color for listing titles (field rows + tooltips). */
export function tagTitleColor(tag: Tag) {
  return KeyMap.getVariant(getTagLabel(tag)) ?? tag.ele ?? undefined;
}

export function moveBadgeLabel(move: string) {
  return hitMoves[move as HitMoveKey] ?? move;
}

export function elementBadgeLabel(ele: string) {
  return (
    elementalData[ele as ElementWithPhyKey]?.name ??
    ele.charAt(0).toUpperCase() + ele.slice(1)
  );
}
