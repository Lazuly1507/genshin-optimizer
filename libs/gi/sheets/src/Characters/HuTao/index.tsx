import type { CharacterKey, ElementKey } from '@genshin-optimizer/gi/consts'
import { allElementWithPhyKeys } from '@genshin-optimizer/gi/consts'
import { allStats } from '@genshin-optimizer/gi/stats'
import {
  constant,
  equal,
  equalStr,
  greaterEq,
  infoMut,
  input,
  lookup,
  max,
  min,
  naught,
  percent,
  prod,
  subscript,
  sum,
  target,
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
  customHealNode,
  dataObjForCharacterSheet,
  dmgNode,
  plungingDmgNodes,
} from '../dataUtil'
import type { TalentSheet } from '../ICharacterSheet.d'

const key: CharacterKey = 'HuTao'
const elementKey: ElementKey = 'pyro'
const skillParam_gen = allStats.char.skillParam[key]
const conds = betaConds(key)
const ct = charTemplates(key, undefined, {
  condition: conds.betaOn,
  keys: [
    'burst',
    'passive1',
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
  p1 = 0,
  p2 = 0
const dm = {
  normal: {
    hitArr: [
      skillParam_gen.auto[a++], // 1
      skillParam_gen.auto[a++], // 2
      skillParam_gen.auto[a++], // 3
      skillParam_gen.auto[a++], // 4
      skillParam_gen.auto[a++], // 5.1
      skillParam_gen.auto[a++], // 5.2
      skillParam_gen.auto[a++], // 6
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
    activationCost: skillParam_gen.skill[s++][0],
    atkInc: skillParam_gen.skill[s++],
    dmg: skillParam_gen.skill[s++],
    bloodBlossomDuration: skillParam_gen.skill[s++][0],
    duration: skillParam_gen.skill[s++][0],
    cd: skillParam_gen.skill[s++][0],
    maxAtkInc: skillParam_gen.skill[s++][0],
  },
  burst: {
    dmg: skillParam_gen.burst[b++],
    lowHpDmg: skillParam_gen.burst[b++],
    regen: skillParam_gen.burst[b++],
    lowHpRegen: skillParam_gen.burst[b++],
    cd: skillParam_gen.burst[b++][0],
    enerCost: skillParam_gen.burst[b++][0],
    minHp: skillParam_gen.burst[b++][0],
  },
  passive1: {
    critRateInc: skillParam_gen.passive1[p1++][0],
    duration: skillParam_gen.passive1[p1++][0],
  },
  passive2: {
    minHp: skillParam_gen.passive2[p2++][0],
    pyroDmgInc: skillParam_gen.passive2[p2++][0],
  },
  constellation2: {
    bloodBlossomDmgInc: skillParam_gen.constellation2[0],
  },
  constellation4: {
    critRateInc: skillParam_gen.constellation4[0],
    duration: skillParam_gen.constellation4[1],
  },
  constellation6: {
    minHp: skillParam_gen.constellation6[0],
    duration: skillParam_gen.constellation6[1],
    elePhysResInc: skillParam_gen.constellation6[2],
    critRateInc: skillParam_gen.constellation6[3],
  },
} as const

// Beta 7.3.50: Accord in Paramita Normal 175% / Charged 110% of original
// (independent x1.75/x1.10); Grand Accord critDMG +40%; passive2 HP<50%
// Pyro DMG Bonus 44%, HP<=75% 33% (ZH boundary); C1 Accord Normal/Charged
// DMG +33% (DMG Bonus) + Umbra stacks flat/base DMG 30% ATK each, 4 stacks
// +380% ATK (dmgInc); C2 Accord flat/base DMG by Max HP -- EN/ZH conflict
// on Normal/Charged assignment, ZH used: Normal 3%, Charged 3.33%;
// C4 Burst flat/base +450% ATK (dmgInc); C6 Accord critRate over 100%
// converts 1pt -> 1.5% critDMG, cap +150% (ZH; EN text is wrong).
const dmBeta = {
  normalMulti: 1.75,
  chargedMulti: 1.1,
  grandCritDMG_: 0.4,
  p2LowPyroDmg_: 0.44,
  p2MidPyroDmg_: 0.33,
  c1Dmg_: 0.33,
  c1StackDmg: 0.3,
  c1FullDmg: 3.8,
  c2NormalHpDmgInc: 0.03,
  c2ChargedHpDmgInc: 0.0333,
  c4BurstDmgInc: 4.5,
  c6CritConvert: 1.5,
  c6CritCap: 1.5,
} as const
const [condAfterlifePath, condAfterlife] = cond(key, 'GuideToAfterlifeVoyage')
const atk = equal(
  'on',
  condAfterlife,
  min(
    prod(subscript(input.total.skillIndex, dm.skill.atkInc), input.premod.hp),
    prod(percent(dm.skill.maxAtkInc), input.base.atk)
  )
)
const infusion = equalStr('on', condAfterlife, elementKey)

const [condA1Path, condA1] = cond(key, 'FlutterBy')
const critRateTeam_1Disp = greaterEq(
  input.asc,
  1,
  equal('on', condA1, percent(dm.passive1.critRateInc), {
    path: 'critRate_',
    isTeamBuff: true,
  })
)
const critRateTeam_1 = unequal(key, target.charKey, critRateTeam_1Disp, {
  path: 'critRate_',
  isTeamBuff: true,
})
const [condA4Path, condA4] = cond(key, 'SanguineRouge')
const pyro_dmg_ = greaterEq(
  input.asc,
  4,
  sum(
    equal(
      'on',
      condA4,
      sum(
        percent(dm.passive2.pyroDmgInc),
        betaGate(conds, dmBeta.p2LowPyroDmg_ - dm.passive2.pyroDmgInc)
      )
    ),
    betaGate(conds, equal('mid', condA4, percent(dmBeta.p2MidPyroDmg_)))
  )
)

const [condC4Path, condC4] = cond(key, 'GardenOfEternalRest')
const critRateTeam_2Disp = greaterEq(
  input.constellation,
  4,
  equal('on', condC4, percent(dm.constellation4.critRateInc), {
    path: 'critRate_',
    isTeamBuff: true,
  })
)
const critRateTeam_2 = unequal(key, target.charKey, critRateTeam_2Disp, {
  path: 'critRate_',
  isTeamBuff: true,
})

const [condC6Path, condC6] = cond(key, 'ButterflysEmbrace')
const [condC6BetaPath, condC6Beta] = cond(key, 'c6Beta')
const critRateOfficial_ = greaterEq(
  input.constellation,
  6,
  equal('on', condC6, percent(dm.constellation6.critRateInc))
)
// Accord C6 enhances the official effect (triggers at <=50% HP, 30s ICD):
// turning on the beta toggle alone must also grant its +100% CRIT Rate
// and resistances, otherwise the conversion has nothing to convert.
// max() prevents double-counting when both toggles are on.
const critRateBetaC6_ = greaterEq(
  input.constellation,
  6,
  betaGate(
    conds,
    equal('on', condC6Beta, percent(dm.constellation6.critRateInc)),
    'accord'
  )
)
const critRate_ = max(critRateOfficial_, critRateBetaC6_)
const ele_res_s = Object.fromEntries(
  allElementWithPhyKeys.map((ele) => [
    ele,
    max(
      greaterEq(
        input.constellation,
        6,
        equal('on', condC6, percent(dm.constellation6.elePhysResInc))
      ),
      greaterEq(
        input.constellation,
        6,
        betaGate(
          conds,
          equal('on', condC6Beta, percent(dm.constellation6.elePhysResInc)),
          'accord'
        )
      )
    ),
  ])
)

const paramitaAccord = equal('on', condAfterlife, 1)
// independentMulti labels the Accord multiplier (x1.75 Normal / x1.10
// Charged) in the formula breakdown instead of a bare (1 + 0.100) factor.
const normalFactor = independentMulti(
  sum(
    1,
    prod(paramitaAccord, betaGate(conds, dmBeta.normalMulti - 1, 'accord'))
  )
)
const chargedFactor = independentMulti(
  sum(
    1,
    prod(paramitaAccord, betaGate(conds, dmBeta.chargedMulti - 1, 'accord'))
  )
)

const dmgFormulas = {
  normal: Object.fromEntries(
    dm.normal.hitArr.map((arr, i) => [
      i,
      prod(dmgNode('atk', arr, 'normal'), normalFactor),
    ])
  ),
  charged: {
    dmg: prod(dmgNode('atk', dm.charged.dmg, 'charged'), chargedFactor),
  },
  plunging: plungingDmgNodes('atk', dm.plunging),
  skill: {
    dmg: dmgNode('atk', dm.skill.dmg, 'skill', {
      hit: { reaction: constant('') },
    }),
    atk,
  },
  burst: {
    dmg: dmgNode('atk', dm.burst.dmg, 'burst'),
    lowHpDmg: dmgNode('atk', dm.burst.lowHpDmg, 'burst'),
    regen: customHealNode(
      prod(
        input.total.hp,
        subscript(input.total.burstIndex, dm.burst.regen, { unit: '%' })
      )
    ),
    lowHpRegen: customHealNode(
      prod(
        input.total.hp,
        subscript(input.total.burstIndex, dm.burst.lowHpRegen, { unit: '%' })
      )
    ),
  },
  constellation2: {
    skill_dmgInc: greaterEq(
      input.constellation,
      2,
      prod(input.total.hp, percent(dm.constellation2.bloodBlossomDmgInc))
    ),
  },
}
const nodeC3 = greaterEq(input.constellation, 3, 3)
const nodeC5 = greaterEq(input.constellation, 5, 3)

const grand_critDMG_ = betaGate(conds, dmBeta.grandCritDMG_, 'grandAccord')
const c1Beta_normal_dmg_ = greaterEq(
  input.constellation,
  1,
  prod(paramitaAccord, betaGate(conds, dmBeta.c1Dmg_, 'accord'))
)
const c1Beta_charged_dmg_ = { ...c1Beta_normal_dmg_ }
const [condC1BetaStacksPath, condC1BetaStacks] = cond(key, 'c1BetaStacks')
const c1Beta_charged_dmgInc = greaterEq(
  input.constellation,
  1,
  betaGate(
    conds,
    prod(
      paramitaAccord,
      input.total.atk,
      lookup(
        condC1BetaStacks,
        {
          1: constant(dmBeta.c1StackDmg),
          2: constant(dmBeta.c1StackDmg * 2),
          3: constant(dmBeta.c1StackDmg * 3),
          4: constant(dmBeta.c1StackDmg * 4 + dmBeta.c1FullDmg),
        },
        naught
      )
    ),
    'accord'
  )
)
const [condC2BetaPath, condC2Beta] = cond(key, 'c2Beta')
const c2Beta_normal_dmgInc = greaterEq(
  input.constellation,
  2,
  betaGate(
    conds,
    equal(condC2Beta, 'on', prod(input.total.hp, dmBeta.c2NormalHpDmgInc)),
    'accord'
  )
)
const c2Beta_charged_dmgInc = greaterEq(
  input.constellation,
  2,
  betaGate(
    conds,
    equal(condC2Beta, 'on', prod(input.total.hp, dmBeta.c2ChargedHpDmgInc)),
    'accord'
  )
)
const c4Beta_burst_dmgInc = greaterEq(
  input.constellation,
  4,
  betaGate(conds, prod(input.total.atk, dmBeta.c4BurstDmgInc))
)
// Accord Burst single-target healing = 200% of original (display nodes).
const burstRegenSingle = prod(
  betaGate(conds, 1, 'accord'),
  customHealNode(
    prod(
      2,
      prod(
        input.total.hp,
        subscript(input.total.burstIndex, dm.burst.regen, { unit: '%' })
      )
    )
  )
)
const burstLowHpRegenSingle = prod(
  betaGate(conds, 1, 'accord'),
  customHealNode(
    prod(
      2,
      prod(
        input.total.hp,
        subscript(input.total.burstIndex, dm.burst.lowHpRegen, { unit: '%' })
      )
    )
  )
)
const c6Beta_critDMG_ = greaterEq(
  input.constellation,
  6,
  betaGate(
    conds,
    equal(
      condC6Beta,
      'on',
      min(
        prod(max(sum(input.total.critRate_, -1), 0), dmBeta.c6CritConvert),
        dmBeta.c6CritCap
      )
    ),
    'accord'
  )
)
// Beta passive1: ZH "队伍中所有启玄角色也会获得上述效果" = ALL
// Enlightened party members gain the effect during Paramita, including
// Hu Tao herself (unlike the official sentence "队伍中其他角色", which
// excludes her). So no self-exclusion here; enlightenedTarget only
// filters out non-Enlightened recipients.
const critRateTeamBetaDisp = greaterEq(
  input.asc,
  1,
  betaGate(
    conds,
    equal('on', condAfterlife, percent(dm.passive1.critRateInc), {
      path: 'critRate_',
      isTeamBuff: true,
    })
  )
)
const critRateTeamBeta = enlightenedTarget(critRateTeamBetaDisp)

export const data = dataObjForCharacterSheet(key, dmgFormulas, {
  premod: {
    skillBoost: nodeC3,
    burstBoost: nodeC5,
    pyro_dmg_,
    ...Object.fromEntries(
      allElementWithPhyKeys.map((ele) => [`${ele}_res_`, ele_res_s[ele]])
    ),
    critRate_,
    skill_dmgInc: dmgFormulas.constellation2.skill_dmgInc,
    critDMG_: sum(grand_critDMG_, c6Beta_critDMG_),
    normal_dmg_: c1Beta_normal_dmg_,
    charged_dmg_: c1Beta_charged_dmg_,
    charged_dmgInc: sum(c1Beta_charged_dmgInc, c2Beta_charged_dmgInc),
    normal_dmgInc: c2Beta_normal_dmgInc,
    burst_dmgInc: c4Beta_burst_dmgInc,
  },
  total: {
    atk,
  },
  teamBuff: {
    premod: {
      // Passive1 official (after Paramita, other party members) and beta
      // (during Paramita, all Enlightened incl. Hu Tao) are the same 12%
      // buff: take max, not sum.
      critRate_: sum(max(critRateTeam_1, critRateTeamBeta), critRateTeam_2),
    },
  },
  infusion: {
    nonOverridableSelf: infusion,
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
          name: ct.chg(`auto.skillParams.${i + (i < 5 ? 0 : -1)}`),
          textSuffix: i === 4 ? '(1)' : i === 5 ? '(2)' : '',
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
          node: infoMut(dmgFormulas.skill.dmg, {
            name: ct.chg('skill.skillParams.2'),
          }),
        },
        {
          text: ct.chg('skill.skillParams.3'),
          value: dm.skill.bloodBlossomDuration,
          unit: 's',
        },
        {
          text: ct.chg('skill.skillParams.5'),
          value: dm.skill.cd,
          unit: 's',
        },
      ],
    },
    ct.condTem('skill', {
      value: condAfterlife,
      path: condAfterlifePath,
      name: ct.ch('paramita.enter'),
      states: {
        on: {
          fields: [
            {
              text: ct.chg('skill.skillParams.0'),
              value: dm.skill.activationCost * 100, // Convert to percentage
              unit: st('percentCurrentHP'),
            },
            {
              node: atk,
            },
            {
              text: st('infusion.pyro'),
              variant: 'pyro',
            },
            {
              text: st('incInterRes'),
            },
            {
              text: ct.chg('skill.skillParams.4'),
              value: dm.skill.duration,
              unit: 's',
            },
          ],
        },
      },
    }),
    ct.headerTem('constellation2', {
      fields: [
        {
          node: dmgFormulas.constellation2.skill_dmgInc,
        },
      ],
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
          node: infoMut(dmgFormulas.burst.lowHpDmg, {
            name: ct.chg('burst.skillParams.1'),
          }),
        },
        {
          node: infoMut(dmgFormulas.burst.regen, {
            name: ct.chg('burst.skillParams.2'),
          }),
        },
        {
          node: infoMut(dmgFormulas.burst.lowHpRegen, {
            name: ct.chg('burst.skillParams.3'),
          }),
        },
        {
          text: ct.chg('burst.skillParams.4'),
          value: dm.burst.cd,
          unit: 's',
        },
        {
          text: ct.chg('burst.skillParams.5'),
          value: dm.burst.enerCost,
        },
      ],
    },
    ct.headerTem('constellation2', {
      fields: [
        {
          text: ct.ch('constellation2.applyBloodBlossom'),
        },
      ],
    }),
  ]),

  passive1: ct.talentTem('passive1', [
    ct.condTem('passive1', {
      value: condA1,
      path: condA1Path,
      teamBuff: true,
      name: ct.ch('paramita.end'),
      states: {
        on: {
          fields: [
            {
              node: infoMut(critRateTeam_1Disp, {
                name: ct.ch('betaUi.critOtherText'),
                path: 'critRate_',
                isTeamBuff: true,
              }),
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
  passive2: ct.talentTem('passive2', [
    ct.condTem('passive2', {
      value: condA4,
      path: condA4Path,
      // ZH beta: 44% branch is HP <50%; exactly 50% falls in the
      // <=75% (+33%) branch. Official label was <=50%.
      name: ct.ch('betaUi.p2LowCond'),
      states: {
        on: {
          fields: [
            {
              node: pyro_dmg_,
            },
          ],
        },
        mid: {
          name: ct.ch('betaUi.p2Cond'),
          fields: [
            {
              node: pyro_dmg_,
            },
          ],
        },
      },
    }),
  ]),
  passive3: ct.talentTem('passive3'),
  lockedPassive: ct.talentTem(
    'lockedPassive',
    betaSections(ct, conds, {
      teamBuff: true,
      accordFields: [
        {
          text: ct.ch('betaUi.accordMultiText'),
        },
        {
          node: infoMut(burstRegenSingle, {
            name: ct.ch('betaUi.burstRegenSingle'),
          }),
        },
        {
          node: infoMut(burstLowHpRegenSingle, {
            name: ct.ch('betaUi.burstLowHpRegenSingle'),
          }),
        },
      ],
      grandAccordFields: [
        { node: infoMut(grand_critDMG_, { path: 'critDMG_' }) },
      ],
      betaFields: [
        {
          text: ct.ch('betaUi.p1NoteText'),
        },
        {
          node: infoMut(critRateTeamBetaDisp, {
            name: ct.ch('betaUi.critEnlightenedText'),
            path: 'critRate_',
            isTeamBuff: true,
          }),
        },
        {
          text: ct.ch('betaUi.burstHealNoteText'),
        },
      ],
    })
  ),
  constellation1: ct.talentTem('constellation1', [
    {
      canShow: conds.accordOn,
      fields: [
        { node: c1Beta_normal_dmg_ },
        { node: infoMut(c1Beta_charged_dmg_, { path: 'charged_dmg_' }) },
      ],
    },
    ct.condTem('constellation1', {
      value: condC1BetaStacks,
      path: condC1BetaStacksPath,
      canShow: conds.accordOn,
      name: ct.ch('betaUi.c1Cond'),
      states: Object.fromEntries(
        [1, 2, 3, 4].map((i) => [
          i,
          {
            name: st('stack', { count: i }),
            // The C1 +33% Normal/Charged fields are shown once in the
            // plain section above; stack states only add the flat DMG.
            fields: [
              {
                node: infoMut(c1Beta_charged_dmgInc, {
                  path: 'charged_dmgInc',
                }),
              },
            ],
          },
        ])
      ),
    }),
  ]),
  constellation2: ct.talentTem('constellation2', [
    ct.condTem('constellation2', {
      value: condC2Beta,
      path: condC2BetaPath,
      canShow: conds.accordOn,
      name: ct.ch('betaUi.c2Cond'),
      states: {
        on: {
          fields: [
            { node: infoMut(c2Beta_normal_dmgInc, { path: 'normal_dmgInc' }) },
            {
              node: infoMut(c2Beta_charged_dmgInc, { path: 'charged_dmgInc' }),
            },
          ],
        },
      },
    }),
  ]),
  constellation3: ct.talentTem('constellation3', [
    { fields: [{ node: nodeC3 }] },
  ]),
  constellation4: ct.talentTem('constellation4', [
    ct.condTem('constellation4', {
      value: condC4,
      path: condC4Path,
      teamBuff: true,
      name: ct.ch('constellation4.condName'),
      states: {
        on: {
          fields: [
            {
              node: infoMut(critRateTeam_2Disp, {
                name: ct.ch('betaUi.critOtherText'),
                path: 'critRate_',
                isTeamBuff: true,
              }),
            },
            {
              text: stg('duration'),
              value: dm.constellation4.duration,
              unit: 's',
            },
          ],
        },
      },
    }),
    {
      canShow: conds.betaOn,
      fields: [{ node: c4Beta_burst_dmgInc }],
    },
  ]),
  constellation5: ct.talentTem('constellation5', [
    { fields: [{ node: nodeC5 }] },
  ]),
  constellation6: ct.talentTem('constellation6', [
    ct.condTem('constellation6', {
      value: condC6,
      path: condC6Path,
      name: ct.ch('constellation6.condName'),
      states: {
        on: {
          fields: [
            ...allElementWithPhyKeys.map((ele) => ({ node: ele_res_s[ele] })),
            {
              node: critRate_,
            },
            {
              text: st('incInterRes'),
            },
            {
              text: stg('duration'),
              value: dm.constellation6.duration,
              unit: 's',
            },
            {
              text: stg('cd'),
              value: 60,
              unit: 's',
            },
          ],
        },
      },
    }),
    ct.condTem('constellation6', {
      value: condC6Beta,
      path: condC6BetaPath,
      canShow: conds.accordOn,
      name: ct.ch('betaUi.c6Cond'),
      states: {
        on: {
          fields: [{ node: infoMut(c6Beta_critDMG_, { path: 'critDMG_' }) }],
        },
      },
    }),
  ]),
}
export default new CharacterSheet(sheet, data)
