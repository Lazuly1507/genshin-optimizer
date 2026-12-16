import { ColorText } from '@genshin-optimizer/common/ui'
import { objKeyMap, range } from '@genshin-optimizer/common/util'
import type { CharacterKey, ElementKey } from '@genshin-optimizer/gi/consts'
import { allStats } from '@genshin-optimizer/gi/stats'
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
  percent,
  prod,
  sum,
  unequal,
} from '@genshin-optimizer/gi/wr'
import { cond, st, stg } from '../../SheetUtil'
import {
  betaConds,
  betaGate,
  betaSections,
  enlightenedTarget,
  independentMulti,
} from '../beta'
import { CharacterSheet } from '../CharacterSheet'
import { charTemplates } from '../charTemplates'
import {
  customDmgNode,
  dataObjForCharacterSheet,
  dmgNode,
  plungingDmgNodes,
} from '../dataUtil'
import type { TalentSheet } from '../ICharacterSheet.d'

const key: CharacterKey = 'Keqing'
const elementKey: ElementKey = 'electro'
const skillParam_gen = allStats.char.skillParam[key]
const conds = betaConds(key)
const ct = charTemplates(key, undefined, {
  condition: conds.betaOn,
  keys: [
    'passive2',
    'constellation1',
    'constellation2',
    'constellation4',
    'constellation6',
  ],
})

let a = 0,
  s = 0,
  b = 0,
  p2 = 0
const dm = {
  normal: {
    hitArr: [
      skillParam_gen.auto[a++], // 1
      skillParam_gen.auto[a++], // 2
      skillParam_gen.auto[a++], // 3
      skillParam_gen.auto[a++], // 4.1
      skillParam_gen.auto[a++], // 4.2
      skillParam_gen.auto[a++], // 5
    ],
  },
  charged: {
    dmg1: skillParam_gen.auto[a++], // 1
    dmg2: skillParam_gen.auto[a++], // 2
    stamina: skillParam_gen.auto[a++][0],
  },
  plunging: {
    dmg: skillParam_gen.auto[a++],
    low: skillParam_gen.auto[a++],
    high: skillParam_gen.auto[a++],
  },
  skill: {
    stiletto: skillParam_gen.skill[s++],
    slash: skillParam_gen.skill[s++],
    thunderclap: skillParam_gen.skill[s++],
    cd: skillParam_gen.skill[s++][0],
  },
  burst: {
    initial: skillParam_gen.burst[b++],
    slash: skillParam_gen.burst[b++],
    final: skillParam_gen.burst[b++],
    cd: skillParam_gen.burst[b++][0],
    cost: skillParam_gen.burst[b++][0],
  },
  passive1: {
    duration: skillParam_gen.passive1[0][0],
  },
  passive2: {
    critInc_: skillParam_gen.passive2[p2++][0],
    enerRechInc_: skillParam_gen.passive2[p2++][0],
    duration: skillParam_gen.passive2[p2++][0],
  },
  constellation1: {
    dmg: skillParam_gen.constellation1[0],
  },
  constellation4: {
    duration: skillParam_gen.constellation4[0],
    atkInc: skillParam_gen.constellation4[1],
  },
  constellation6: {
    electroInc: skillParam_gen.constellation6[0],
    duration: skillParam_gen.constellation6[1],
  },
} as const

// Beta 7.3.50: Grand Accord Normal/Charged 115% of original, Skill/Burst
// 125% of original (independent multipliers, ZH 原本115%/125%); Accord
// Sublime Starslash 280% ATK as Skill DMG; passive2 also EM +80; C1
// Electro DMG Bonus +15% after Thunderbrand; C4 Normal/Charged DMG +20%
// and Accord team Skill/Burst DMG +20% (DMG Bonus template); C6 critDMG
// +6%/stack. Charged stamina 25 -> 20 (display).
const dmBeta = {
  grandNormalMulti: 1.15,
  grandSkillMulti: 1.25,
  starslashDmg: 2.8,
  p2EleMas: 80,
  c1ElectroDmg_: 0.15,
  c4Dmg_: 0.2,
  c6CritDMG_: 0.06,
  chargedStamina: 20,
} as const
const grandNormalFactor = independentMulti(
  sum(1, betaGate(conds, dmBeta.grandNormalMulti - 1, 'grandAccord'))
)
const grandSkillFactor = independentMulti(
  sum(1, betaGate(conds, dmBeta.grandSkillMulti - 1, 'grandAccord'))
)

const dmgFormulas = {
  normal: Object.fromEntries(
    dm.normal.hitArr.map((arr, i) => [
      i,
      prod(dmgNode('atk', arr, 'normal'), grandNormalFactor),
    ])
  ),
  charged: {
    dmg1: prod(dmgNode('atk', dm.charged.dmg1, 'charged'), grandNormalFactor),
    dmg2: prod(dmgNode('atk', dm.charged.dmg2, 'charged'), grandNormalFactor),
  },
  plunging: plungingDmgNodes('atk', dm.plunging),
  skill: {
    stiletto: prod(
      dmgNode('atk', dm.skill.stiletto, 'skill'),
      grandSkillFactor
    ),
    slash: prod(dmgNode('atk', dm.skill.slash, 'skill'), grandSkillFactor),
    thunderclap: prod(
      dmgNode('atk', dm.skill.thunderclap, 'skill'),
      grandSkillFactor
    ),
  },
  burst: {
    initial: prod(dmgNode('atk', dm.burst.initial, 'burst'), grandSkillFactor),
    slash: prod(dmgNode('atk', dm.burst.slash, 'burst'), grandSkillFactor),
    final: prod(dmgNode('atk', dm.burst.final, 'burst'), grandSkillFactor),
  },
  lockedPassive: {
    // Starslash needs Thunderbrand (雷痕), which only exists via Accord;
    // C2 adds another trigger point but does not create Thunderbrand.
    starslash: prod(
      greaterEq(
        prod(conds.betaOn, conds.accordOn),
        1,
        customDmgNode(prod(input.total.atk, dmBeta.starslashDmg), 'skill', {
          hit: { ele: constant(elementKey) },
        })
      ),
      grandSkillFactor
    ),
  },
  constellation1: {
    dmg: greaterEq(
      input.constellation,
      1,
      customDmgNode(prod(input.total.atk, dm.constellation1.dmg), 'elemental', {
        hit: { ele: constant(elementKey) },
      })
    ),
  },
}

const nodeC3 = greaterEq(input.constellation, 3, 3)
const nodeC5 = greaterEq(input.constellation, 5, 3)

const [condAfterRecastPath, condAfterRecast] = cond(key, 'afterRecast')
const afterRecastInfusion = greaterEqStr(
  input.asc,
  1,
  equalStr('afterRecast', condAfterRecast, elementKey)
)

const [condAfterBurstPath, condAfterBurst] = cond(key, 'afterBurst')
const afterBurstCritRate_ = greaterEq(
  input.asc,
  4,
  equal('afterBurst', condAfterBurst, percent(dm.passive2.critInc_))
)
const afterBurstEnerRech_ = { ...afterBurstCritRate_ }

const [condAfterReactPath, condAfterReact] = cond(key, 'afterReact')
const afterReactAtk_ = greaterEq(
  input.constellation,
  4,
  equal('afterReact', condAfterReact, percent(dm.constellation4.atkInc))
)

const [condC6StackPath, condC6Stack] = cond(key, 'c6Stack')
const c6Electro_dmg_ = greaterEq(
  input.constellation,
  6,
  prod(
    lookup(
      condC6Stack,
      objKeyMap(range(1, 4), (i) => constant(i)),
      constant(0)
    ),
    dm.constellation6.electroInc
  )
)

const afterBurstEleMas = greaterEq(
  input.asc,
  4,
  betaGate(conds, equal('afterBurst', condAfterBurst, dmBeta.p2EleMas))
)
const [condC1BetaPath, condC1Beta] = cond(key, 'c1Beta')
// C1 beta triggers after applying Stormscar (雷痕), which only exists via
// Accord; gate on Accord so it cannot activate without Thunderbrand.
const c1Beta_electro_dmg_ = greaterEq(
  input.constellation,
  1,
  prod(
    greaterEq(
      prod(conds.betaOn, conds.accordOn),
      1,
      equal(condC1Beta, 'on', dmBeta.c1ElectroDmg_)
    ),
    1
  )
)
const [condC4BetaPath, condC4Beta] = cond(key, 'c4Beta')
// ZH: NA/CA +20% clause has no Accord prefix; only team Skill/Burst
// clause is Accord. Do not gate the self part behind Accord.
const c4Beta_normal_dmg_ = greaterEq(
  input.constellation,
  4,
  betaGate(conds, equal(condC4Beta, 'on', dmBeta.c4Dmg_))
)
const c4Beta_charged_dmg_ = { ...c4Beta_normal_dmg_ }
const c4BetaTeam_skill_dmg_ = greaterEq(
  input.constellation,
  4,
  betaGate(
    conds,
    enlightenedTarget(equal(condC4Beta, 'on', dmBeta.c4Dmg_)),
    'accord'
  )
)
const c4BetaTeam_burst_dmg_ = { ...c4BetaTeam_skill_dmg_ }
const c6Beta_critDMG_ = greaterEq(
  input.constellation,
  6,
  betaGate(
    conds,
    prod(
      lookup(
        condC6Stack,
        objKeyMap(range(1, 4), (i) => constant(i)),
        constant(0)
      ),
      dmBeta.c6CritDMG_
    )
  )
)

export const data = dataObjForCharacterSheet(key, dmgFormulas, {
  infusion: {
    overridableSelf: afterRecastInfusion,
  },
  premod: {
    skillBoost: nodeC5,
    burstBoost: nodeC3,
    critRate_: afterBurstCritRate_,
    enerRech_: afterBurstEnerRech_,
    atk_: afterReactAtk_,
    electro_dmg_: sum(c6Electro_dmg_, c1Beta_electro_dmg_),
    eleMas: afterBurstEleMas,
    normal_dmg_: c4Beta_normal_dmg_,
    charged_dmg_: c4Beta_charged_dmg_,
    critDMG_: c6Beta_critDMG_,
  },
  teamBuff: {
    premod: {
      skill_dmg_: c4BetaTeam_skill_dmg_,
      burst_dmg_: c4BetaTeam_burst_dmg_,
    },
  },
})

const sheet: TalentSheet = {
  auto: ct.talentTem('auto', [
    {
      canShow: unequal(conds.betaOn, 1, 1),
      text: ct.chg('auto.fields.normal'),
    },
    {
      canShow: conds.betaOn,
      text: ct.chg('auto.betaFields.normal'),
    },
    {
      fields: dm.normal.hitArr.map((_, i) => ({
        node: infoMut(dmgFormulas.normal[i], {
          name: ct.chg(`auto.skillParams.${i + (i < 4 ? 0 : -1)}`),
          textSuffix: i === 3 ? '(1)' : i === 4 ? '(2)' : '',
        }),
      })),
    },
    {
      canShow: unequal(conds.betaOn, 1, 1),
      text: ct.chg('auto.fields.charged'),
    },
    {
      canShow: conds.betaOn,
      text: ct.chg('auto.betaFields.charged'),
    },
    {
      fields: [
        {
          node: infoMut(dmgFormulas.charged.dmg1, {
            name: ct.chg('auto.skillParams.5'),
            textSuffix: '(1)',
          }),
        },
        {
          node: infoMut(dmgFormulas.charged.dmg2, {
            name: ct.chg('auto.skillParams.5'),
            textSuffix: '(2)',
          }),
        },
        {
          text: ct.chg('auto.skillParams.6'),
          value: (data) =>
            data.get(conds.betaOn).value >= 1
              ? dmBeta.chargedStamina
              : dm.charged.stamina,
        },
      ],
    },
    {
      canShow: unequal(conds.betaOn, 1, 1),
      text: ct.chg('auto.fields.plunging'),
    },
    {
      canShow: conds.betaOn,
      text: ct.chg('auto.betaFields.plunging'),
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
          node: infoMut(dmgFormulas.skill.stiletto, {
            name: ct.chg('skill.skillParams.0'),
          }),
        },
        {
          node: infoMut(dmgFormulas.skill.slash, {
            name: ct.chg('skill.skillParams.1'),
          }),
        },
        {
          node: infoMut(dmgFormulas.skill.thunderclap, {
            name: ct.chg('skill.skillParams.2'),
          }),
        },
        {
          text: stg('cd'),
          value: dm.skill.cd,
          unit: 's',
          fixed: 1,
        },
      ],
    },
    ct.headerTem('constellation1', {
      fields: [
        {
          node: infoMut(dmgFormulas.constellation1.dmg, {
            name: ct.ch('c1DMG'),
          }),
        },
      ],
    }),
    ct.condTem('passive1', {
      value: condAfterRecast,
      path: condAfterRecastPath,
      name: ct.ch('recast'),
      states: {
        afterRecast: {
          fields: [
            {
              canShow: (data) =>
                data.get(afterRecastInfusion).value === elementKey,
              text: (
                <ColorText color="electro">{st('infusion.electro')}</ColorText>
              ),
            },
            {
              text: stg('duration'),
              value: dm.passive1.duration,
              unit: 's',
            },
          ],
        },
      },
    }),
  ]),

  burst: ct.talentTem('burst', [
    {
      fields: [
        {
          node: infoMut(dmgFormulas.burst.initial, {
            name: ct.chg('burst.skillParams.0'),
          }),
        },
        {
          node: infoMut(dmgFormulas.burst.slash, {
            name: ct.chg('burst.skillParams.1'),
            multi: 8,
          }),
        },
        {
          node: infoMut(dmgFormulas.burst.final, {
            name: ct.chg('burst.skillParams.2'),
          }),
        },
        {
          text: stg('cd'),
          value: dm.burst.cd,
          unit: 's',
        },
        {
          text: stg('energyCost'),
          value: dm.burst.cost,
        },
      ],
    },
    ct.condTem('passive2', {
      value: condAfterBurst,
      path: condAfterBurstPath,
      name: st('afterUse.burst'),
      states: {
        afterBurst: {
          fields: [
            {
              node: afterBurstCritRate_,
            },
            {
              node: afterBurstEnerRech_,
            },
            {
              node: infoMut(afterBurstEleMas, { path: 'eleMas' }),
            },
          ],
        },
      },
    }),
  ]),

  passive1: ct.talentTem('passive1'),
  passive2: ct.talentTem('passive2'),
  passive3: ct.talentTem('passive3'),
  lockedPassive: ct.talentTem(
    'lockedPassive',
    betaSections(ct, conds, {
      // Accord gates the C4 team Skill/Burst DMG Bonus, so the
      // beta/Accord/Grand Accord ticks must show in Team Settings.
      teamBuff: true,
      accordFields: [
        {
          node: infoMut(dmgFormulas.lockedPassive.starslash, {
            name: ct.ch('betaUi.starslashHit'),
          }),
        },
      ],
      grandAccordFields: [
        {
          text: ct.ch('betaUi.grandMultiText'),
        },
      ],
    })
  ),
  constellation1: ct.talentTem('constellation1', [
    ct.condTem('constellation1', {
      value: condC1Beta,
      path: condC1BetaPath,
      canShow: conds.accordOn,
      name: ct.ch('betaUi.c1Cond'),
      states: {
        on: {
          fields: [
            { node: infoMut(c1Beta_electro_dmg_, { path: 'electro_dmg_' }) },
          ],
        },
      },
    }),
  ]),
  constellation2: ct.talentTem('constellation2'),
  constellation3: ct.talentTem('constellation3', [
    { fields: [{ node: nodeC3 }] },
  ]),
  constellation4: ct.talentTem('constellation4', [
    ct.condTem('constellation4', {
      value: condAfterReact,
      path: condAfterReactPath,
      name: st('elementalReaction.electro'),
      states: {
        afterReact: {
          fields: [
            {
              node: afterReactAtk_,
            },
          ],
        },
      },
    }),
    ct.condTem('constellation4', {
      value: condC4Beta,
      path: condC4BetaPath,
      teamBuff: true,
      canShow: conds.betaOn,
      name: ct.ch('betaUi.c4Cond'),
      states: {
        on: {
          fields: [
            { node: c4Beta_normal_dmg_ },
            { node: c4Beta_charged_dmg_ },
            { node: c4BetaTeam_skill_dmg_ },
            { node: c4BetaTeam_burst_dmg_ },
          ],
        },
      },
    }),
  ]),
  constellation5: ct.talentTem('constellation5', [
    { fields: [{ node: nodeC5 }] },
  ]),
  constellation6: ct.talentTem('constellation6', [
    ct.condTem('constellation6', {
      value: condC6Stack,
      path: condC6StackPath,
      name: st('hitOp.normalChargedSkillBurst'),
      states: objKeyMap(range(1, 4), (i) => ({
        name: st('stack', { count: i }),
        fields: [
          {
            node: infoMut(c6Electro_dmg_, { path: 'electro_dmg_' }),
          },
          {
            node: c6Beta_critDMG_,
          },
        ],
      })),
    }),
  ]),
}

export default new CharacterSheet(sheet, data)
