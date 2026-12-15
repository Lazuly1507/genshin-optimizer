# Lunaris beta sync report

- Data version (Unreleased ON): **7.3.50** (upcoming 7.4)
- Live version: **7.3.0**
- Fetched: 2026-12-15T13:56:28.923Z
- Added (beta): 4 · Modified existing (beta-modified): 11 · Unchanged: 458

## Entities

- [beta-modified] character 10000026 Xiao (魈) — 44 coefficients
- [beta-modified] character 10000030 Zhongli (钟离) — 48 coefficients
- [beta-modified] character 10000036 Chongyun (重云) — 37 coefficients
- [beta-modified] character 10000037 Ganyu (甘雨) — 51 coefficients
- [beta-modified] character 10000042 Keqing (刻晴) — 41 coefficients
- [beta-modified] character 10000046 Hu Tao (胡桃) — 58 coefficients
- [beta-modified] character 10000048 Yanfei (烟绯) — 32 coefficients
- [beta-modified] character 10000060 Yelan (夜兰) — 42 coefficients
- [beta-modified] character 10000063 Shenhe (申鹤) — 42 coefficients
- [beta-modified] character 10000093 Xianyun (闲云) — 53 coefficients
- [beta] character 10000142 Pingmo (萍末) — 49 coefficients
- [beta] character 10000144 Qingping (青枰) — 39 coefficients
- [beta-modified] character 10000149 Anastasya (安娜丝塔夏) — 54 coefficients
- [beta] weapon 13518 Weapon: Polearm (武器-长柄) — 25 coefficients
- [beta] weapon 13519 Weapon: Polearm (武器-长柄) — 15 coefficients

## Warnings (unclassified / ZH-EN conflict — review before modeling)

- character 10000003: beta payload has stray constellation keys const7, const8, const9, const10, const11, const12 (ignored; likely upstream data contamination)
- character 10000030 Zhongli (钟离): unclassified [zh:flat-dmg-inc-stat-based-造成的伤害提高相当于 != zh:talent-scaling-技能伤害] "[passives.p2] ·普通攻击、重击与下落攻击伤害提高值：生命值上限的1.39%"
- character 10000036 Chongyun (重云): unclassified [none] "[constellations.const6] 灵刃·云开星落对生命值百分比低于重云的敌人造成伤害时，伤害提升15%；"
- character 10000036 Chongyun (重云): unclassified [none] "[skills.elementalburst] Performing the secret hand seals, Chongyun summons 3 giant spirit blades in mid-air that fall to the earth one by one after a short delay, exploding as they hit the ground."
- character 10000037 Ganyu (甘雨): unclassified [zh:crit-dmg-暴击伤害 != zh:independent-multi-原本%伤害] "[passives.p4] 大合仪：甘雨的暴击伤害提升40%。"
- character 10000037 Ganyu (甘雨): unclassified [none] "[constellations.const1] This effect can only occur once per Charge Level 2 Frostflake Arrow, regardless if Frostflake Arrow itself or its Bloom hits the target."
- character 10000037 Ganyu (甘雨): unclassified [none] "[constellations.const6] 施放元素战技山泽麟迹后30秒内的第一次霜华矢，无需蓄力即可施放。"
- character 10000037 Ganyu (甘雨): unclassified [none] "[skills.normalattack] ·Charge Level 1: Fires off an icy arrow that deals Cryo DMG."
- character 10000037 Ganyu (甘雨): unclassified [none] "[skills.normalattack] ·Charge Level 2: Fires off a Frostflake Arrow that deals Cryo DMG."
- character 10000037 Ganyu (甘雨): unclassified [none] "[skills.elementalburst] 队伍中编入至少两名元素类型为冰元素的角色时，冰灵珠持续期间，每3秒都会使冰凌造成的伤害提升。"
- character 10000037 Ganyu (甘雨): unclassified [none] "[skills.elementalburst] When the party contains at least 2 Cryo characters, the Sacred Cryo Pearl's ice shard DMG will increase every 3s it is active."
- character 10000042 Keqing (刻晴): unclassified [none] "[passives.p1] 雷楔存在期间再次施放星斗归位后的5秒内，刻晴获得雷元素附魔。"
- character 10000042 Keqing (刻晴): unclassified [none] "[passives.p2] This effect lasts for 8s."
- character 10000042 Keqing (刻晴): unclassified [none] "[constellations.const2] This effect can trigger once every 5s."
- character 10000042 Keqing (刻晴): unclassified [none] "[constellations.const2] Additionally, when the first strike of the Elemental Burst Starward Sword hits an opponent, if that opponent is affected by Thunderbrand, Keqing will use 1 instance of Sublime Starslash on this opponent."
- character 10000042 Keqing (刻晴): unclassified [none] "[skills.normalattack] Seal of Accord: If an opponent affected by Stormscar is nearby, Keqing will dispel the Stormscar on her target and unleash 1 Sublime Starslash against said opponent, dealing Electro DMG."
- character 10000046 Hu Tao (胡桃): unclassified [none] "[constellations.const4] 此外，元素爆发安神秘法造成的伤害提升，提升值相当于胡桃攻击力的450%。"
- character 10000046 Hu Tao (胡桃): unclassified [none] "[constellations.const6] 胡桃的生命值降至25%以下，或承受足以使她倒下的伤害时触发："
- character 10000046 Hu Tao (胡桃): unclassified [none] "[constellations.const6] 这个效果在胡桃生命值为1时会自动触发。"
- character 10000046 Hu Tao (胡桃): unclassified [none] "[constellations.const6] Additionally, when Hu Tao takes fatal DMG, she will restore HP equal to 40% of her Max HP."
- character 10000046 Hu Tao (胡桃): unclassified [none] "[constellations.const6] This effect can occur once every 60s."
- character 10000046 Hu Tao (胡桃): unclassified [none] "[skills.elementalskill] 处于血梅香状态下的敌人，每4秒会受到一次火元素伤害。"
- character 10000046 Hu Tao (胡桃): unclassified [none] "[skills.elementalburst] 这个效果最多对5个命中的敌人生效。"
- character 10000046 Hu Tao (胡桃): unclassified [none] "[skills.elementalburst] When the Liyue Passive Contract is active: This Talent heals for 200% of the original amount when it hits only 1 target."
- character 10000048 Yanfei (烟绯): unclassified [none] "[passives.p1] This effect lasts for 6s."
- character 10000060 Yelan (夜兰): unclassified [none] "[passives.p2] 小合仪：角色处于队伍后台时，同样会获得相当于上述伤害提升效果60%的效果。"
- character 10000060 Yelan (夜兰): unclassified [none] "[passives.p2] The maximum increase to DMG dealt is 50%."
- character 10000060 Yelan (夜兰): unclassified [none] "[passives.p2] Accord: Characters will receive the above DMG increase while off-field at 60% effectiveness."
- character 10000060 Yelan (夜兰): unclassified [none] "[constellations.const2] Both can be increased to a max of 40%."
- character 10000060 Yelan (夜兰): unclassified [none] "[constellations.const4] 通过这种方式，生命值上限至多获得60%提升。"
- character 10000060 Yelan (夜兰): unclassified [none] "[skills.normalattack] Yelan will enter a "Breakthrough" state after 4 seconds of not being affected by Breakthrough, which will cause her next Charged Aimed Shot to have 80% decreased charge time, and once charged, she can fire a "Breakthrough Barb" that will deal AoE Hydro DMG based on Yelan's Max HP."
- character 10000063 Shenhe (申鹤): unclassified [none] "[constellations.const1] 此外，仰灵威召将役咒点按/长按施加的「冰翎」，生效次数分别提高2/3次。"
- character 10000063 Shenhe (申鹤): unclassified [none] "[constellations.const2] This effect lasts for 10/15s for the Tap/Hold versions, respectively."
- character 10000093 Xianyun (闲云): unclassified [none] "[constellations.const1] 元素战技朝起鹤云的可用次数增加1次。"
- character 10000093 Xianyun (闲云): unclassified [none] "[constellations.const4] 在一次朝起鹤云的鹤云幻化期间施展了1/2/3次步天梯后，该次鹤云幻化期间的闲云冲击波命中敌人时，将为队伍中附近的所有角色恢复生命值，回复量相当于闲云攻击力的50%/80%/150%。"
- character 10000093 Xianyun (闲云): unclassified [none] "[constellations.const6] Accord: Driftcloud Waves will also decrease opponents' DEF by 30% for 16s."
- character 10000093 Xianyun (闲云): unclassified [none] "[skills.normalattack] Summons swirling winds to perform up to 4 attacks, dealing Anemo DMG."
- character 10000093 Xianyun (闲云): unclassified [none] "[skills.elementalskill] 一次鹤云幻化状态下最多施放3次步天梯，且只能对同一名敌人造成一次步天梯伤害。"
- character 10000093 Xianyun (闲云): unclassified [none] "[skills.elementalburst] Only 1 Starwicker can exist simultaneously."
- character 10000142 Pingmo (萍末): unclassified [none] "[constellations.const1] 涤尘的伤害提升效果上限提高至3000点。"
- character 10000142 Pingmo (萍末): unclassified [none] "[constellations.const1] After unlocking the Ascension Talent The Grand View Shines Upon All, Preserved Panorama will also grant Pingmo an additional 20% ATK."
- character 10000142 Pingmo (萍末): unclassified [none] "[skills.elementalburst] · Creates 1 additional Enigma near opponents, manifesting it as an Arbored Zithersong."
- character 10000144 Qingping (青枰): unclassified [zh:crit-rate-暴击率 != zh:independent-multi-造成的伤害提升%] "[passives.p1] ·暴击率提升4%；"
- character 10000144 Qingping (青枰): unclassified [none] "[passives.p2] 施放元素爆发凤翼势后，下一次触发白子的提子效果时，将提升本次攻击造成的伤害，提升至相当于青枰攻击力的444%。"
- character 10000144 Qingping (青枰): unclassified [none] "[passives.p4] 大合仪：持续期间，队伍中所有其他启玄角色会获得青枰拥有的突破天赋知几的增益效果的75%。"
- character 10000144 Qingping (青枰): unclassified [none] "[constellations.const1] 此外，楸枰持续期间，青枰每3秒还会额外在其中落下一枚白子。"
- character 10000144 Qingping (青枰): unclassified [none] "[constellations.const6] 突破天赋知几获得强化：所有增益效果改为原本的150%。"
- character 10000149 Anastasya (安娜丝塔夏): unclassified [none] "[passives.p1] 队伍中的角色被封存时，直至封存结束的8秒后，其所拥有的荣勋将会暂时均分给未被封存的角色。"
- character 10000149 Anastasya (安娜丝塔夏): unclassified [none] "[passives.p2] 此外，星扩散反应的基础反应系数提升10%。"
- character 10000149 Anastasya (安娜丝塔夏): unclassified [none] "[passives.p2] Stellar Swirl's base reaction multiplier is increased by 10%."
- character 10000149 Anastasya (安娜丝塔夏): unclassified [none] "[passives.p3] 处于极星辉域中时/队伍中的角色在附近触发星扩散反应后的8秒内，安娜丝塔夏将分别进入辉映·星超导/辉映·星扩散状态。"
- character 10000149 Anastasya (安娜丝塔夏): unclassified [none] "[constellations.const1] 安娜丝塔夏通过施放元素爆发致新世界封存自己时，均分至其他每名角色的荣勋将改为原本的300%。"
- character 10000149 Anastasya (安娜丝塔夏): unclassified [zh:independent-multi-原本%伤害 != zh:talent-scaling-技能伤害] "[constellations.const2] ·「荣耀」：安娜丝塔夏的普通攻击、元素爆发永夜将明、解封元素战技苍星圣敕·裁灭会造成原本130%的伤害，持续15秒。"
- character 10000149 Anastasya (安娜丝塔夏): unclassified [none] "[constellations.const2] 此外，队伍中附近的所有角色造成的星烁反应伤害擢升5%。"
- character 10000149 Anastasya (安娜丝塔夏): unclassified [none] "[constellations.const6] 此外，队伍中附近所有角色造成的星烁反应伤害擢升10%；"
- character 10000149 Anastasya (安娜丝塔夏): unclassified [none] "[constellations.const6] 此外，安娜丝塔夏造成的星烁反应伤害擢升20%。"
- character 10000149 Anastasya (安娜丝塔夏): unclassified [none] "[skills.elementalskill] 苍星圣冕会跟随当前场上角色，每2秒对附近的敌人造成两次冰元素范围伤害。"
- character 10000149 Anastasya (安娜丝塔夏): unclassified [none] "[skills.elementalburst] During this time, all nearby party members deal increased Stellar Glimmer reaction DMG, and the Palestar Crown deals 1 additional instance of AoE Cryo DMG that is considered Stellar-Conduct reaction DMG with each attack."
- character 10000149 Anastasya (安娜丝塔夏): unclassified [none] "[skills.elementalburst] Anastasya also Seals up to 3 other party members."
- weapon 13518 Weapon: Polearm (武器-长柄): unclassified [zh:dmg-bonus-伤害加成 != zh:talent-scaling-技能伤害] "[passive.R1] 队伍中角色普攻/重击/下落攻击命中敌人时，使装备者回复2点元素能量并获得“仙律”效果，使装备者获得20%元素伤害加成，持续4秒，该效果每2秒只能触发一次。"
- weapon 13518 Weapon: Polearm (武器-长柄): unclassified [none] "[passive.R1] 此外，若装备者是璃月角色，仙音和仙律还会使队伍中附近角色也获得100%的效果。"
- weapon 13518 Weapon: Polearm (武器-长柄): unclassified [none] "[passive.R1] Nearby party members also receive 100% of the bonuses granted by Adeptal Melody and Adeptal Cadence if the equipping character is from Liyue."
- weapon 13518 Weapon: Polearm (武器-长柄): unclassified [zh:dmg-bonus-伤害加成 != zh:talent-scaling-技能伤害] "[passive.R2] 队伍中角色普攻/重击/下落攻击命中敌人时，使装备者回复2点元素能量并获得“仙律”效果，使装备者获得27%元素伤害加成，持续4秒，该效果每2秒只能触发一次。"
- weapon 13518 Weapon: Polearm (武器-长柄): unclassified [none] "[passive.R2] 此外，若装备者是璃月角色，仙音和仙律还会使队伍中附近角色也获得100%的效果。"
- weapon 13518 Weapon: Polearm (武器-长柄): unclassified [none] "[passive.R2] Nearby party members also receive 100% of the bonuses granted by Adeptal Melody and Adeptal Cadence if the equipping character is from Liyue."
- weapon 13518 Weapon: Polearm (武器-长柄): unclassified [zh:dmg-bonus-伤害加成 != zh:talent-scaling-技能伤害] "[passive.R3] 队伍中角色普攻/重击/下落攻击命中敌人时，使装备者回复2点元素能量并获得“仙律”效果，使装备者获得34%元素伤害加成，持续4秒，该效果每2秒只能触发一次。"
- weapon 13518 Weapon: Polearm (武器-长柄): unclassified [none] "[passive.R3] 此外，若装备者是璃月角色，仙音和仙律还会使队伍中附近角色也获得100%的效果。"
- weapon 13518 Weapon: Polearm (武器-长柄): unclassified [none] "[passive.R3] Nearby party members also receive 100% of the bonuses granted by Adeptal Melody and Adeptal Cadence if the equipping character is from Liyue."
- weapon 13518 Weapon: Polearm (武器-长柄): unclassified [zh:dmg-bonus-伤害加成 != zh:talent-scaling-技能伤害] "[passive.R4] 队伍中角色普攻/重击/下落攻击命中敌人时，使装备者回复2点元素能量并获得“仙律”效果，使装备者获得41%元素伤害加成，持续4秒，该效果每2秒只能触发一次。"
- weapon 13518 Weapon: Polearm (武器-长柄): unclassified [none] "[passive.R4] 此外，若装备者是璃月角色，仙音和仙律还会使队伍中附近角色也获得100%的效果。"
- weapon 13518 Weapon: Polearm (武器-长柄): unclassified [none] "[passive.R4] Nearby party members also receive 100% of the bonuses granted by Adeptal Melody and Adeptal Cadence if the equipping character is from Liyue."
- weapon 13518 Weapon: Polearm (武器-长柄): unclassified [zh:dmg-bonus-伤害加成 != zh:talent-scaling-技能伤害] "[passive.R5] 队伍中角色普攻/重击/下落攻击命中敌人时，使装备者回复2点元素能量并获得“仙律”效果，使装备者获得48%元素伤害加成，持续4秒，该效果每2秒只能触发一次。"
- weapon 13518 Weapon: Polearm (武器-长柄): unclassified [none] "[passive.R5] 此外，若装备者是璃月角色，仙音和仙律还会使队伍中附近角色也获得100%的效果。"
- weapon 13518 Weapon: Polearm (武器-长柄): unclassified [none] "[passive.R5] Nearby party members also receive 100% of the bonuses granted by Adeptal Melody and Adeptal Cadence if the equipping character is from Liyue."
- weapon 13519 Weapon: Polearm (武器-长柄): unclassified [none] "[passive.R1] 若装备者为璃月角色，则上述增伤效果进一步提高50%。"
- weapon 13519 Weapon: Polearm (武器-长柄): unclassified [none] "[passive.R2] 若装备者为璃月角色，则上述增伤效果进一步提高50%。"
- weapon 13519 Weapon: Polearm (武器-长柄): unclassified [none] "[passive.R3] 若装备者为璃月角色，则上述增伤效果进一步提高50%。"
- weapon 13519 Weapon: Polearm (武器-长柄): unclassified [none] "[passive.R4] 若装备者为璃月角色，则上述增伤效果进一步提高50%。"
- weapon 13519 Weapon: Polearm (武器-长柄): unclassified [none] "[passive.R5] 若装备者为璃月角色，则上述增伤效果进一步提高50%。"

## Errors

- none
