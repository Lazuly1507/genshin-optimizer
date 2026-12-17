# Lunaris beta sync report

- Data version (Unreleased ON): **7.3.50** (upcoming 7.4)
- Live version: **7.3.0**
- Fetched: 2026-12-17T08:44:06.364Z
- Entity delta: 17 (4 added + 13 modified); unchanged in scope: 454; hyperlink-only metadata excluded from overlay: 2
- Modified classification: params-modified=11 · text-only=2
- Detail diff coverage: compared EN+CHS detail payloads for 469 existing entities; raw payload changed for 17; beta roster total 473.

## Entities

- [beta-modified] [params-modified] character 10000026 Xiao (魈) — 41 coefficients
- [beta-modified] [params-modified] character 10000030 Zhongli (钟离) — 43 coefficients
- [beta-modified] [params-modified] character 10000036 Chongyun (重云) — 33 coefficients
- [beta-modified] [params-modified] character 10000037 Ganyu (甘雨) — 45 coefficients
- [beta-modified] [params-modified] character 10000042 Keqing (刻晴) — 34 coefficients
- [beta-modified] [params-modified] character 10000046 Hu Tao (胡桃) — 52 coefficients
- [beta-modified] [params-modified] character 10000048 Yanfei (烟绯) — 29 coefficients
- [beta-modified] [params-modified] character 10000060 Yelan (夜兰) — 41 coefficients
- [beta-modified] [params-modified] character 10000063 Shenhe (申鹤) — 39 coefficients
- [beta-modified] [params-modified] character 10000093 Xianyun (闲云) — 47 coefficients
- [beta] character 10000142 Pingmo (萍末) — 43 coefficients
- [beta] character 10000144 Qingping (青枰) — 36 coefficients
- [beta-modified] [text-only] character 10000149 Anastasya (安娜丝塔夏) — 50 coefficients
- [beta-modified] [text-only] weapon 12517 Torrents of Spring (春潮) — 10 coefficients
- [beta] weapon 13518 Weapon: Polearm (武器-长柄) — 15 coefficients
- [beta] weapon 13519 Weapon: Polearm (武器-长柄) — 15 coefficients
- [beta-modified] [params-modified] artifact 15050 Empyrean Sojourn (遥天奉翠华引) — 3 coefficients

## Hyperlink-only metadata changes (not applied to the overlay)

- character 10000005_CRYO Traveler (旅行者)
- character 10000007_CRYO Traveler (旅行者)

## Warnings (64; unclassified / ZH-EN alignment — review before modeling)

- character 10000003: beta payload has stray constellation keys const7, const8, const9, const10, const11, const12 (ignored; likely upstream data contamination)
- character 10000026 Xiao (魈): unclassified [none] EN "[passives.p1] While under the effects of Bane of All Evil, all DMG dealt by Xiao increases by an additional 5% for every 3s the ability persists." · CHS "[passives.p1] 此后，在技能持续时间内，每经过3秒，造成的伤害再额外提高5%。"
- character 10000026 Xiao (魈): zh-only [passives.p4] "完成「启玄存秘录·听风」后，魈将成为启玄·显阳角色。"
- character 10000030 Zhongli (钟离): unclassified [none] EN "[constellations.const6] A single instance of healing cannot restore more than 8% of the character's Max HP." · CHS "[constellations.const6] 单次回复量不超过当前角色最大生命值的8%。"
- character 10000030 Zhongli (钟离): zh-only [passives.p4] "完成「启玄存秘录·克己」后，钟离同时视为显阳与洞阴角色。"
- character 10000036 Chongyun (重云): unclassified [none] EN "[constellations.const6] Spirit Blade: Cloud-Parting Star deals 15% more DMG to opponents with a lower percentage of their Max HP remaining than Chongyun." · CHS "[constellations.const6] 灵刃·云开星落对生命值百分比低于重云的敌人造成伤害时，伤害提升15%；"
- character 10000036 Chongyun (重云): zh-only [passives.p4] "完成「启玄存秘录·问异」后，重云将成为启玄·显阳角色。"
- character 10000037 Ganyu (甘雨): unclassified [none] EN "[constellations.const6] Using the Elemental Skill Trail of the Qilin causes the next Frostflake Arrow shot within 30s to not require charging." · CHS "[constellations.const6] 施放元素战技山泽麟迹后30秒内的第一次霜华矢，无需蓄力即可施放。"
- character 10000037 Ganyu (甘雨): unclassified [none] EN "[skills.elementalburst] When the party contains at least 2 Cryo characters, the Sacred Cryo Pearl's ice shard DMG will increase every 3s it is active." · CHS "[skills.elementalburst] 队伍中编入至少两名元素类型为冰元素的角色时，冰灵珠持续期间，每3秒都会使冰凌造成的伤害提升。"
- character 10000037 Ganyu (甘雨): zh-only [passives.p4] "完成「启玄存秘录·接雨」后，甘雨将成为启玄·显阳角色。"
- character 10000042 Keqing (刻晴): unclassified [none] EN "[passives.p1] After recasting Stellar Restoration while a Lightning Stiletto is present, Keqing's weapon gains an Electro Infusion for 5s." · CHS "[passives.p1] 雷楔存在期间再次施放星斗归位后的5秒内，刻晴获得雷元素附魔。"
- character 10000042 Keqing (刻晴): zh-only [passives.p4] "完成「启玄存秘录·履地」后，刻晴将成为启玄·显阳角色。"
- character 10000046 Hu Tao (胡桃): unclassified [zh:talent-scaling-技能伤害 != zh:dmg-bonus-造成的伤害提升%] EN "[constellations.const1] Accord: When Paramita Papilio is active, Hu Tao's Normal and Charged Attack DMG is increased by 33%. Also, she will gain 1 Umbra Papilionis stack after every Normal Attack: Upon using a Charged Attack, she consumes all her Umbra Papilionis stacks. Each stack consumed causes this Charged Attack to deal additional DMG equal to 30% of her ATK." · CHS "[constellations.const1] 小合仪：彼岸蝶舞持续期间，胡桃进行的普通攻击与重击造成的伤害提升33%，并且每次进行普通攻击后，都会获得一层蝶影：进行重击时，消耗所有蝶影，每消耗一层，都会使本次重击额外造成攻击力30%的伤害；"
- character 10000046 Hu Tao (胡桃): unclassified [none] EN "[constellations.const4] Additionally, the Elemental Burst Spirit Soother deals an additional 450% of ATK as AoE Pyro DMG." · CHS "[constellations.const4] 此外，元素爆发安神秘法造成的伤害提升，提升值相当于胡桃攻击力的450%。"
- character 10000046 Hu Tao (胡桃): unclassified [none] EN "[constellations.const6] Triggers when Hu Tao's HP drops below 25%, or when she suffers a lethal strike:" · CHS "[constellations.const6] 胡桃的生命值降至25%以下，或承受足以使她倒下的伤害时触发："
- character 10000046 Hu Tao (胡桃): unclassified [none] EN "[constellations.const6] This effect triggers automatically when Hu Tao has 1 HP left." · CHS "[constellations.const6] 这个效果在胡桃生命值为1时会自动触发。"
- character 10000046 Hu Tao (胡桃): unclassified [none] EN "[skills.elementalskill] Enemies affected by Blood Blossom will take Pyro DMG every 4s. This DMG is considered Elemental Skill DMG." · CHS "[skills.elementalskill] 处于血梅香状态下的敌人，每4秒会受到一次火元素伤害。 这个伤害视为元素战技伤害。"
- character 10000046 Hu Tao (胡桃): unclassified [none] EN "[skills.elementalburst] Upon striking the enemy, regenerates a percentage of Hu Tao's Max HP. This effect can be triggered up to 5 times, based on the number of enemies hit." · CHS "[skills.elementalburst] 命中敌人时，基于胡桃的生命值上限，恢复胡桃的生命值。 这个效果最多对5个命中的敌人生效。"
- character 10000046 Hu Tao (胡桃): unclassified [none] EN "[skills.elementalburst] If Hu Tao's HP is below or equal to 50% when the enemy is hit, both the DMG and HP Regeneration are increased." · CHS "[skills.elementalburst] 如果技能命中时胡桃的生命值低于或等于50%，则造成更高的伤害与治疗量。"
- character 10000046 Hu Tao (胡桃): zh-only [passives.p4] "完成「启玄存秘录·观蝶」后，胡桃将成为启玄·显阳角色。"
- character 10000048 Yanfei (烟绯): unclassified [none] EN "[passives.p2] When Yanfei's Charged Attack deals a CRIT Hit to opponents, she will deal an additional instance of AoE Pyro DMG equal to 80% of her ATK." · CHS "[passives.p2] 烟绯主动施放的重击对敌人造成暴击时，会额外造成一次80%攻击力的火元素范围伤害。"
- character 10000048 Yanfei (烟绯): zh-only [passives.p4] "完成「启玄存秘录·启雾」后，烟绯将成为启玄·显阳角色。"
- character 10000060 Yelan (夜兰): unclassified [none] EN "[passives.p2] So long as an Exquisite Throw is in play, your own active character deals 1% more DMG."
- character 10000060 Yelan (夜兰): unclassified [none] EN "[passives.p2] This increases by a further 3.5% DMG every second."
- character 10000060 Yelan (夜兰): unclassified [none] EN "[passives.p2] The maximum increase to DMG dealt is 50%."
- character 10000060 Yelan (夜兰): unclassified [none] EN "[passives.p2] Accord: Characters will receive the above DMG increase while off-field at 60% effectiveness." · CHS "[passives.p2] 小合仪：角色处于队伍后台时，同样会获得相当于上述伤害提升效果60%的效果。"
- character 10000060 Yelan (夜兰): unclassified [none] EN "[constellations.const4] A maximum increase of 60% Max HP can be attained in this manner." · CHS "[constellations.const4] 通过这种方式，生命值上限至多获得60%提升。"
- character 10000060 Yelan (夜兰): unclassified [none] EN "[constellations.const6] These Breakthrough Barbs will have similar abilities to normal ones and the DMG dealt will be considered Charged Attack DMG, dealing 156% of a normal Breakthrough Barb's DMG." · CHS "[constellations.const6] 这种箭矢具有与破局矢近似的特性，造成的伤害视为重击伤害，能造成破局矢156%的伤害。"
- character 10000060 Yelan (夜兰): unclassified [none] EN "[skills.normalattack] Yelan will enter a "Breakthrough" state after 4 seconds of not being affected by Breakthrough, which will cause her next Charged Aimed Shot to have 80% decreased charge time, and once charged, she can fire a "Breakthrough Barb" that will deal AoE Hydro DMG based on Yelan's Max HP." · CHS "[skills.normalattack] 夜兰不处于「破局」状态影响下4秒后，将获得「破局」状态，使下一次满蓄力瞄准射击所需的蓄力时间减少80%，并将在满蓄力时转为发射「破局矢」。 破局矢将基于夜兰的生命值上限造成水元素范围伤害。"
- character 10000060 Yelan (夜兰): zh-only [passives.p4] "完成「启玄存秘录·穿线」后，夜兰将成为启玄·洞阴角色。"
- character 10000063 Shenhe (申鹤): unclassified [none] EN "[constellations.const1] In addition, Icy Quills created by Tapping/Holding Spring Spirit Summoning can be triggered an additional 2/3 times respectively." · CHS "[constellations.const1] 此外，仰灵威召将役咒点按/长按施加的「冰翎」，生效次数分别提高2/3次。"
- character 10000063 Shenhe (申鹤): unclassified [none] CHS "[constellations.const6] 施放元素战技仰灵威召将役咒后，依据点按/长按，队伍中附近的所有角色分别获得持续10/15秒的「（test）效果」：无论是否持有「冰翎」，进行普通攻击与重击时，都能触发「冰翎」的效果，且不会减少「冰翎」的生效次数。"
- character 10000063 Shenhe (申鹤): zh-only [passives.p4] "完成「启玄存秘录·捻绳」后，申鹤将成为启玄·洞阴角色。"
- character 10000093 Xianyun (闲云): unclassified [none] EN "[passives.p2] The maximum DMG increase that can be achieved this way is 9,000. Each Plunging Attack shockwave DMG instance can only apply this increased DMG effect to a single opponent." · CHS "[passives.p2] 通过这种方式，至多使附近的当前场上角色的下落攻击坠地冲击伤害提升9000。"
- character 10000093 Xianyun (闲云): unclassified [none] EN "[passives.p2] Each character can trigger this effect once every 0.4s."
- character 10000093 Xianyun (闲云): unclassified [none] EN "[constellations.const1] The Elemental Skill White Clouds at Dawn gains 1 additional charge." · CHS "[constellations.const1] 元素战技朝起鹤云的可用次数增加1次。"
- character 10000093 Xianyun (闲云): unclassified [none] EN "[constellations.const2] The maximum DMG increase that can be achieved this way is 18,000. Each Plunging Attack shockwave DMG instance can only apply this increased DMG effect to a single opponent." · CHS "[constellations.const2] 通过这种方式，至多使附近的当前场上角色的下落攻击坠地冲击伤害提升18000。"
- character 10000093 Xianyun (闲云): unclassified [none] EN "[constellations.const2] Each character can trigger this effect once every 0.4s."
- character 10000093 Xianyun (闲云): unclassified [none] EN "[constellations.const4] After using Skyladder 1/2/3 times during one White Clouds at Dawn Cloud Transmogrification state, when a Driftcloud Wave unleashed during that instance hits an opponent, it will heal all nearby party members for 50%/80%/150% of Xianyun's ATK." · CHS "[constellations.const4] 在一次朝起鹤云的鹤云幻化期间施展了1/2/3次步天梯后，该次鹤云幻化期间的闲云冲击波命中敌人时，将为队伍中附近的所有角色恢复生命值，回复量相当于闲云攻击力的50%/80%/150%。"
- character 10000093 Xianyun (闲云): unclassified [none] CHS "[skills.elementalskill] 一次鹤云幻化状态下最多施放3次步天梯，且只能对同一名敌人造成一次步天梯伤害。"
- character 10000093 Xianyun (闲云): zh-only [passives.p4] "完成「启玄存秘录·招云」后，闲云将成为启玄·洞阴角色。"
- character 10000142 Pingmo (萍末): unclassified [none] EN "[constellations.const1] The max DMG increase granted by Cleansing is increased to 3,000." · CHS "[constellations.const1] 涤尘的伤害提升效果上限提高至3000点。"
- character 10000142 Pingmo (萍末): unclassified [none] EN "[constellations.const1] After unlocking the Ascension Talent The Grand View Shines Upon All, Preserved Panorama will also grant Pingmo an additional 20% ATK." · CHS "[constellations.const1] 解锁突破天赋御景照九隅后，存服真景效果还会使萍末自己的攻击力额外提升20%。"
- character 10000142 Pingmo (萍末): unclassified [none] EN "[constellations.const6] Within 8s after using the Elemental Burst Threefold Heart-Strings, Pingmo gains a Hydro infusion while her Normal Attacks deal increased DMG to opponnets equal to 360% of her ATK." · CHS "[constellations.const6] 施放元素爆发琴心三叠后的8秒内，萍末会获得水元素附魔，且普通攻击对敌人造成的伤害提升，提升值相当于萍末攻击力的360%。"
- character 10000142 Pingmo (萍末): unclassified [none] EN "[constellations.const6] This effect will be dispelled after Pingmo's Normal Attacks deal DMG to opponents 7 times." · CHS "[constellations.const6] 萍末进行普通攻击对敌人造成7次伤害后，会移除该效果。"
- character 10000142 Pingmo (萍末): en-only [passives.p4] "After completing the quest "Annals of Enlightenment: Chasing Waves," Pingmo will be viewed as both Radiant Yang and Profound Yin simultaneously."
- character 10000142 Pingmo (萍末): zh-only [passives.p4] "完成任务「启玄存秘录·追澜」后，萍末将同时视为显阳与洞阴角色。"
- character 10000144 Qingping (青枰): unclassified [none] EN "[passives.p2] After using the Elemental Burst Phoenix-Wing Formation, the next time the Capture effect of the White Stones is used, this attack will deal increased DMG equal to 444% of Qingping's ATK." · CHS "[passives.p2] 施放元素爆发凤翼势后，下一次触发白子的提子效果时，将提升本次攻击造成的伤害，提升至相当于青枰攻击力的444%。"
- character 10000144 Qingping (青枰): unclassified [none] EN "[passives.p4] Grand Accord: While Subtle Foresight buffs are active, all other Enlightened party members will obtain 75% of their effects." · CHS "[passives.p4] 大合仪：持续期间，队伍中所有其他启玄角色会获得青枰拥有的突破天赋知几的增益效果的75%。"
- character 10000144 Qingping (青枰): unclassified [none] EN "[constellations.const1] Additionally, while Game Board is active, Qingping will drop 1 additional White Stone on the field every 3s." · CHS "[constellations.const1] 此外，楸枰持续期间，青枰每3秒还会额外在其中落下一枚白子。"
- character 10000144 Qingping (青枰): unclassified [none] EN "[constellations.const6] The Ascension Talent Subtle Foresight is enhanced: All buffs now perform at 150% of their original effect." · CHS "[constellations.const6] 突破天赋知几获得强化：所有增益效果改为原本的150%。"
- character 10000144 Qingping (青枰): en-only [passives.p4] "After completing "Annals of Enlightenment: Seeking a Match," Qingping will be considered an Enlightened: Profound Yin character."
- character 10000144 Qingping (青枰): zh-only [passives.p4] "完成「启玄存秘录·寻弈」后，青枰将成为启玄·洞阴角色。"
- character 10000149 Anastasya (安娜丝塔夏): unclassified [none] EN "[passives.p1] When a party member is Sealed, their Accolades are temporarily divided equally among party members who are not Sealed until 8s after that character's Sealed state ends." · CHS "[passives.p1] 队伍中的角色被封存时，直至封存结束的8秒后，其所拥有的荣勋将会暂时均分给未被封存的角色。"
- character 10000149 Anastasya (安娜丝塔夏): unclassified [none] EN "[passives.p2] ·Stellar Swirl: Newly created Stellar Vortices and Drifting Vortices are also immediately raised to Level 2."
- character 10000149 Anastasya (安娜丝塔夏): unclassified [none] EN "[passives.p2] Stellar Swirl's base reaction multiplier is increased by 10%." · CHS "[passives.p2] 此外，星扩散反应的基础反应系数提升10%。"
- character 10000149 Anastasya (安娜丝塔夏): unclassified [none] EN "[passives.p3] Anastasya will be in the Radiance: Stellar-Conduct state while within a Polestar Field, and in the Radiance: Stellar Swirl state for 8s after a party member triggers a Stellar Swirl reaction nearby." · CHS "[passives.p3] 处于极星辉域中时/队伍中的角色在附近触发星扩散反应后的8秒内，安娜丝塔夏将分别进入辉映·星超导/辉映·星扩散状态。"
- character 10000149 Anastasya (安娜丝塔夏): unclassified [none] EN "[constellations.const1] When Anastasya is Sealed, the Accolades split equally between each of the other characters will provide 300% of their original bonuses." · CHS "[constellations.const1] 安娜丝塔夏通过施放元素爆发致新世界封存自己时，均分至其他每名角色的荣勋将改为原本的300%。"
- character 10000149 Anastasya (安娜丝塔夏): unclassified [none] EN "[constellations.const2] Additionally, Stellar Glimmer Reaction DMG dealt by all nearby party members is Elevated by 5%." · CHS "[constellations.const2] 此外，队伍中附近的所有角色造成的星烁反应伤害擢升5%。"
- character 10000149 Anastasya (安娜丝塔夏): unclassified [none] EN "[constellations.const6] Additionally, Stellar Glimmer Reaction DMG dealt by all nearby party members is Elevated by 10%;" · CHS "[constellations.const6] 此外，队伍中附近所有角色造成的星烁反应伤害擢升10%；"
- character 10000149 Anastasya (安娜丝塔夏): unclassified [none] EN "[constellations.const6] Additionally, Stellar Glimmer Reaction DMG dealt by Anastasya is Elevated by 20%." · CHS "[constellations.const6] 此外，安娜丝塔夏造成的星烁反应伤害擢升20%。"
- character 10000149 Anastasya (安娜丝塔夏): unclassified [none] EN "[skills.elementalskill] The Palestar Crown follows the active character and deals 2 instances of AoE Cryo DMG to nearby opponents every 2s." · CHS "[skills.elementalskill] 苍星圣冕会跟随当前场上角色，每2秒对附近的敌人造成两次冰元素范围伤害。"
- weapon 13518 Weapon: Polearm (武器-长柄): unclassified [none] EN "[passive.R1-R5] Nearby party members also receive 100% of the bonuses granted by Adeptal Melody and Adeptal Cadence if the equipping character is from Liyue." · CHS "[passive.R1-R5] 此外，若装备者是璃月角色，仙音和仙律还会使队伍中附近角色也获得100%的效果。"
- weapon 13519 Weapon: Polearm (武器-长柄): unclassified [none] EN "[passive.R1-R5] This bonus is increased by 50% if the equipping character is from Liyue." · CHS "[passive.R1-R5] 若装备者为璃月角色，则上述增伤效果进一步提高50%。"

## Errors

- none
