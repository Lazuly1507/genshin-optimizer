// Beta character (Lunaris 7.3.50 Unreleased, EN cross-checked against CHS).
// Cleansing (涤尘/Địch Trần) is a flat/base DMG increase (dmgInc bucket),
// NOT DMG Bonus%: ZH 普攻重击下落攻击伤害提升 / 后台元素战技或元素爆发
// 伤害提升 with "% ATK" encoding, scaled by Pingmo's ATK capped at 2500
// (3000 at C1), x1.5 at C2. Glossary (涤尘): max 5 stacks, 20s, and each
// qualifying hit CONSUMES 1 stack (per opponent hit), so the DMG increase
// per hit is ONE stack's worth no matter how many are held. The 1-5
// conditional therefore only records stacks held; it must not multiply.
// Accord sharing and Grand Accord ATK only affect Enlightened characters
// (all teammates at C2 for stack sharing), filtered via enlightenedGate.
import type { CharacterKey } from "@genshin-optimizer/gi/consts";
import { allElementKeys } from "@genshin-optimizer/gi/consts";
import { allStats } from "@genshin-optimizer/gi/stats";
import {
  constant,
  equal,
  equalStr,
  greaterEq,
  greaterEqStr,
  infoMut,
  input,
  lookup,
  max,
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
  enlightenedGate,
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

const key: CharacterKey = "Pingmo";
const skillParam_gen = allStats.char.skillParam[key];
const conds = betaConds(key);
const ct = charTemplates(key);

const dm = {
  auto: skillParam_gen.auto,
  skill: {
    dmg: skillParam_gen.skill[0],
    duration: skillParam_gen.skill[1][0],
    // Normal/Charged/Plunging flat DMG increase per Cleansing stack
    normalInc: skillParam_gen.skill[2],
    // Off-field Skill/Burst flat DMG increase per Cleansing stack
    offFieldInc: skillParam_gen.skill[3],
    atkCap: skillParam_gen.skill[4][0], // 2500
    interval: skillParam_gen.skill[5][0],
    cd: skillParam_gen.skill[6][0],
  },
  burst: {
    dmg: skillParam_gen.burst[0],
    vista1: skillParam_gen.burst[1],
    vista2: skillParam_gen.burst[2],
    vista3: skillParam_gen.burst[3],
    interval: skillParam_gen.burst[4][0],
    cd: skillParam_gen.burst[5][0],
    enerCost: skillParam_gen.burst[6][0],
  },
};

const dmBeta = {
  p2EleDmgPerAtk: 0.00016, // 1.6% per 100 ATK
  p2EleDmgCap: 0.4,
  grandAtk_: 0.3,
  c1AtkCap: 3000,
  c1StackAtk_: 0.1,
  c1PanoramaAtk_: 0.2,
  c2Factor: 1.5,
  c4EnemyDefRed_: 0.3,
  c6CritDMG_: 1.0,
  c6NormalDmgInc: 3.6, // 360% ATK flat (ZH 提升值相当于)
} as const;

// --- Cleansing stacks (skill) ---
const [condCleansingPath, condCleansing] = cond(key, "cleansingStacks");
// Any held stack count (1-5) enables exactly one consumed stack per hit.
const cleansingActive = lookup(
  condCleansing,
  {
    1: constant(1),
    2: constant(1),
    3: constant(1),
    4: constant(1),
    5: constant(1),
  },
  naught,
);
const cleansingAtkCap = sum(
  dm.skill.atkCap,
  greaterEq(input.constellation, 1, dmBeta.c1AtkCap - dm.skill.atkCap),
);
const cleansingFactor = sum(
  1,
  greaterEq(input.constellation, 2, dmBeta.c2Factor - 1),
);
// Fresh node per stat/path: never spread or infoMut one node into many paths.
const makeCleansingInc = (arr: number[]) =>
  prod(
    cleansingActive,
    cleansingFactor,
    min(input.total.atk, cleansingAtkCap),
    subscript(input.total.skillIndex, arr, { unit: "%" }),
  );
// Glossary: normal/charged/plunging portion requires the Cleansing
// holder to be the active character (当前场上角色); skill/burst portion
// requires off-field (后台). Both field limits are stated in text.
const normal_dmgInc = equal(
  input.activeCharKey,
  key,
  makeCleansingInc(dm.skill.normalInc),
);
const charged_dmgInc = equal(
  input.activeCharKey,
  key,
  makeCleansingInc(dm.skill.normalInc),
);
const plunging_dmgInc = equal(
  input.activeCharKey,
  key,
  makeCleansingInc(dm.skill.normalInc),
);
// Skill/Burst portion only applies while the Cleansing holder is off-field
// (后台元素战技或元素爆发伤害提升): gate on the holder not being active.
const skill_dmgInc = unequal(
  input.activeCharKey,
  key,
  makeCleansingInc(dm.skill.offFieldInc),
);
const burst_dmgInc = unequal(
  input.activeCharKey,
  key,
  makeCleansingInc(dm.skill.offFieldInc),
);
// Accord: Enlightened teammates gain the same stacks; at C2 all teammates.
const makeTeamCleansingInc = (arr: number[], path: string) =>
  unequal(
    key,
    target.charKey,
    betaGate(
      conds,
      prod(
        makeCleansingInc(arr),
        min(sum(enlightenedGate, greaterEq(input.constellation, 2, 1)), 1),
      ),
      "accord",
    ),
    { path, isTeamBuff: true },
  );
const team_normal_dmgInc = equal(
  input.activeCharKey,
  target.charKey,
  makeTeamCleansingInc(dm.skill.normalInc, "normal_dmgInc"),
);
const team_charged_dmgInc = equal(
  input.activeCharKey,
  target.charKey,
  makeTeamCleansingInc(dm.skill.normalInc, "charged_dmgInc"),
);
const team_plunging_dmgInc = equal(
  input.activeCharKey,
  target.charKey,
  makeTeamCleansingInc(dm.skill.normalInc, "plunging_dmgInc"),
);
const team_skill_dmgInc = unequal(
  input.activeCharKey,
  target.charKey,
  makeTeamCleansingInc(dm.skill.offFieldInc, "skill_dmgInc"),
);
const team_burst_dmgInc = unequal(
  input.activeCharKey,
  target.charKey,
  makeTeamCleansingInc(dm.skill.offFieldInc, "burst_dmgInc"),
);

// --- Passive1: Liyue teammates reduce Enigma intervals (utility only) ---
const [condP1Path, condP1] = cond(key, "p1LiyueStacks");

// --- Passive2: Preserved Panorama, all-element DMG Bonus for the team ---
const [condP2Path, condP2] = cond(key, "panorama");
// Casting Burst counts as manifesting all three vistas and grants
// Panorama automatically, so the post-Burst state (C6) also turns
// Panorama on -- no separate manual toggle / Bonus Stats entry needed.
// This teamBuff applies to every teammate (incl. Yelan Hydro +40% at
// cap); a manual hydro_dmg_ 40 in Bonus Stats would double-count it.
const [condC6BurstPathEarly, condC6BurstEarly] = cond(key, "c6AfterBurst");
const panoramaOn = max(equal(condP2, "on", 1), equal(condC6BurstEarly, "on", 1));
const makeP2EleDmg = (ele: string) =>
  greaterEq(
    input.asc,
    4,
    greaterEq(
      panoramaOn,
      1,
      min(prod(input.total.atk, dmBeta.p2EleDmgPerAtk), dmBeta.p2EleDmgCap),
      { path: `${ele}_dmg_`, isTeamBuff: true },
    ),
  );
const p2EleDmg = Object.fromEntries(
  allElementKeys.map((ele) => [`${ele}_dmg_`, makeP2EleDmg(ele)]),
);
// One-line display node (separate from the 7 registered element nodes).
const p2EleDmgDisp = infoMut(makeP2EleDmg("hydro"), {
  name: ct.ch("betaUi.p2EleDmg"),
  unit: "%",
  isTeamBuff: true,
});

// --- LockedPassive: Grand Accord ATK +30% (Pingmo + Enlightened) ---
const grand_atk_ = betaGate(conds, dmBeta.grandAtk_, "grandAccord");
const team_grand_atk_ = unequal(
  key,
  target.charKey,
  betaGate(conds, enlightenedTarget(dmBeta.grandAtk_), "grandAccord"),
  { path: "atk_", isTeamBuff: true },
);

// --- C1: ATK stacks on manifestation + Panorama ATK ---
const [condC1Path, condC1] = cond(key, "c1Stacks");
const c1_atk_ = greaterEq(
  input.constellation,
  1,
  lookup(
    condC1,
    {
      1: constant(dmBeta.c1StackAtk_),
      2: constant(dmBeta.c1StackAtk_ * 2),
      3: constant(dmBeta.c1StackAtk_ * 3),
    },
    naught,
  ),
);
const c1Panorama_atk_ = greaterEq(
  input.constellation,
  1,
  greaterEq(
    input.asc,
    4,
    greaterEq(panoramaOn, 1, dmBeta.c1PanoramaAtk_, { path: "atk_" }),
  ),
);

// --- C4: enemy DEF -30% on manifestation ---
const [condC4Path, condC4] = cond(key, "c4DefRed");
const enemyDefRed_ = greaterEq(
  input.constellation,
  4,
  equal(condC4, "on", dmBeta.c4EnemyDefRed_, {
    path: "enemyDefRed_",
    isTeamBuff: true,
  }),
);

// --- C6: CRIT DMG after gaining Cleansing; post-Burst Normal flat DMG ---
const [condC6CritPath, condC6Crit] = cond(key, "c6Crit");
// C6 CRIT DMG goes to whoever gained Cleansing: Pingmo himself, plus
// teammates only when Accord sharing gave them stacks (Enlightened, or
// everyone at C2). It must not leak to the whole team unconditionally.
const c6_critDMG_ = greaterEq(
  input.constellation,
  6,
  equal(condC6Crit, "on", dmBeta.c6CritDMG_, { path: "critDMG_" }),
);
const team_c6_critDMG_ = unequal(
  key,
  target.charKey,
  greaterEq(
    input.constellation,
    6,
    betaGate(
      conds,
      prod(
        equal(condC6Crit, "on", dmBeta.c6CritDMG_),
        min(sum(enlightenedGate, greaterEq(input.constellation, 2, 1)), 1),
      ),
      "accord",
    ),
    { path: "critDMG_", isTeamBuff: true },
  ),
);
const condC6BurstPath = condC6BurstPathEarly;
const condC6Burst = condC6BurstEarly;
const c6_normal_dmgInc = greaterEq(
  input.constellation,
  6,
  equal(condC6Burst, "on", prod(input.total.atk, dmBeta.c6NormalDmgInc), {
    path: "normal_dmgInc",
  }),
);
const c6Infusion = greaterEqStr(
  input.constellation,
  6,
  equalStr(condC6Burst, "on", "hydro"),
);

const dmgFormulas = {
  normal: {
    0: dmgNode("atk", dm.auto[0], "normal"),
    1: dmgNode("atk", dm.auto[1], "normal"),
    2: dmgNode("atk", dm.auto[2], "normal"),
    3: dmgNode("atk", dm.auto[3], "normal"),
    4: dmgNode("atk", dm.auto[4], "normal"),
  },
  charged: {
    dmg: dmgNode("atk", dm.auto[5], "charged"),
  },
  plunging: plungingDmgNodes("atk", {
    dmg: dm.auto[7],
    low: dm.auto[8],
    high: dm.auto[9],
  }),
  skill: {
    dmg: dmgNode("atk", dm.skill.dmg, "skill"),
  },
  burst: {
    dmg: dmgNode("atk", dm.burst.dmg, "burst"),
    vista1: dmgNode("atk", dm.burst.vista1, "burst"),
    vista2: dmgNode("atk", dm.burst.vista2, "burst"),
    vista3: dmgNode("atk", dm.burst.vista3, "burst"),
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
      atk_: sum(grand_atk_, c1_atk_, c1Panorama_atk_),
      critDMG_: c6_critDMG_,
      normal_dmgInc: sum(normal_dmgInc, c6_normal_dmgInc),
      charged_dmgInc,
      plunging_dmgInc,
      skill_dmgInc,
      burst_dmgInc,
    },
    teamBuff: {
      premod: {
        ...p2EleDmg,
        atk_: team_grand_atk_,
        normal_dmgInc: team_normal_dmgInc,
        charged_dmgInc: team_charged_dmgInc,
        plunging_dmgInc: team_plunging_dmgInc,
        skill_dmgInc: team_skill_dmgInc,
        burst_dmgInc: team_burst_dmgInc,
        enemyDefRed_,
        critDMG_: team_c6_critDMG_,
      },
    },
    infusion: {
      nonOverridableSelf: c6Infusion,
    },
  },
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
          // skillParamsEncoding: 3-Hit DMG x3
          node: infoMut(dmgFormulas.normal[2], {
            name: ct.chg("auto.skillParams.2"),
            multi: 3,
          }),
        },
        {
          node: infoMut(dmgFormulas.normal[3], {
            name: ct.chg("auto.skillParams.3"),
          }),
        },
        {
          node: infoMut(dmgFormulas.normal[4], {
            name: ct.chg("auto.skillParams.4"),
          }),
        },
        {
          node: infoMut(dmgFormulas.charged.dmg, {
            name: ct.chg("auto.skillParams.5"),
          }),
        },
        {
          text: ct.chg("auto.skillParams.6"),
          value: dm.auto[6][0], // Charged Attack Stamina Cost: 25
        },
        {
          node: infoMut(dmgFormulas.plunging.dmg, {
            name: ct.chg("auto.skillParams.7"),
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
          text: ct.chg("skill.skillParams.1"),
          value: dm.skill.duration,
          unit: "s",
        },
        {
          text: ct.chg("skill.skillParams.4"),
          // Cleansing ATK cap rises 2500 -> 3000 at C1.
          value: (data) =>
            data.get(input.constellation).value >= 1
              ? dmBeta.c1AtkCap
              : dm.skill.atkCap,
        },
        { text: stg("cd"), value: dm.skill.cd, unit: "s" },
      ],
    },
    ct.condTem("skill", {
      value: condCleansing,
      path: condCleansingPath,
      teamBuff: true,
      name: ct.ch("betaUi.cleansingCond"),
      states: Object.fromEntries(
        [1, 2, 3, 4, 5].map((i) => [
          i,
          {
            name: st("stack", { count: i }),
            fields: [
              { node: infoMut(normal_dmgInc, { path: "normal_dmgInc" }) },
              { node: charged_dmgInc },
              { node: plunging_dmgInc },
              { node: skill_dmgInc },
              { node: burst_dmgInc },
              { text: ct.ch("betaUi.cleansingNote") },
            ],
          },
        ]),
      ),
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
          node: infoMut(dmgFormulas.burst.vista1, {
            name: ct.chg("burst.skillParams.1"),
          }),
        },
        {
          node: infoMut(dmgFormulas.burst.vista2, {
            name: ct.chg("burst.skillParams.2"),
          }),
        },
        {
          node: infoMut(dmgFormulas.burst.vista3, {
            name: ct.chg("burst.skillParams.3"),
          }),
        },
        { text: stg("cd"), value: dm.burst.cd, unit: "s" },
        { text: stg("energyCost"), value: dm.burst.enerCost },
      ],
    },
  ]),
  passive1: ct.talentTem("passive1", [
    ct.condTem("passive1", {
      value: condP1,
      path: condP1Path,
      name: ct.ch("betaUi.p1Cond"),
      states: Object.fromEntries(
        [1, 2].map((i) => [
          i,
          {
            name: st("stack", { count: i }),
            fields: [
              {
                text: ct.ch("betaUi.p1Interval"),
                value: 0.4 * i,
                unit: "s",
              },
            ],
          },
        ]),
      ),
    }),
  ]),
  passive2: ct.talentTem("passive2", [
    ct.condTem("passive2", {
      value: condP2,
      path: condP2Path,
      teamBuff: true,
      name: ct.ch("betaUi.p2Cond"),
      states: {
        on: {
          fields: [
            { node: p2EleDmgDisp },
            { text: stg("duration"), value: 10, unit: "s" },
            { text: ct.ch("betaUi.p2Note") },
          ],
        },
      },
    }),
  ]),
  passive3: ct.talentTem("passive3", []),
  lockedPassive: ct.talentTem(
    "lockedPassive",
    betaSections(ct, conds, {
      teamBuff: true,
      accordFields: [{ text: ct.ch("betaUi.accordShareText") }],
      grandAccordFields: [
        { node: infoMut(grand_atk_, { path: "atk_" }) },
        { text: ct.ch("betaUi.grandAtkText") },
      ],
    }),
  ),
  constellation1: ct.talentTem("constellation1", [
    ct.condTem("constellation1", {
      value: condC1,
      path: condC1Path,
      name: ct.ch("betaUi.c1Cond"),
      states: Object.fromEntries(
        [1, 2, 3].map((i) => [
          i,
          {
            name: st("stack", { count: i }),
            fields: [{ node: infoMut(c1_atk_, { path: "atk_" }) }],
          },
        ]),
      ),
    }),
    {
      fields: [
        { node: infoMut(c1Panorama_atk_, { path: "atk_" }) },
        { text: ct.ch("betaUi.c1PanoramaText") },
      ],
    },
  ]),
  constellation2: ct.talentTem("constellation2", [
    { fields: [{ text: ct.ch("betaUi.c2Text") }] },
  ]),
  constellation3: ct.talentTem("constellation3", [
    { fields: [{ node: nodeC3 }] },
  ]),
  constellation4: ct.talentTem("constellation4", [
    ct.condTem("constellation4", {
      value: condC4,
      path: condC4Path,
      teamBuff: true,
      name: ct.ch("betaUi.c4Cond"),
      states: {
        on: {
          fields: [
            { node: enemyDefRed_ },
            { text: stg("duration"), value: 6, unit: "s" },
          ],
        },
      },
    }),
  ]),
  constellation5: ct.talentTem("constellation5", [
    { fields: [{ node: nodeC5 }] },
  ]),
  constellation6: ct.talentTem("constellation6", [
    ct.condTem("constellation6", {
      value: condC6Crit,
      path: condC6CritPath,
      teamBuff: true,
      name: ct.ch("betaUi.c6CritCond"),
      states: {
        on: {
          fields: [
            { node: infoMut(c6_critDMG_, { path: "critDMG_" }) },
            { text: stg("duration"), value: 3, unit: "s" },
          ],
        },
      },
    }),
    ct.condTem("constellation6", {
      value: condC6Burst,
      path: condC6BurstPath,
      // Post-Burst state also turns Panorama (team Elemental DMG Bonus)
      // on via panoramaOn, so this tick must show in Team Settings too.
      teamBuff: true,
      name: ct.ch("betaUi.c6BurstCond"),
      states: {
        on: {
          fields: [
            { node: infoMut(c6_normal_dmgInc, { path: "normal_dmgInc" }) },
            { text: st("infusion.hydro"), variant: "hydro" },
            { text: stg("duration"), value: 8, unit: "s" },
          ],
        },
      },
    }),
  ]),
};

export default new CharacterSheet(sheet, data);
