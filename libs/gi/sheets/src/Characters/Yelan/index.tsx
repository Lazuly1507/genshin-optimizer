import { range } from "@genshin-optimizer/common/util";
import type { CharacterKey, ElementKey } from "@genshin-optimizer/gi/consts";
import { allStats } from "@genshin-optimizer/gi/stats";
import {
  constant,
  equal,
  greaterEq,
  infoMut,
  input,
  lookup,
  naught,
  percent,
  prod,
  subscript,
  sum,
  tally,
  target,
  unequal,
} from "@genshin-optimizer/gi/wr";
import { cond, st, stg } from "../../SheetUtil";
import { betaConds, betaGate, betaSections } from "../beta";
import { CharacterSheet } from "../CharacterSheet";
import { charTemplates } from "../charTemplates";
import {
  customDmgNode,
  dataObjForCharacterSheet,
  dmgNode,
  plungingDmgNodes,
} from "../dataUtil";
import type { TalentSheet } from "../ICharacterSheet.d";

const key: CharacterKey = "Yelan";
const elementKey: ElementKey = "hydro";
const skillParam_gen = allStats.char.skillParam[key];
const conds = betaConds(key);
const ct = charTemplates(key, undefined, {
  condition: conds.betaOn,
  keys: [
    "passive2",
    "constellation1",
    "constellation2",
    "constellation4",
    "constellation6",
  ],
});

let a = 0,
  s = 0,
  b = 0;
const dm = {
  normal: {
    hitArr: [
      skillParam_gen.auto[a++], // 1
      skillParam_gen.auto[a++], // 2
      skillParam_gen.auto[a++], // 3
      skillParam_gen.auto[a++], // 4x3
    ],
  },
  charged: {
    aimed: skillParam_gen.auto[a++],
    aimedCharged: skillParam_gen.auto[a++],
    barb: skillParam_gen.auto[a++],
  },
  plunging: {
    dmg: skillParam_gen.auto[a++],
    low: skillParam_gen.auto[a++],
    high: skillParam_gen.auto[a++],
  },
  skill: {
    dmg: skillParam_gen.skill[s++],
    resetChance: skillParam_gen.skill[s++][0],
    maxDuration: skillParam_gen.skill[s++][0],
    cd: skillParam_gen.skill[s++][0],
  },
  burst: {
    pressDmg: skillParam_gen.burst[b++],
    throwDmg: skillParam_gen.burst[b++],
    duration: skillParam_gen.burst[b++][0],
    cd: skillParam_gen.burst[b++][0],
    enerCost: skillParam_gen.burst[b++][0],
  },
  passive1: {
    hp_Arr: [0, ...skillParam_gen.passive1.map(([a]) => a)],
  },
  passive2: {
    baseDmg_: skillParam_gen.passive2[0][0],
    stackDmg_: skillParam_gen.passive2[1][0],
    maxDmg_: skillParam_gen.passive2[2][0],
    maxStacks: 14,
  },
  constellation1: {
    addlCharge: skillParam_gen.constellation1[0],
  },
  constellation2: {
    arrowDmg_: skillParam_gen.constellation2[0],
    cd: skillParam_gen.constellation2[1],
  },
  constellation4: {
    bonusHp_: skillParam_gen.constellation4[0],
    duration: skillParam_gen.constellation4[1],
    maxHp_: skillParam_gen.constellation4[2],
    maxStacks: 4,
  },
  constellation6: {
    charges: skillParam_gen.constellation6[0],
    duration: skillParam_gen.constellation6[1],
    dmg_: skillParam_gen.constellation6[2],
  },
};

// Beta 7.3.50: Accord passive2 off-field at 60% effectiveness; Accord
// Exquisite Breakthrough Barb 8% Max HP as Burst DMG; Grand Accord barb
// DMG +60% (ZH 造成的伤害提升60% = DMG Bonus, applied only to barb hits);
// C1 team EM +80 after Skill hit; C2 Accord passive2 bonus/cap +4% per
// barb hit (max +40%); C4 HP 15%/enemy max 60%; C6 Accord barb critDMG +100%.
const dmBeta = {
  a4OffFieldRatio: 0.6,
  exquisiteBarbDmg: 0.08,
  grandBarbDmg_: 0.6,
  c1EleMas: 80,
  c2A4PerHit: 0.04,
  c4BonusHp_: 0.15,
  c6BarbCritDMG_: 1.0,
} as const;
const a1_hp_ = greaterEq(
  input.asc,
  1,
  subscript(tally.ele, dm.passive1.hp_Arr),
);

const [condA4StacksPath, condA4Stacks] = cond(key, "a4Stacks");
const a4Stacks = range(0, dm.passive2.maxStacks);
const a4Dmg_Disp = greaterEq(
  input.asc,
  4,
  lookup(
    condA4Stacks,
    Object.fromEntries(
      a4Stacks.map((stacks) => [
        stacks,
        sum(
          percent(dm.passive2.baseDmg_),
          prod(stacks, percent(dm.passive2.stackDmg_)),
        ),
      ]),
    ),
    naught,
  ),
);
const [condC2BetaHitsPath, condC2BetaHits] = cond(key, "c2BetaHits");
const c2BetaA4Bonus = greaterEq(
  input.asc,
  4,
  greaterEq(
    input.constellation,
    2,
    betaGate(
      conds,
      lookup(
        condC2BetaHits,
        Object.fromEntries(
          range(1, 10).map((i) => [i, prod(i, dmBeta.c2A4PerHit)]),
        ),
        naught,
      ),
      "accord",
    ),
  ),
);
const a4DmgTotal = sum(a4Dmg_Disp, c2BetaA4Bonus);
const a4Dmg = sum(
  equal(target.charKey, input.activeCharKey, a4DmgTotal),
  betaGate(
    conds,
    unequal(
      target.charKey,
      input.activeCharKey,
      prod(a4DmgTotal, dmBeta.a4OffFieldRatio),
    ),
    "accord",
  ),
);

const [condC4StacksPath, condC4Stacks] = cond(key, "c4Stacks");
const c4Stacks = range(1, dm.constellation4.maxStacks);
const c4Hp_ = greaterEq(
  input.constellation,
  4,
  lookup(
    condC4Stacks,
    Object.fromEntries(
      c4Stacks.map((stacks) => [
        stacks,
        prod(
          stacks,
          sum(
            percent(dm.constellation4.bonusHp_),
            betaGate(conds, dmBeta.c4BonusHp_ - dm.constellation4.bonusHp_),
          ),
        ),
      ]),
    ),
    naught,
  ),
);

const makeGrandBarb_dmg_ = () =>
  betaGate(conds, dmBeta.grandBarbDmg_, "grandAccord");
const grandBarb_charged_dmg_ = makeGrandBarb_dmg_();
const grandBarb_burst_dmg_ = makeGrandBarb_dmg_();
// C2 arrow only counts as Exquisite Barb under Accord, so its Grand Accord
// bonus additionally requires Accord.
const grandBarbAccord_burst_dmg_ = prod(makeGrandBarb_dmg_(), conds.accordOn);
// Display-only node for the Grand Accord barb +60% DMG Bonus numeric
// field (the calculation nodes are per-hit-type above).
const grandBarbDisp = betaGate(conds, dmBeta.grandBarbDmg_, "grandAccord");
const makeC6Barb_critDMG_ = () =>
  greaterEq(
    input.constellation,
    6,
    betaGate(conds, dmBeta.c6BarbCritDMG_, "accord"),
  );
const c6Barb_charged_critDMG_ = makeC6Barb_critDMG_();
const c6Barb_burst_critDMG_ = makeC6Barb_critDMG_();
const hitEle = { hit: { ele: constant(elementKey) } };
const dmgFormulas = {
  normal: Object.fromEntries(
    dm.normal.hitArr.map((arr, i) => [i, dmgNode("atk", arr, "normal")]),
  ),
  charged: {
    aimed: dmgNode("atk", dm.charged.aimed, "charged"),
    aimedCharged: dmgNode("atk", dm.charged.aimedCharged, "charged", hitEle),
    barb: dmgNode("hp", dm.charged.barb, "charged", {
      ...hitEle,
      premod: {
        charged_dmg_: grandBarb_charged_dmg_,
        charged_critDMG_: c6Barb_charged_critDMG_,
      },
    }),
  },
  plunging: plungingDmgNodes("atk", dm.plunging),
  skill: {
    dmg: dmgNode("hp", dm.skill.dmg, "skill"),
  },
  burst: {
    pressDmg: dmgNode("hp", dm.burst.pressDmg, "burst"),
    throwDmg: dmgNode("hp", dm.burst.throwDmg, "burst"),
  },
  lockedPassive: {
    exquisiteBarb: betaGate(
      conds,
      customDmgNode(
        prod(percent(dmBeta.exquisiteBarbDmg), input.total.hp),
        "burst",
        {
          ...hitEle,
          premod: {
            burst_dmg_: grandBarb_burst_dmg_,
            burst_critDMG_: c6Barb_burst_critDMG_,
          },
        },
      ),
      "accord",
    ),
  },
  constellation2: {
    arrowDmg: greaterEq(
      input.constellation,
      2,
      customDmgNode(
        prod(percent(dm.constellation2.arrowDmg_), input.total.hp),
        "burst",
        {
          ...hitEle,
          premod: {
            burst_dmg_: grandBarbAccord_burst_dmg_,
            burst_critDMG_: c6Barb_burst_critDMG_,
          },
        },
      ),
    ),
  },
  constellation6: {
    barbDmg: greaterEq(
      input.constellation,
      6,
      customDmgNode(
        prod(
          subscript(input.total.autoIndex, dm.charged.barb, { unit: "%" }),
          percent(dm.constellation6.dmg_),
          input.total.hp,
        ),
        "charged",
        {
          ...hitEle,
          premod: {
            charged_dmg_: grandBarb_charged_dmg_,
            charged_critDMG_: c6Barb_charged_critDMG_,
          },
        },
      ),
    ),
  },
};

const burstC3 = greaterEq(input.constellation, 3, 3);
const skillC5 = greaterEq(input.constellation, 5, 3);
const [condC1BetaPath, condC1Beta] = cond(key, "c1Beta");
const c1Beta_eleMas = greaterEq(
  input.constellation,
  1,
  betaGate(conds, equal(condC1Beta, "on", dmBeta.c1EleMas)),
);

export const data = dataObjForCharacterSheet(key, dmgFormulas, {
  premod: {
    skillBoost: skillC5,
    burstBoost: burstC3,
    hp_: a1_hp_,
  },
  teamBuff: {
    premod: {
      all_dmg_: a4Dmg,
      hp_: c4Hp_,
      eleMas: c1Beta_eleMas,
    },
  },
});

const sheet: TalentSheet = {
  auto: ct.talentTem("auto", [
    {
      canShow: unequal(conds.betaOn, 1, 1),
      text: ct.chg("auto.fields.normal"),
    },
    {
      canShow: conds.betaOn,
      text: ct.chg("auto.betaFields.normal"),
    },
    {
      fields: dm.normal.hitArr.map((_, i) => ({
        node: infoMut(dmgFormulas.normal[i], {
          name: ct.chg(`auto.skillParams.${i}`),
          multi: i === 3 ? 2 : undefined,
        }),
      })),
    },
    ct.headerTem("constellation6", {
      fields: [
        {
          node: infoMut(dmgFormulas.constellation6.barbDmg, {
            name: ct.ch("c6.dmg"),
          }),
        },
        {
          text: st("charges"),
          value: dm.constellation6.charges,
        },
        {
          text: stg("duration"),
          value: dm.constellation6.duration,
          unit: "s",
        },
      ],
    }),
    {
      canShow: unequal(conds.betaOn, 1, 1),
      text: ct.chg("auto.fields.charged"),
    },
    {
      canShow: conds.betaOn,
      text: ct.chg("auto.betaFields.charged"),
    },
    {
      fields: [
        {
          node: infoMut(dmgFormulas.charged.aimed, {
            name: ct.chg("auto.skillParams.4"),
          }),
        },
        {
          node: infoMut(dmgFormulas.charged.aimedCharged, {
            name: ct.chg("auto.skillParams.5"),
          }),
        },
      ],
    },
    {
      canShow: unequal(conds.betaOn, 1, 1),
      text: ct.chg("auto.fields.breakthrough"),
    },
    {
      canShow: conds.betaOn,
      text: ct.chg("auto.betaFields.breakthrough"),
    },
    {
      fields: [
        {
          node: infoMut(dmgFormulas.charged.barb, {
            name: ct.chg("auto.skillParams.6"),
          }),
        },
      ],
    },
    {
      canShow: unequal(conds.betaOn, 1, 1),
      text: ct.chg("auto.fields.plunging"),
    },
    {
      canShow: conds.betaOn,
      text: ct.chg("auto.betaFields.plunging"),
    },
    {
      fields: [
        {
          node: infoMut(dmgFormulas.plunging.dmg, {
            name: stg("plunging.dmg"),
          }),
        },
        {
          node: infoMut(dmgFormulas.plunging.low, {
            name: stg("plunging.low"),
          }),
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
          value: dm.skill.maxDuration,
          unit: "s",
        },
        {
          text: stg("cd"),
          value: dm.skill.cd,
          unit: "s",
        },
        {
          canShow: (data) => data.get(input.constellation).value >= 1,
          text: st("charges"),
          value: 2,
        },
      ],
    },
    ct.condTem("constellation4", {
      path: condC4StacksPath,
      value: condC4Stacks,
      teamBuff: true,
      name: ct.ch("c4.condName"),
      states: Object.fromEntries(
        c4Stacks.map((stacks) => [
          stacks,
          {
            name: st("stack", { count: stacks }),
            fields: [
              {
                node: c4Hp_,
              },
              {
                text: stg("duration"),
                value: dm.constellation4.duration,
                unit: "s",
              },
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
          node: infoMut(dmgFormulas.burst.pressDmg, {
            name: ct.chg("burst.skillParams.0"),
          }),
        },
        {
          node: infoMut(dmgFormulas.burst.throwDmg, {
            name: ct.chg("burst.skillParams.1"),
          }),
        },
        {
          text: stg("duration"),
          value: dm.burst.duration,
          unit: "s",
        },
        {
          text: stg("cd"),
          value: dm.burst.cd,
          unit: "s",
        },
        {
          text: stg("energyCost"),
          value: dm.burst.enerCost,
        },
      ],
    },
    ct.condTem("passive2", {
      path: condA4StacksPath,
      value: condA4Stacks,
      teamBuff: true,
      name: ct.ch("betaUi.a4TimeCond"),
      states: Object.fromEntries(
        a4Stacks.map((stack) => [
          stack,
          {
            name: st("seconds", { count: stack }),
            fields: [
              {
                // Actual applied value for the viewed target: full for
                // the active character, 60% off-field under Accord
                // (e.g. 32.5% vs 19.5% at max stacks), incl. C2 bonus.
                node: infoMut(a4Dmg, { path: "all_dmg_" }),
              },
            ],
          },
        ]),
      ),
    }),
    ct.headerTem("constellation2", {
      fields: [
        {
          node: infoMut(dmgFormulas.constellation2.arrowDmg, {
            name: ct.ch("c2.dmg"),
          }),
        },
        {
          text: stg("cd"),
          value: dm.constellation2.cd,
          unit: "s",
          fixed: 1,
        },
      ],
    }),
  ]),

  passive1: ct.talentTem("passive1", [
    ct.fieldsTem("passive1", {
      fields: [
        {
          node: a1_hp_,
        },
      ],
    }),
  ]),
  passive2: ct.talentTem("passive2"),
  passive3: ct.talentTem("passive3"),
  lockedPassive: ct.talentTem(
    "lockedPassive",
    betaSections(ct, conds, {
      teamBuff: true,
      accordFields: [
        {
          node: infoMut(dmgFormulas.lockedPassive.exquisiteBarb, {
            name: ct.ch("betaUi.barbHit"),
          }),
        },
        {
          text: ct.ch("betaUi.p2OffFieldText"),
        },
      ],
      grandAccordFields: [
        {
          node: infoMut(grandBarbDisp, {
            name: ct.ch("betaUi.grandBarbText"),
            unit: "%",
          }),
        },
      ],
    }),
  ),
  constellation1: ct.talentTem("constellation1", [
    ct.fieldsTem("constellation1", {
      fields: [
        {
          text: st("addlCharges"),
          value: 1,
        },
      ],
    }),
    ct.condTem("constellation1", {
      path: condC1BetaPath,
      value: condC1Beta,
      teamBuff: true,
      canShow: conds.betaOn,
      name: ct.ch("betaUi.c1Cond"),
      states: { on: { fields: [{ node: c1Beta_eleMas }] } },
    }),
  ]),
  constellation2: ct.talentTem("constellation2", [
    ct.condTem("constellation2", {
      path: condC2BetaHitsPath,
      value: condC2BetaHits,
      teamBuff: true,
      canShow: conds.accordOn,
      name: ct.ch("betaUi.c2Cond"),
      states: Object.fromEntries(
        range(1, 10).map((i) => [
          i,
          {
            name: ct.ch("betaUi.hitCount", { count: i }),
            fields: [{ node: infoMut(c2BetaA4Bonus, { path: "all_dmg_" }) }],
          },
        ]),
      ),
    }),
  ]),
  constellation3: ct.talentTem("constellation3", [
    { fields: [{ node: burstC3 }] },
  ]),
  constellation4: ct.talentTem("constellation4"),
  constellation5: ct.talentTem("constellation5", [
    { fields: [{ node: skillC5 }] },
  ]),
  constellation6: ct.talentTem("constellation6"),
};
export default new CharacterSheet(sheet, data);
