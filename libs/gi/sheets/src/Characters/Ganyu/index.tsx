import { objKeyMap, range } from '@genshin-optimizer/common/util'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { allStats } from '@genshin-optimizer/gi/stats'
import {
  constant,
  equal,
  greaterEq,
  infoMut,
  input,
  lookup,
  max,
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
  dataObjForCharacterSheet,
  dmgNode,
  plungingDmgNodes,
} from '../dataUtil'
import type { TalentSheet } from '../ICharacterSheet.d'

const key: CharacterKey = 'Ganyu'
const skillParam_gen = allStats.char.skillParam[key]
const conds = betaConds(key)
const ct = charTemplates(key, undefined, {
  condition: conds.betaOn,
  keys: [
    'burst',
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
      skillParam_gen.auto[a++], // 5
      skillParam_gen.auto[a++], // 6
    ],
  },
  charged: {
    aimed: skillParam_gen.auto[a++],
    aimedCharged: skillParam_gen.auto[a++],
    frostflake: skillParam_gen.auto[a++],
    frostflakeBloom: skillParam_gen.auto[a++],
  },
  plunging: {
    dmg: skillParam_gen.auto[a++],
    low: skillParam_gen.auto[a++],
    high: skillParam_gen.auto[a++],
  },
  skill: {
    inheritedHp: skillParam_gen.skill[s++],
    dmg: skillParam_gen.skill[s++],
    duration: skillParam_gen.skill[s++][0],
    cd: skillParam_gen.skill[s++][0],
  },
  burst: {
    dmg: skillParam_gen.burst[b++],
    duration: skillParam_gen.burst[b++][0],
    cd: skillParam_gen.burst[b++][0],
    enerCost: skillParam_gen.burst[b++][0],
  },
  passive1: {
    duration: skillParam_gen.passive1[p1++][0],
    critRateInc: skillParam_gen.passive1[p1++][0],
  },
  passive2: {
    cryoDmgBonus: skillParam_gen.passive2[p2++][0],
  },
  constellation1: {
    opCryoRes: skillParam_gen.constellation1[0],
    duration: skillParam_gen.constellation1[1],
    enerRegen: skillParam_gen.constellation1[2],
  },
} as const

// Beta 7.3.50: passive2 Cryo DMG Bonus applies to all party in AoE +
// Enlightened gain 20% Elemental DMG Bonus; p4 Frostflake bloom: >=2 Cryo
// additional burst 200% of original (extra hit x2), solo Cryo bloom 300%
// of original (x3) -- independent multipliers; Grand Accord critDMG +40%;
// C1 bloom DMG +60% in shower (DMG Bonus), C2 Accord ATK +50%, C4 taken
// DMG 5% +15%/3s max 50%, C6 Accord Frostflake critDMG +60%. Burst giant shard uses ZH multiplier table (EN table omits it);
// >=2 Cryo shard increment tick/cap/bucket unclear: not modeled.
const dmBeta = {
  eleDmg_: 0.2,
  bloomDuoMulti: 2,
  bloomSoloMulti: 3,
  grandCritDMG_: 0.4,
  c1BloomDmg_: 0.6,
  c2Atk_: 0.5,
  c6CritDMG_: 0.6,
} as const
const [condA1Path, condA1] = cond(key, 'A1')
const [condA4Path, condA4] = cond(key, 'A4')
const [condC1Path, condC1] = cond(key, 'C1')
const [condC4Path, condC4] = cond(key, 'C4')
const cryo_enemyRes_ = greaterEq(
  input.constellation,
  1,
  equal('on', condC1, percent(dm.constellation1.opCryoRes))
)
const cryo_dmg_disp = greaterEq(
  input.asc,
  4,
  equal('on', condA4, percent(dm.passive2.cryoDmgBonus))
)
const cryo_dmg_ = sum(
  equal(input.activeCharKey, target.charKey, cryo_dmg_disp),
  // Beta: all party members in the AoE gain it, not only the active one.
  betaGate(conds, unequal(input.activeCharKey, target.charKey, cryo_dmg_disp))
)
// Beta passive2: "队伍中所有启玄角色获得20%元素伤害加成" is its own
// clause with its own scope (all Enlightened); it does NOT inherit the
// "领域内" (in the Burst AoE) limit of the preceding Cryo clause, and
// states no duration/distance, so no field/AoE gate is added.
// Modeled per element (physical excluded); cryo stacks with the 20% above.
// Fresh node per element (infoMut mutates node.info in place; sharing or
// shallow-spreading one node across elements corrupts display paths).
const makeBetaEleDmg_ = () =>
  betaGate(
    conds,
    enlightenedTarget(greaterEq(input.asc, 4, percent(dmBeta.eleDmg_)))
  )
const c4BetaDelta = [0, 0.1, 0.2, 0.3, 0.25]
const all_dmg_ = greaterEq(
  input.constellation,
  4,
  lookup(
    condC4,
    Object.fromEntries(
      range(1, 5).map((i) => [
        i,
        sum(percent(0.05 * i), betaGate(conds, c4BetaDelta[i - 1])),
      ])
    ),
    naught
  )
)
const [condC1BetaPath, condC1Beta] = cond(key, 'c1Beta')
// Bloom +60% when enemy in Burst AoE: C4 stacks >=1 imply that, so
// root C4 toggle auto-applies; manual tick remains for C1-C3.
const c1Beta_charged_dmg_ = greaterEq(
  input.constellation,
  1,
  betaGate(
    conds,
    prod(
      max(
        equal(condC1Beta, 'on', 1),
        lookup(condC4, objKeyMap(range(1, 5), () => constant(1)), naught)
      ),
      dmBeta.c1BloomDmg_
    )
  )
)
const [condC6BetaPath, condC6Beta] = cond(key, 'c6Beta')
const c6Beta_charged_critDMG_ = greaterEq(
  input.constellation,
  6,
  betaGate(conds, equal(condC6Beta, 'on', dmBeta.c6CritDMG_), 'accord')
)
const [condC2BetaPath, condC2Beta] = cond(key, 'c2Beta')
const c2Beta_atk_ = greaterEq(
  input.constellation,
  2,
  betaGate(conds, equal(condC2Beta, 'on', dmBeta.c2Atk_), 'accord')
)
const grand_critDMG_ = betaGate(conds, dmBeta.grandCritDMG_, 'grandAccord')

const a1CritRate_ = greaterEq(
  input.asc,
  1,
  equal(condA1, 'on', percent(dm.passive1.critRateInc))
)
const frostflakeBloomNode = dmgNode(
  'atk',
  dm.charged.frostflakeBloom,
  'charged',
  {
    premod: {
      critRate_: a1CritRate_,
      charged_dmg_: c1Beta_charged_dmg_,
      charged_critDMG_: c6Beta_charged_critDMG_,
    },
    hit: { ele: constant('cryo') },
  }
)

const dmgFormulas = {
  normal: Object.fromEntries(
    dm.normal.hitArr.map((arr, i) => [i, dmgNode('atk', arr, 'normal')])
  ),
  charged: {
    aimed: dmgNode('atk', dm.charged.aimed, 'charged'),
    aimedCharged: dmgNode('atk', dm.charged.aimedCharged, 'charged', {
      hit: { ele: constant('cryo') },
    }),
    frostflake: dmgNode('atk', dm.charged.frostflake, 'charged', {
      premod: {
        critRate_: a1CritRate_,
        charged_critDMG_: c6Beta_charged_critDMG_,
      },
      hit: { ele: constant('cryo') },
    }),
    frostflakeBloom: frostflakeBloomNode,
  },
  plunging: plungingDmgNodes('atk', dm.plunging),
  skill: {
    inheritedHp: prod(
      subscript(input.total.skillIndex, dm.skill.inheritedHp),
      input.total.hp
    ),
    dmg: dmgNode('atk', dm.skill.dmg, 'skill'),
  },
  burst: {
    dmg: dmgNode('atk', dm.burst.dmg, 'burst'),
  },
  lockedPassive: {
    // Additional bloom instance at 200% of original DMG (>=2 Cryo)
    bloomDuoExtra: betaGate(
      conds,
      prod(frostflakeBloomNode, independentMulti(dmBeta.bloomDuoMulti)),
      'accord'
    ),
    // Solo-Cryo giant ice shard (ZH multiplier table; EN table omits it)
    giantShard: betaGate(
      conds,
      dmgNode(
        'atk',
        [
          4.216, 4.5322, 4.8484, 5.27, 5.5862, 5.9024, 6.324, 6.7456, 7.1672,
          7.5888, 8.0104, 8.432, 8.959, 9.486, 10.013,
        ],
        'burst'
      )
    ),
    // Bloom itself at 300% of original DMG (solo Cryo, consumes Ice Lotus)
    bloomSolo: betaGate(
      conds,
      prod(frostflakeBloomNode, independentMulti(dmBeta.bloomSoloMulti)),
      'accord'
    ),
  },
}
const nodeC3 = greaterEq(input.constellation, 3, 3)
const nodeC5 = greaterEq(input.constellation, 5, 3)

export const data = dataObjForCharacterSheet(key, dmgFormulas, {
  premod: {
    skillBoost: nodeC5,
    burstBoost: nodeC3,
    atk_: c2Beta_atk_,
    critDMG_: grand_critDMG_,
  },
  teamBuff: {
    premod: {
      cryo_dmg_: sum(cryo_dmg_, makeBetaEleDmg_()),
      pyro_dmg_: makeBetaEleDmg_(),
      hydro_dmg_: makeBetaEleDmg_(),
      electro_dmg_: makeBetaEleDmg_(),
      anemo_dmg_: makeBetaEleDmg_(),
      geo_dmg_: makeBetaEleDmg_(),
      dendro_dmg_: makeBetaEleDmg_(),
      all_dmg_,
      cryo_enemyRes_,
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
        }),
      })),
    },
    {
      text: ct.chg('auto.fields.charged'),
    },
    {
      fields: [
        {
          node: infoMut(dmgFormulas.charged.aimed, {
            name: ct.chg('auto.skillParams.6'),
          }),
        },
        {
          node: infoMut(dmgFormulas.charged.aimedCharged, {
            name: ct.chg('auto.skillParams.7'),
          }),
        },
        {
          node: infoMut(dmgFormulas.charged.frostflake, {
            name: ct.chg('auto.skillParams.8'),
          }),
        },
        {
          node: infoMut(dmgFormulas.charged.frostflakeBloom, {
            name: ct.chg('auto.skillParams.9'),
          }),
        },
      ],
    },
    ct.condTem('passive1', {
      value: condA1,
      path: condA1Path,
      name: ct.ch('a1.condName'),
      states: {
        on: {
          fields: [
            {
              text: ct.ch('a1.critRateInc'),
              value: dm.passive1.critRateInc * 100,
              unit: '%',
            },
            {
              text: stg('duration'),
              value: `${dm.passive1.duration}s`,
            },
          ],
        },
      },
    }),
    ct.condTem('constellation1', {
      value: condC1,
      path: condC1Path,
      name: ct.ch('c1.condName'),
      teamBuff: true,
      states: {
        on: {
          fields: [
            {
              node: cryo_enemyRes_,
            },
            {
              text: stg('duration'),
              value: `${dm.constellation1.duration}s`,
            },
          ],
        },
      },
    }),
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
          node: infoMut(dmgFormulas.skill.inheritedHp, {
            name: ct.chg('skill.skillParams.0'),
            variant: 'heal',
          }),
        },
        {
          node: infoMut(dmgFormulas.skill.dmg, {
            name: ct.chg('skill.skillParams.1'),
          }),
        },
        {
          text: ct.chg('skill.skillParams.2'),
          value: `${dm.skill.duration}s`,
        },
        {
          text: ct.chg('skill.skillParams.3'),
          value: `${dm.skill.cd}s`,
        },
        {
          // Official 1 charge, C2 +1, Accord +1 (beta) -> up to 3.
          text: st('charges'),
          value: (data) =>
            1 +
            (data.get(input.constellation).value >= 2 ? 1 : 0) +
            (data.get(conds.accordOn).value >= 1 ? 1 : 0),
        },
      ],
    },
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
          value: `${dm.burst.duration}s`,
        },
        {
          text: ct.chg('burst.skillParams.2'),
          value: `${dm.burst.cd}s`,
        },
        {
          text: ct.chg('burst.skillParams.3'),
          value: `${dm.burst.enerCost}`,
        },
      ],
    },
    ct.condTem('passive2', {
      value: condA4,
      path: condA4Path,
      teamBuff: true,
      name: st('activeCharField'),
      states: {
        on: {
          fields: [
            {
              node: infoMut(cryo_dmg_disp, { path: 'cryo_dmg_', isTeamBuff: true }),
            },
          ],
        },
      },
    }),
    ct.condTem('constellation4', {
      value: condC4,
      path: condC4Path,
      teamBuff: true,
      name: st('opponentsField'),
      states: Object.fromEntries(
        range(1, 5).map((i) => [
          i,
          {
            name: st('seconds', { count: (i - 1) * 3 }),
            fields: [
              { node: all_dmg_ },
              { text: ct.ch('c4.lingerDuration'), value: 3, unit: 's' },
            ],
          },
        ])
      ),
    }),
  ]),

  passive1: ct.talentTem('passive1'),
  passive2: ct.talentTem('passive2'),
  passive3: ct.talentTem('passive3'),
  lockedPassive: ct.talentTem(
    'lockedPassive',
    betaSections(ct, conds, {
      teamBuff: true,
      grandAccordFields: [
        { node: infoMut(grand_critDMG_, { path: 'critDMG_' }) },
      ],
      accordFields: [
        {
          node: infoMut(dmgFormulas.lockedPassive.bloomDuoExtra, {
            name: ct.ch('betaUi.bloomExtraField'),
          }),
        },
        {
          node: infoMut(dmgFormulas.lockedPassive.bloomSolo, {
            name: ct.ch('betaUi.bloomSoloField'),
          }),
        },
      ],
      betaFields: [
        {
          node: infoMut(dmgFormulas.lockedPassive.giantShard, {
            name: ct.ch('betaUi.giantShardField'),
          }),
        },
        {
          text: ct.ch('betaUi.shardNoteText'),
        },
      ],
    })
  ),
  constellation1: ct.talentTem('constellation1', [
    ct.condTem('constellation1', {
      value: condC1Beta,
      path: condC1BetaPath,
      canShow: conds.betaOn,
      name: ct.ch('betaUi.c1Cond'),
      states: {
        on: {
          fields: [
            { node: infoMut(c1Beta_charged_dmg_, { path: 'charged_dmg_' }) },
          ],
        },
      },
    }),
  ]),
  constellation2: ct.talentTem('constellation2', [
    ct.fieldsTem('constellation2', {
      fields: [
        {
          text: st('addlCharges'),
          value: 1,
        },
      ],
    }),
    ct.condTem('constellation2', {
      value: condC2Beta,
      path: condC2BetaPath,
      canShow: conds.accordOn,
      name: ct.ch('betaUi.c2Cond'),
      states: { on: { fields: [{ node: c2Beta_atk_ }] } },
    }),
  ]),
  constellation3: ct.talentTem('constellation3', [
    { fields: [{ node: nodeC3 }] },
  ]),
  constellation4: ct.talentTem('constellation4'),
  constellation5: ct.talentTem('constellation5', [
    { fields: [{ node: nodeC5 }] },
  ]),
  constellation6: ct.talentTem('constellation6', [
    ct.condTem('constellation6', {
      value: condC6Beta,
      path: condC6BetaPath,
      canShow: conds.accordOn,
      name: ct.ch('betaUi.c6Cond'),
      states: {
        on: {
          fields: [
            {
              node: infoMut(c6Beta_charged_critDMG_, {
                path: 'charged_critDMG_',
              }),
            },
          ],
        },
      },
    }),
  ]),
}

export default new CharacterSheet(sheet, data)
