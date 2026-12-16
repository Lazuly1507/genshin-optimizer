import { objKeyMap, objKeyValMap, range } from '@genshin-optimizer/common/util'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { allElementWithPhyKeys } from '@genshin-optimizer/gi/consts'
import { allStats } from '@genshin-optimizer/gi/stats'
import {
  constant,
  equal,
  greaterEq,
  infoMut,
  input,
  lookup,
  min,
  naught,
  percent,
  prod,
  sum,
  target,
} from '@genshin-optimizer/gi/wr'
import { cond, st, stg } from '../../SheetUtil'
import { betaConds, betaGate, betaSections, independentMulti } from '../beta'
import { CharacterSheet } from '../CharacterSheet'
import { charTemplates } from '../charTemplates'
import {
  customDmgNode,
  customHealNode,
  dataObjForCharacterSheet,
  dmgNode,
  plungingDmgNodes,
  shieldElement,
  shieldNodeTalent,
} from '../dataUtil'
import type { TalentSheet } from '../ICharacterSheet.d'

const key: CharacterKey = 'Zhongli'
const skillParam_gen = allStats.char.skillParam[key]
const conds = betaConds(key)
const ct = charTemplates(key, undefined, {
  condition: conds.betaOn,
  keys: [
    'constellation1',
    'constellation2',
    'constellation4',
    'constellation6',
  ],
})

let a = 0,
  s = 0,
  b = 0,
  p1 = 0,
  p2 = 0
const dm = {
  normal: {
    hitArr: [
      skillParam_gen.auto[a++],
      skillParam_gen.auto[a++],
      skillParam_gen.auto[a++],
      skillParam_gen.auto[a++],
      skillParam_gen.auto[a++],
      skillParam_gen.auto[a++],
    ],
  },
  charged: {
    dmg: skillParam_gen.auto[a++],
    stamina: skillParam_gen.auto[a++][0],
  },
  plunging: {
    dmg: skillParam_gen.auto[a++],
    low: skillParam_gen.auto[a++],
    high: skillParam_gen.auto[a++],
  },
  skill: {
    stele: skillParam_gen.skill[s++],
    resonance: skillParam_gen.skill[s++],
    pressCD: skillParam_gen.skill[s++][0],
    holdDMG: skillParam_gen.skill[s++],
    shield: skillParam_gen.skill[s++],
    shield_: skillParam_gen.skill[s++],
    shileDuration: skillParam_gen.skill[s++][0],
    holdCD: skillParam_gen.skill[s++][0],
    enemyRes_: -0.2,
  },
  burst: {
    dmg: skillParam_gen.burst[b++],
    duration: skillParam_gen.burst[b++],
    cd: skillParam_gen.burst[b++][0],
    enerCost: skillParam_gen.burst[b++][0],
  },
  passive1: {
    shield_: skillParam_gen.passive1[p1++][0],
  },
  passive2: {
    auto_: skillParam_gen.passive2[p2++][0],
    skill_: skillParam_gen.passive2[p2++][0],
    burst_: skillParam_gen.passive2[p2++][0],
  },
  constellation4: {
    durationInc: skillParam_gen.constellation4[1],
  },
  constellation6: {
    hp_: skillParam_gen.constellation6[1],
  },
} as const
// Beta 7.3.50 (Lunaris EN/CHS): Empyrean Resonance 25.9% Max HP Geo hit +
// RES shred 0.25%/1000 HP (max 10%); Grand Accord shield strength +25%;
// C1 Accord resonance 130% of original (independent x1.3); C2 Accord
// shielded DMG +50% and C4 burst DMG +200% use ZH 造成的伤害提升/提高
// template = DMG Bonus bucket (dmg_), not independent multiplier.
const dmBeta = {
  empyreanDmg: 0.259,
  resPer1000Hp: 0.0025,
  resCap: 0.1,
  grandShield_: 0.25,
  c1ResonanceMulti: 1.3,
  c2Dmg_: 0.5,
  c4BurstDmg_: 2.0,
  c4Hp_: 0.5,
  c6SpearDmg: 0.59,
} as const
const [condSkillPath, condSkill] = cond(key, 'skill')
// Fresh node per element; display uses one localized row (see below).
// The data nodes sit inside sum(...) with the beta RES shred, so they never
// receive display info from inferInfoMut -- listing them directly showed
// 8 blank-label rows.
const makeSkillRes_ = () => equal('on', condSkill, percent(dm.skill.enemyRes_))
const nodesSkill = objKeyValMap(allElementWithPhyKeys, (k) => [
  `${k}_enemyRes_`,
  makeSkillRes_(),
])
const skillResDisp = infoMut(makeSkillRes_(), {
  name: ct.ch('betaUi.skillResShred'),
  // Distinguish source from the Empyrean Resonance shred below.
  textSuffix: ct.ch('skill.nearShield'),
  unit: '%',
  isTeamBuff: true,
})

const [condP1Path, condP1] = cond(key, 'p1')
const nodeP1 = greaterEq(
  input.asc,
  1,
  lookup(
    condP1,
    objKeyMap(range(1, 5), (i) => percent(dm.passive1.shield_ * i)),
    naught
  )
)

const p4AutoDmgInc = greaterEq(
  input.asc,
  4,
  prod(percent(dm.passive2.auto_), input.premod.hp)
)
const p4normalDmgInc = { ...p4AutoDmgInc }
const p4ChargedDmgInc = { ...p4AutoDmgInc }
const p4PlungingDmgInc = { ...p4AutoDmgInc }
const p4SKillDmgInc = greaterEq(
  input.asc,
  4,
  prod(percent(dm.passive2.skill_), input.premod.hp)
)
const p4BurstDmgInc = greaterEq(
  input.asc,
  4,
  prod(percent(dm.passive2.burst_), input.premod.hp)
)

const nodeC6 = greaterEq(
  input.constellation,
  6,
  customHealNode(prod(percent(dm.constellation6.hp_), input.total.hp))
)

const [condEmpyreanResPath, condEmpyreanRes] = cond(key, 'empyreanRes')
const makeEmpyreanRes_ = () =>
  betaGate(
    conds,
    equal(
      condEmpyreanRes,
      'on',
      prod(
        -1,
        min(prod(input.total.hp, dmBeta.resPer1000Hp / 1000), dmBeta.resCap)
      )
    ),
    'accord'
  )
const nodesEmpyreanRes = objKeyValMap(allElementWithPhyKeys, (k) => [
  `${k}_enemyRes_`,
  makeEmpyreanRes_(),
])
const empyreanResDisp = infoMut(makeEmpyreanRes_(), {
  name: ct.ch('betaUi.empyreanResShred'),
  // Distinguish source from the Jade Shield shred above.
  textSuffix: ct.ch('betaUi.empyreanHit'),
  unit: '%',
  isTeamBuff: true,
})
const [condDongTamPath, condDongTam] = cond(key, 'dongTam')
const grandShieldDisp = betaGate(
  conds,
  equal(condDongTam, 'on', dmBeta.grandShield_, {
    path: 'shield_',
    isTeamBuff: true,
  }),
  'grandAccord'
)
// Only the Đồng Tâm holder (active character near a stele) gains shield_.
const grandShield_ = equal(
  input.activeCharKey,
  target.charKey,
  grandShieldDisp,
  {
    path: 'shield_',
    isTeamBuff: true,
  }
)
const [condC1TwoStelesPath, condC1TwoSteles] = cond(key, 'c1TwoSteles')
// C2 Accord shielded DMG follows the Jade Shield state toggle above
// (condSkill) -- no separate manual toggle for the same shield state.
const c2Beta_all_dmg_ = greaterEq(
  input.constellation,
  2,
  betaGate(
    conds,
    // ZH "处于玉璋护盾庇护下的角色" only requires being protected by a
    // Jade Shield; it does not state active/on-field, so no field gate.
    // Follows the Jade Shield toggle (condSkill) automatically.
    equal(condSkill, 'on', dmBeta.c2Dmg_),
    'accord'
  )
)
const c4Beta_burst_dmg_ = greaterEq(
  input.constellation,
  4,
  betaGate(conds, dmBeta.c4BurstDmg_)
)
const [condC4BetaHpPath, condC4BetaHp] = cond(key, 'c4BetaHp')
const c4Beta_hp_ = greaterEq(
  input.constellation,
  4,
  betaGate(conds, equal(condC4BetaHp, 'on', dmBeta.c4Hp_))
)

const dmgFormulas = {
  normal: Object.fromEntries(
    dm.normal.hitArr.map((arr, i) => [i, dmgNode('atk', arr, 'normal')])
  ),
  charged: {
    dmg: dmgNode('atk', dm.charged.dmg, 'charged'),
  },
  plunging: plungingDmgNodes('atk', dm.plunging),
  skill: {
    stele: dmgNode('atk', dm.skill.stele, 'skill'),
    resonance: dmgNode('atk', dm.skill.resonance, 'skill'),
    holdDMG: dmgNode('atk', dm.skill.holdDMG, 'skill'),
    shield: shieldElement(
      'geo',
      shieldNodeTalent('hp', dm.skill.shield_, dm.skill.shield, 'skill')
    ),
  },
  burst: {
    dmg: dmgNode('atk', dm.burst.dmg, 'burst'),
  },
  passive2: {
    p4normalDmgInc,
    p4ChargedDmgInc,
    p4PlungingDmgInc,
    p4SKillDmgInc,
    p4BurstDmgInc,
  },
  lockedPassive: {
    empyreanResonance: prod(
      betaGate(
        conds,
        customDmgNode(prod(input.total.hp, dmBeta.empyreanDmg), 'elemental', {
          hit: { ele: constant('geo') },
        }),
        'accord'
      ),
      independentMulti(
        sum(
          1,
          greaterEq(
            input.constellation,
            1,
            betaGate(
              conds,
              equal(condC1TwoSteles, 'on', dmBeta.c1ResonanceMulti - 1),
              'accord'
            )
          )
        )
      )
    ),
  },
  constellation6: {
    heal: nodeC6,
    spear: greaterEq(
      input.constellation,
      6,
      betaGate(
        conds,
        customDmgNode(prod(input.total.hp, dmBeta.c6SpearDmg), 'elemental', {
          hit: { ele: constant('geo') },
        }),
        'accord'
      )
    ),
  },
}

const nodeC3 = greaterEq(input.constellation, 3, 3)
const nodeC5 = greaterEq(input.constellation, 5, 3)

export const data = dataObjForCharacterSheet(key, dmgFormulas, {
  premod: {
    skillBoost: nodeC3,
    burstBoost: nodeC5,
    // TODO: below should be for `total`
    normal_dmgInc: p4normalDmgInc,
    charged_dmgInc: p4ChargedDmgInc,
    plunging_dmgInc: p4PlungingDmgInc,
    skill_dmgInc: p4SKillDmgInc,
    burst_dmgInc: p4BurstDmgInc,
    burst_dmg_: c4Beta_burst_dmg_,
    hp_: c4Beta_hp_,
  },
  teamBuff: {
    premod: {
      shield_: sum(nodeP1, grandShield_),
      all_dmg_: c2Beta_all_dmg_,
      ...objKeyValMap(allElementWithPhyKeys, (k) => [
        `${k}_enemyRes_`,
        sum(nodesSkill[`${k}_enemyRes_`], nodesEmpyreanRes[`${k}_enemyRes_`]),
      ]),
    },
  },
})

const sheet: TalentSheet = {
  auto: ct.talentTem('auto', [
    {
      text: ct.chg('auto.fields.normal'),
    },
    {
      fields: dm.normal.hitArr.map((_, i) => ({
        node: infoMut(dmgFormulas.normal[i], {
          name: ct.chg(`auto.skillParams.${i}`),
          multi: i === 4 ? 4 : undefined,
        }),
      })),
    },
    {
      text: ct.chg('auto.fields.charged'),
    },
    {
      fields: [
        {
          node: infoMut(dmgFormulas.charged.dmg, {
            name: ct.chg('auto.skillParams.6'),
          }),
        },
        {
          text: ct.chg('auto.skillParams.7'),
          value: dm.charged.stamina,
        },
      ],
    },
    {
      text: ct.chg('auto.fields.plunging'),
    },
    {
      fields: [
        {
          node: infoMut(dmgFormulas.plunging.dmg, {
            name: stg('plunging.dmg'),
          }),
        },
        {
          node: infoMut(dmgFormulas.plunging.low, {
            name: stg('plunging.low'),
          }),
        },
        {
          node: infoMut(dmgFormulas.plunging.high, {
            name: stg('plunging.high'),
          }),
        },
      ],
    },
  ]),

  skill: ct.talentTem('skill', [
    {
      fields: [
        {
          node: infoMut(dmgFormulas.skill.stele, {
            name: ct.ch('skill.stele'),
          }),
        },
        {
          node: infoMut(dmgFormulas.skill.resonance, {
            name: ct.ch('skill.resonance'),
          }),
        },
        {
          text: ct.ch('skill.maxStele'),
          value: (data) => (data.get(input.constellation).value >= 1 ? 2 : 1),
        },
        {
          // Beta C1: Elemental Skill +1 charge (Official restores 1).
          text: st('charges'),
          value: (data) =>
            1 +
            (data.get(input.constellation).value >= 1 &&
            data.get(conds.betaOn).value >= 1
              ? 1
              : 0),
        },
        {
          node: infoMut(dmgFormulas.skill.holdDMG, {
            name: ct.chg('skill.skillParams.2'),
          }),
        },
        {
          node: infoMut(dmgFormulas.skill.shield, {
            name: stg('dmgAbsorption'),
          }),
        },
        {
          text: stg('press.cd'),
          value: dm.skill.pressCD,
          unit: 's',
        },
        {
          text: stg('hold.cd'),
          value: dm.skill.holdCD,
          unit: 's',
        },
        {
          text: ct.chg('skill.skillParams.5'),
          value: dm.skill.shileDuration,
          unit: 's',
        },
      ],
    },
    ct.condTem('skill', {
      value: condSkill,
      path: condSkillPath,
      teamBuff: true,
      name: ct.ch('skill.nearShield'),
      states: {
        on: {
          fields: [
            { node: skillResDisp },
            // C2 Accord +50% follows this shield toggle automatically.
            { node: infoMut(c2Beta_all_dmg_, { path: 'all_dmg_' }) },
          ],
        },
      },
    }),
    ct.condTem('passive1', {
      value: condP1,
      path: condP1Path,
      teamBuff: true,
      name: ct.ch('p1cond'),
      states: objKeyMap(range(1, 5), (i) => ({
        name: st('stack', { count: i }),
        fields: [
          { node: infoMut(nodeP1, { path: 'shield_', isTeamBuff: true }) },
        ],
      })),
    }),
  ]),

  burst: ct.talentTem('burst', [
    {
      fields: [
        {
          node: infoMut(dmgFormulas.burst.dmg, {
            name: ct.chg('burst.skillParams.0'),
          }),
        },
        {
          text: ct.chg('burst.skillParams.1'),
          value: (data) =>
            data.get(input.constellation).value < 4
              ? dm.burst.duration[data.get(input.total.burstIndex).value]
              : `${
                  dm.burst.duration[data.get(input.total.burstIndex).value]
                }s + ${dm.constellation4.durationInc}`,
          fixed: 1,
          unit: 's',
        },
        {
          text: ct.chg('burst.skillParams.2'),
          value: dm.burst.cd,
          unit: 's',
        },
        {
          text: ct.chg('burst.skillParams.3'),
          value: dm.burst.enerCost,
        },
      ],
    },
  ]),

  passive1: ct.talentTem('passive1'),
  passive2: ct.talentTem('passive2', [
    ct.fieldsTem('passive2', {
      fields: [
        {
          node: p4normalDmgInc,
        },
        {
          node: p4ChargedDmgInc,
        },
        {
          node: p4PlungingDmgInc,
        },
        {
          node: p4SKillDmgInc,
        },
        {
          node: p4BurstDmgInc,
        },
      ],
    }),
  ]),
  passive3: ct.talentTem('passive3'),
  lockedPassive: ct.talentTem(
    'lockedPassive',
    betaSections(ct, conds, {
      teamBuff: true,
      accordFields: [
        {
          // Empyrean Resonance hit is displayed only here; the C1
          // section explains the x1.3 instead of repeating this field.
          node: infoMut(dmgFormulas.lockedPassive.empyreanResonance, {
            name: ct.ch('betaUi.empyreanHit'),
          }),
        },
      ],
      grandAccordFields: [
        {
          // Field-gated node: only the active Accordance holder gains
          // shield_, so the displayed number is the applied one.
          node: infoMut(grandShield_, { path: 'shield_', isTeamBuff: true }),
        },
      ],
    }).concat([
      ct.condTem('lockedPassive', {
        path: condDongTamPath,
        value: condDongTam,
        teamBuff: true,
        canShow: conds.grandAccordOn,
        name: ct.ch('betaUi.dongTamCond'),
        states: {
          on: {
            fields: [],
          },
        },
      }),
      ct.condTem('lockedPassive', {
        path: condEmpyreanResPath,
        value: condEmpyreanRes,
        teamBuff: true,
        canShow: conds.accordOn,
        name: ct.ch('betaUi.empyreanResCond'),
        states: {
          on: {
            fields: [{ node: empyreanResDisp }],
          },
        },
      }),
    ])
  ),
  constellation1: ct.talentTem('constellation1', [
    ct.condTem('constellation1', {
      path: condC1TwoStelesPath,
      value: condC1TwoSteles,
      canShow: conds.accordOn,
      name: ct.ch('betaUi.c1TwoStelesCond'),
      states: {
        on: {
          fields: [
            {
              // Same Empyrean Resonance hit as in the lockedPassive
              // (Accord) section, at 130% while this toggle is on.
              text: ct.ch('betaUi.c1AccordText'),
            },
          ],
        },
      },
    }),
  ]),
  constellation2: ct.talentTem('constellation2', [
    {
      canShow: conds.accordOn,
      fields: [
        { text: ct.ch('betaUi.c2Cond') },
        { node: infoMut(c2Beta_all_dmg_, { path: 'all_dmg_' }) },
      ],
    },
  ]),
  constellation3: ct.talentTem('constellation3', [
    { fields: [{ node: nodeC3 }] },
  ]),
  constellation4: ct.talentTem('constellation4', [
    {
      canShow: conds.betaOn,
      fields: [{ node: c4Beta_burst_dmg_ }],
    },
    ct.condTem('constellation4', {
      path: condC4BetaHpPath,
      value: condC4BetaHp,
      canShow: conds.betaOn,
      name: ct.ch('betaUi.c4Cond'),
      states: { on: { fields: [{ node: c4Beta_hp_ }] } },
    }),
  ]),
  constellation5: ct.talentTem('constellation5', [
    { fields: [{ node: nodeC5 }] },
  ]),
  constellation6: ct.talentTem('constellation6', [
    ct.fieldsTem('constellation6', {
      fields: [
        {
          node: infoMut(dmgFormulas.constellation6.heal, {
            name: ct.ch('c6heal'),
          }),
        },
        {
          node: infoMut(dmgFormulas.constellation6.spear, {
            name: ct.ch('betaUi.c6Field'),
          }),
        },
      ],
    }),
  ]),
}
export default new CharacterSheet(sheet, data)
