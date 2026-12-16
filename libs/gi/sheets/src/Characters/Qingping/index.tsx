// Beta character (Lunaris 7.3.50 Unreleased, EN cross-checked against CHS).
// Blackstone (黑子/Quân Đen) DMG increase and the passive2 Capture bonus are
// modeled as flat/base DMG (skill_dmgInc bucket): ZH 黑子伤害增加 with
// "% ATK" encoding, and 提升至相当于青枰攻击力的444% for passive2. The
// Blackstone trigger mechanic is not fully described, so its bucket is
// flagged as not 100% certain. "DMG dealt increased" (造成的伤害提升,
// Tri Cơ + C2) uses the all_dmg_ DMG Bonus bucket by precedent, flagged.
// Grand Accord sharing only affects Enlightened characters, filtered via
// enlightenedTarget.
import type { CharacterKey } from "@genshin-optimizer/gi/consts";
import { allStats } from "@genshin-optimizer/gi/stats";
import {
  constant,
  equal,
  greaterEq,
  infoMut,
  input,
  lookup,
  min,
  naught,
  prod,
  subscript,
  sum,
  target,
  unequal,
} from "@genshin-optimizer/gi/wr";
import { cond, st, stg } from "../../SheetUtil";
import {
  betaConds,
  betaGate,
  betaSections,
  enlightenedTarget,
} from "../beta";
import { CharacterSheet } from "../CharacterSheet";
import { charTemplates } from "../charTemplates";
import {
  dataObjForCharacterSheet,
  dmgNode,
  plungingDmgNodes,
} from "../dataUtil";
import type { TalentSheet } from "../ICharacterSheet.d";

const key: CharacterKey = "Qingping";
const skillParam_gen = allStats.char.skillParam[key];
const conds = betaConds(key);
const ct = charTemplates(key);

const dm = {
  auto: skillParam_gen.auto,
  skill: {
    dmg: skillParam_gen.skill[0],
    invigorate: skillParam_gen.skill[1], // Capture (提子/Bắt Quân) DMG
    blackstoneInc: skillParam_gen.skill[2], // flat DMG increase, % ATK
    dropIntervalActive: skillParam_gen.skill[3],
    dropIntervalOffField: skillParam_gen.skill[4],
    duration: skillParam_gen.skill[5][0],
    cd: skillParam_gen.skill[6][0],
  },
  burst: {
    dmg: skillParam_gen.burst[0],
    stonesDropped: skillParam_gen.burst[1],
    cd: skillParam_gen.burst[2][0],
    enerCost: skillParam_gen.burst[3][0],
  },
} as const;

const dmBeta = {
  triPerStack: 0.04,
  triC6Factor: 1.5,
  grandShare: 0.75,
  p2CaptureInc: 4.44, // 444% ATK flat (ZH 提升至相当于)
  c2PerStack: 0.25,
} as const;

// --- Skill: Blackstone flat DMG increase on Capture ---
const [condBlackstonePath, condBlackstone] = cond(key, "blackstone");
const blackstone_skill_dmgInc = equal(
  condBlackstone,
  "on",
  prod(
    input.total.atk,
    subscript(input.total.skillIndex, dm.skill.blackstoneInc, { unit: "%" }),
  ),
  { path: "skill_dmgInc" },
);

// --- Passive1: Tri Cơ (知几), 3 buff types, 4 stacks (6 under Accord) ---
const [condTriDmgPath, condTriDmg] = cond(key, "triDmgStacks");
const [condTriCritPath, condTriCrit] = cond(key, "triCritStacks");
const [condTriEnerPath, condTriEner] = cond(key, "triEnerStacks");
const triFactor = sum(
  1,
  greaterEq(input.constellation, 6, dmBeta.triC6Factor - 1),
);
// Stack cap is 4, raised to 6 under Accord (lockedPassive). Selecting 5-6
// without Accord caps at 4 instead of dropping to 0.
const triStacks = (condNode: typeof condTriDmg) =>
  min(
    lookup(
      condNode,
      {
        1: constant(1),
        2: constant(2),
        3: constant(3),
        4: constant(4),
        5: constant(5),
        6: constant(6),
      },
      naught,
    ),
    sum(4, prod(conds.accordOn, 2)),
  );
// Fresh node per stat/path: never spread or infoMut one node into many paths.
const makeTriValue = (condNode: typeof condTriDmg, path: string) =>
  greaterEq(
    input.asc,
    1,
    prod(triStacks(condNode), triFactor, dmBeta.triPerStack),
    { path },
  );
const tri_all_dmg_ = makeTriValue(condTriDmg, "all_dmg_");
const tri_critRate_ = makeTriValue(condTriCrit, "critRate_");
const tri_enerRech_ = makeTriValue(condTriEner, "enerRech_");

// --- LockedPassive: Grand Accord shares 75% of Tri Cơ with teammates ---
const makeGrandTri = (condNode: typeof condTriDmg, path: string) =>
  unequal(
    key,
    target.charKey,
    betaGate(
      conds,
      enlightenedTarget(prod(dmBeta.grandShare, makeTriValue(condNode, path))),
      "grandAccord",
    ),
    { path, isTeamBuff: true },
  );
const team_all_dmg_ = makeGrandTri(condTriDmg, "all_dmg_");
const team_critRate_ = makeGrandTri(condTriCrit, "critRate_");
const team_enerRech_ = makeGrandTri(condTriEner, "enerRech_");
// One-line display nodes for the shared values (separate from team nodes).
const grandDmgDisp = infoMut(
  prod(dmBeta.grandShare, makeTriValue(condTriDmg, "all_dmg_")),
  { name: ct.ch("betaUi.grandDmg"), unit: "%", isTeamBuff: true },
);
const grandCritDisp = infoMut(
  prod(dmBeta.grandShare, makeTriValue(condTriCrit, "critRate_")),
  { name: ct.ch("betaUi.grandCrit"), unit: "%", isTeamBuff: true },
);
const grandEnerDisp = infoMut(
  prod(dmBeta.grandShare, makeTriValue(condTriEner, "enerRech_")),
  { name: ct.ch("betaUi.grandEner"), unit: "%", isTeamBuff: true },
);

// --- Passive2: next Capture after Burst gains flat 444% ATK ---
const [condP2Path, condP2] = cond(key, "p2Capture");
const p2_skill_dmgInc = greaterEq(
  input.asc,
  4,
  equal(condP2, "on", prod(input.total.atk, dmBeta.p2CaptureInc), {
    path: "skill_dmgInc",
  }),
);

// --- C2: DMG dealt +25%/stack on Capture (all_dmg_ bucket, flagged) ---
const [condC2Path, condC2] = cond(key, "c2Stacks");
const c2_all_dmg_ = greaterEq(
  input.constellation,
  2,
  lookup(
    condC2,
    {
      1: constant(dmBeta.c2PerStack),
      2: constant(dmBeta.c2PerStack * 2),
      3: constant(dmBeta.c2PerStack * 3),
    },
    naught,
  ),
  { path: "all_dmg_" },
);

const dmgFormulas = {
  normal: {
    0: dmgNode("atk", dm.auto[0], "normal"),
    1: dmgNode("atk", dm.auto[1], "normal"),
    2: dmgNode("atk", dm.auto[2], "normal"),
  },
  charged: {
    dmg: dmgNode("atk", dm.auto[3], "charged"),
  },
  plunging: plungingDmgNodes("atk", {
    dmg: dm.auto[5],
    low: dm.auto[6],
    high: dm.auto[7],
  }),
  skill: {
    dmg: dmgNode("atk", dm.skill.dmg, "skill"),
    // Blackstone + passive2 flat DMG apply only to the Capture hit, not to
    // the initial board-carving Skill hit: attach them to this formula only.
    invigorate: dmgNode("atk", dm.skill.invigorate, "skill", {
      premod: {
        skill_dmgInc: sum(blackstone_skill_dmgInc, p2_skill_dmgInc),
      },
    }),
  },
  burst: {
    dmg: dmgNode("atk", dm.burst.dmg, "burst"),
  },
};
const nodeC3 = greaterEq(input.constellation, 3, 3);
const nodeC5 = greaterEq(input.constellation, 5, 3);

export const data = dataObjForCharacterSheet(
  key,
  dmgFormulas,
  {
    premod: {
      skillBoost: nodeC3,
      burstBoost: nodeC5,
      all_dmg_: sum(tri_all_dmg_, c2_all_dmg_),
      critRate_: tri_critRate_,
      enerRech_: tri_enerRech_,
    },
    teamBuff: {
      premod: {
        all_dmg_: team_all_dmg_,
        critRate_: team_critRate_,
        enerRech_: team_enerRech_,
      },
    },
  },
);

const triStates = (node: typeof tri_all_dmg_, path: string) =>
  Object.fromEntries(
    [1, 2, 3, 4, 5, 6].map((i) => [
      i,
      {
        name: st("stack", { count: i }),
        fields: [{ node: infoMut(node, { path }) }],
      },
    ]),
  );

const sheet: TalentSheet = {
  auto: ct.talentTem("auto", [
    {
      fields: [
        {
          node: infoMut(dmgFormulas.normal[0], {
            name: ct.chg("auto.skillParams.0"),
          }),
        },
        {
          node: infoMut(dmgFormulas.normal[1], {
            name: ct.chg("auto.skillParams.1"),
          }),
        },
        {
          node: infoMut(dmgFormulas.normal[2], {
            name: ct.chg("auto.skillParams.2"),
          }),
        },
        {
          node: infoMut(dmgFormulas.charged.dmg, {
            name: ct.chg("auto.skillParams.3"),
          }),
        },
        {
          node: infoMut(dmgFormulas.plunging.dmg, {
            name: ct.chg("auto.skillParams.5"),
          }),
        },
        {
          node: infoMut(dmgFormulas.plunging.low, { name: stg("plunging.low") }),
        },
        {
          node: infoMut(dmgFormulas.plunging.high, {
            name: stg("plunging.high"),
          }),
        },
      ],
    },
  ]),
  skill: ct.talentTem("skill", [
    {
      fields: [
        {
          node: infoMut(dmgFormulas.skill.dmg, {
            name: ct.chg("skill.skillParams.0"),
          }),
        },
        {
          node: infoMut(dmgFormulas.skill.invigorate, {
            name: ct.chg("skill.skillParams.1"),
          }),
        },
        {
          node: infoMut(
            subscript(input.total.skillIndex, dm.skill.dropIntervalActive, {
              unit: "s",
            }),
            { name: ct.chg("skill.skillParams.3") },
          ),
        },
        {
          node: infoMut(
            subscript(input.total.skillIndex, dm.skill.dropIntervalOffField, {
              unit: "s",
            }),
            { name: ct.chg("skill.skillParams.4") },
          ),
        },
        {
          text: ct.chg("skill.skillParams.5"),
          value: dm.skill.duration,
          unit: "s",
        },
        { text: stg("cd"), value: dm.skill.cd, unit: "s" },
      ],
    },
    ct.condTem("skill", {
      value: condBlackstone,
      path: condBlackstonePath,
      name: ct.ch("betaUi.blackstoneCond"),
      states: {
        on: {
          fields: [
            { node: infoMut(blackstone_skill_dmgInc, { path: "skill_dmgInc" }) },
            { text: ct.ch("betaUi.blackstoneNote") },
          ],
        },
      },
    }),
  ]),
  burst: ct.talentTem("burst", [
    {
      fields: [
        {
          node: infoMut(dmgFormulas.burst.dmg, {
            name: ct.chg("burst.skillParams.0"),
          }),
        },
        {
          node: infoMut(
            subscript(input.total.burstIndex, dm.burst.stonesDropped),
            { name: ct.chg("burst.skillParams.1") },
          ),
        },
        { text: stg("cd"), value: dm.burst.cd, unit: "s" },
        { text: stg("energyCost"), value: dm.burst.enerCost },
      ],
    },
  ]),
  passive1: ct.talentTem("passive1", [
    ct.condTem("passive1", {
      value: condTriDmg,
      path: condTriDmgPath,
      // Grand Accord shares 75% of Tri Cơ with Enlightened teammates, so
      // the stack ticks must also show in Team Settings (same class as
      // Hu Tao Paramita): otherwise the shared buff reads 0 there until
      // stacks are set on Qingping's own page.
      teamBuff: true,
      name: ct.ch("betaUi.triDmgCond"),
      states: triStates(tri_all_dmg_, "all_dmg_"),
    }),
    ct.condTem("passive1", {
      value: condTriCrit,
      path: condTriCritPath,
      // Grand Accord shares 75% of Tri Cơ with Enlightened teammates, so
      // the stack ticks must also show in Team Settings (same class as
      // Hu Tao Paramita): otherwise the shared buff reads 0 there until
      // stacks are set on Qingping's own page.
      teamBuff: true,
      name: ct.ch("betaUi.triCritCond"),
      states: triStates(tri_critRate_, "critRate_"),
    }),
    ct.condTem("passive1", {
      value: condTriEner,
      path: condTriEnerPath,
      // Grand Accord shares 75% of Tri Cơ with Enlightened teammates, so
      // the stack ticks must also show in Team Settings (same class as
      // Hu Tao Paramita): otherwise the shared buff reads 0 there until
      // stacks are set on Qingping's own page.
      teamBuff: true,
      name: ct.ch("betaUi.triEnerCond"),
      states: triStates(tri_enerRech_, "enerRech_"),
    }),
  ]),
  passive2: ct.talentTem("passive2", [
    ct.condTem("passive2", {
      value: condP2,
      path: condP2Path,
      name: ct.ch("betaUi.p2Cond"),
      states: {
        on: {
          fields: [{ node: infoMut(p2_skill_dmgInc, { path: "skill_dmgInc" }) }],
        },
      },
    }),
  ]),
  passive3: ct.talentTem("passive3", []),
  lockedPassive: ct.talentTem(
    "lockedPassive",
    betaSections(ct, conds, {
      teamBuff: true,
      accordFields: [{ text: ct.ch("betaUi.accordTriText") }],
      grandAccordFields: [
        { node: grandDmgDisp },
        { node: grandCritDisp },
        { node: grandEnerDisp },
        { text: ct.ch("betaUi.grandTriText") },
      ],
    }),
  ),
  constellation1: ct.talentTem("constellation1", [
    { fields: [{ text: ct.ch("betaUi.c1Text") }] },
  ]),
  constellation2: ct.talentTem("constellation2", [
    ct.condTem("constellation2", {
      value: condC2,
      path: condC2Path,
      name: ct.ch("betaUi.c2Cond"),
      states: Object.fromEntries(
        [1, 2, 3].map((i) => [
          i,
          {
            name: st("stack", { count: i }),
            fields: [{ node: infoMut(c2_all_dmg_, { path: "all_dmg_" }) }],
          },
        ]),
      ),
    }),
  ]),
  constellation3: ct.talentTem("constellation3", [
    { fields: [{ node: nodeC3 }] },
  ]),
  constellation4: ct.talentTem("constellation4", [
    { fields: [{ text: ct.ch("betaUi.c4Text") }] },
  ]),
  constellation5: ct.talentTem("constellation5", [
    { fields: [{ node: nodeC5 }] },
  ]),
  constellation6: ct.talentTem("constellation6", [
    { fields: [{ text: ct.ch("betaUi.c6Text") }] },
  ]),
};

export default new CharacterSheet(sheet, data);
