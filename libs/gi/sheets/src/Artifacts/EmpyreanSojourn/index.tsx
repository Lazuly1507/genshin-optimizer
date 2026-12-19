import { objKeyValMap } from "@genshin-optimizer/common/util";
import {
  type ArtifactSetKey,
  allElementKeys,
} from "@genshin-optimizer/gi/consts";
import type { Data } from "@genshin-optimizer/gi/wr";
import {
  equalStr,
  greaterEq,
  greaterEqStr,
  infoMut,
  input,
  lookup,
  percent,
  unequal,
} from "@genshin-optimizer/gi/wr";
import { enlightenedCharKeys, enlightenedTarget } from "../../Characters/beta";
import { cond, nonStackBuff, stg, trans } from "../../SheetUtil";
import { ArtifactSheet, setHeaderTemplate } from "../ArtifactSheet";
import { dataObjForArtifactSheet } from "../dataUtil";
import type { SetEffectSheet } from "../IArtifactSheet";

const key: ArtifactSetKey = "EmpyreanSojourn";
const setHeader = setHeaderTemplate(key);
const [, trm] = trans("artifact", key);

const set2_enerRech_ = greaterEq(input.artSet[key], 2, 0.2);
// Official 7.3.0 4pc: unconditional Skill/Burst DMG +25% for the equipping
// character. The Xiao Lanterns line in 7.3.0 is a teaser; beta 7.3.50
// (Unreleased, upcoming 7.4) replaces it with the team effect below.
const set4_skill_dmg_ = greaterEq(input.artSet[key], 4, 0.25);
const set4_burst_dmg_ = greaterEq(input.artSet[key], 4, 0.25);

// Beta 7.3.50 4pc (Lunaris EN+CHS, cross-checked 2026-12-16):
// "Nearby Enlightened party members gain a 30% All Elemental DMG Bonus
// for 10s when the equipping character's Elemental Skill or Elemental
// Burst hits an opponent. This effect can trigger even when the equipping
// character is off-field. DMG bonuses from Artifact Sets with the same
// name do not stack."
// CHS: "装备者的元素战技或元素爆发命中敌人时，队伍中附近的启玄角色
// 所有元素伤害加成提高30%，持续10秒；装备者处于队伍后台时，依然能
// 触发该效果。同名圣遗物套装产生的伤害加成效果无法叠加。"
// Modeling per clause:
// - Recipients: Enlightened (启玄) party members only, via
//   enlightenedTarget; no "other/其他" in the text, so an Enlightened
//   equipping character is included. Non-Enlightened get 0.
// - Bucket: All Elemental DMG Bonus (所有元素伤害加成) = +30% in each
//   element's dmg_ bucket; Physical is not elemental and is excluded.
// - Trigger/duration: Skill/Burst hit, 10s, works off-field. Like every
//   triggered buff in this repo (Noblesse Oblige, Accord, ...) this is a
//   manual tick, default OFF, and gated on the equipper's betaOn below, so
//   official 7.3.0 builds get 0 even with the tick on; the tick is always
//   visible and labelled Beta 7.3.50
//   (Unreleased ON), and the user turns it on when the trigger is up.
// - No stacking with same-name sets: nonStackBuff tally 'empyrean4',
//   same mechanism as Noblesse Oblige 'no4'.
const [condSet4BetaPath, condSet4Beta] = cond(key, "set4Beta");
// Pure beta7350 delta (raw names no Accord): legacy beta is a per-character
// conditional, so read the EQUIPPING character's betaOn (beta.ts convention:
// 1 unless their `beta` cond is 'official'). Equippers without a beta toggle
// default to 1, matching beta-on-by-default. Gating the tally write zeroes
// both the calc nodes and the display pair.
const equipperBetaOn = lookup(
  input.charKey,
  Object.fromEntries(
    enlightenedCharKeys.map((k) => [k, unequal(cond(k, "beta")[1], "official", 1)]),
  ),
  1,
);
const set4BetaTallyWrite = greaterEqStr(
  equipperBetaOn,
  1,
  greaterEqStr(
    input.artSet[key],
    4,
    equalStr(condSet4Beta, "on", input.charKey),
  ),
);
const set4BetaBuffObj = objKeyValMap(allElementKeys, (ele) => {
  const [active, inactive] = nonStackBuff(
    "empyrean4",
    `${ele}_dmg_`,
    percent(0.3),
  );
  return [
    `${ele}_dmg_`,
    [enlightenedTarget(active), enlightenedTarget(inactive)] as const,
  ] as const;
});

// One-line display summary (all elements +30%) instead of 14 per-element
// active/inactive rows. Display-only fresh pair with the same non-stack
// tally + Enlightened filter; registered calculation nodes are untouched.
const set4BetaDisp = nonStackBuff("empyrean4", "all_dmg_", percent(0.3)).map(
  (node) =>
    infoMut(enlightenedTarget(node), {
      name: trm("condName"),
      unit: "%",
      isTeamBuff: true,
    }),
);

export const data: Data = dataObjForArtifactSheet(key, {
  premod: {
    enerRech_: set2_enerRech_,
    skill_dmg_: set4_skill_dmg_,
    burst_dmg_: set4_burst_dmg_,
  },
  teamBuff: {
    premod: objKeyValMap(allElementKeys, (ele) => [
      `${ele}_dmg_`,
      set4BetaBuffObj[`${ele}_dmg_`][0],
    ]),
    nonStacking: {
      empyrean4: set4BetaTallyWrite,
    },
  },
});

const sheet: SetEffectSheet = {
  2: {
    document: [{ header: setHeader(2), fields: [{ node: set2_enerRech_ }] }],
  },
  4: {
    document: [
      {
        header: setHeader(4),
        fields: [{ node: set4_skill_dmg_ }, { node: set4_burst_dmg_ }],
      },
      {
        header: setHeader(4),
        teamBuff: true,
        path: condSet4BetaPath,
        value: condSet4Beta,
        name: trm("condName"),
        states: {
          on: {
            fields: [
              ...set4BetaDisp.map((node) => ({ node })),
              {
                text: stg("duration"),
                value: 10,
                unit: "s",
              },
            ],
          },
        },
      },
    ],
  },
};
export default new ArtifactSheet(sheet, data);
