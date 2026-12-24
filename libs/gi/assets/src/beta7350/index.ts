/**
 * Beta 7.3.50 images frozen into the repo (M1.6c, 2026-12-20).
 *
 * The generated asset indexes under `../gen/` still hold
 * `https://api.lunaris.moe/...` URLs for these 54 images (Pingmo/Qingping,
 * the locked-passive icon of 10 reworked characters, Epochal Advent /
 * Empyrean Sojourn, and the two beta polearms). Generated files must not
 * be hand-edited (AGENTS.md rule 2), so this non-generated overlay maps
 * each of those slots to a local copy downloaded from that exact URL, and
 * `../index.ts` consults it before the generated data. Runtime therefore
 * never calls api.lunaris.moe, and a future lunaris-sync regen cannot
 * overwrite the frozen copies. When the content goes live and the
 * generator emits real local assets, delete the corresponding entries.
 *
 * `iconSide` for Pingmo/Qingping reuses `icon`, mirroring the generated
 * index (Lunaris has no side icon for them).
 */
import EmpyreanSojourn_goblet from './artifacts/EmpyreanSojourn/UI_RelicIcon_15050_1.webp'
import EmpyreanSojourn_plume from './artifacts/EmpyreanSojourn/UI_RelicIcon_15050_2.webp'
import EmpyreanSojourn_circlet from './artifacts/EmpyreanSojourn/UI_RelicIcon_15050_3.webp'
import EmpyreanSojourn_flower from './artifacts/EmpyreanSojourn/UI_RelicIcon_15050_4.webp'
import EmpyreanSojourn_sands from './artifacts/EmpyreanSojourn/UI_RelicIcon_15050_5.webp'
import EpochalAdvent_goblet from './artifacts/EpochalAdvent/UI_RelicIcon_15049_1.webp'
import EpochalAdvent_plume from './artifacts/EpochalAdvent/UI_RelicIcon_15049_2.webp'
import EpochalAdvent_circlet from './artifacts/EpochalAdvent/UI_RelicIcon_15049_3.webp'
import EpochalAdvent_flower from './artifacts/EpochalAdvent/UI_RelicIcon_15049_4.webp'
import EpochalAdvent_sands from './artifacts/EpochalAdvent/UI_RelicIcon_15049_5.webp'
import Anastasya_burst from './chars/Anastasya/Skill_E_Anastasya_01.webp'
import Anastasya_skill from './chars/Anastasya/Skill_S_Anastasya_01.webp'
import Anastasya_icon from './chars/Anastasya/UI_AvatarIcon_Anastasya.webp'
import Anastasya_banner from './chars/Anastasya/UI_Gacha_AvatarImg_Anastasya.webp'
import Anastasya_bar from './chars/Anastasya/UI_NameCardPic_Anastasya_Alpha.webp'
import Anastasya_constellation1 from './chars/Anastasya/UI_Talent_S_Anastasya_01.webp'
import Anastasya_constellation2 from './chars/Anastasya/UI_Talent_S_Anastasya_02.webp'
import Anastasya_constellation4 from './chars/Anastasya/UI_Talent_S_Anastasya_03.webp'
import Anastasya_constellation6 from './chars/Anastasya/UI_Talent_S_Anastasya_04.webp'
import Anastasya_passive1 from './chars/Anastasya/UI_Talent_S_Anastasya_05.webp'
import Anastasya_passive2 from './chars/Anastasya/UI_Talent_S_Anastasya_06.webp'
import Anastasya_passive3 from './chars/Anastasya/UI_Talent_S_Anastasya_07.webp'
import Anastasya_passive from './chars/Anastasya/UI_Talent_S_Anastasya_08.webp'
import Anastasya_constellation3 from './chars/Anastasya/UI_Talent_U_Anastasya_01.webp'
import Anastasya_constellation5 from './chars/Anastasya/UI_Talent_U_Anastasya_02.webp'
import Chongyun_lockedPassive from './chars/Chongyun/UI_Talent_S_Chongyun_08.webp'
import Danica_burst from './chars/Danica/Skill_E_Danica_01.webp'
import Danica_skill from './chars/Danica/Skill_S_Danica_01.webp'
import Danica_icon from './chars/Danica/UI_AvatarIcon_Danica.webp'
import Danica_banner from './chars/Danica/UI_Gacha_AvatarImg_Danica.webp'
import Danica_bar from './chars/Danica/UI_NameCardPic_Danica_Alpha.webp'
import Danica_constellation1 from './chars/Danica/UI_Talent_S_Danica_01.webp'
import Danica_constellation2 from './chars/Danica/UI_Talent_S_Danica_02.webp'
import Danica_constellation4 from './chars/Danica/UI_Talent_S_Danica_03.webp'
import Danica_constellation6 from './chars/Danica/UI_Talent_S_Danica_04.webp'
import Danica_passive1 from './chars/Danica/UI_Talent_S_Danica_05.webp'
import Danica_passive2 from './chars/Danica/UI_Talent_S_Danica_06.webp'
import Danica_passive3 from './chars/Danica/UI_Talent_S_Danica_07.webp'
import Danica_passive from './chars/Danica/UI_Talent_S_Danica_08.webp'
import Danica_constellation3 from './chars/Danica/UI_Talent_U_Danica_01.webp'
import Danica_constellation5 from './chars/Danica/UI_Talent_U_Danica_02.webp'
import Ganyu_lockedPassive from './chars/Ganyu/UI_Talent_S_Ganyu_08.webp'
import HuTao_lockedPassive from './chars/HuTao/UI_Talent_S_Hutao_08.webp'
import Keqing_lockedPassive from './chars/Keqing/UI_Talent_S_Keqing_08.webp'
import Pingmo_burst from './chars/Pingmo/Skill_E_Pingmo_01.webp'
import Pingmo_skill from './chars/Pingmo/Skill_S_Pingmo_01.webp'
import Pingmo_icon from './chars/Pingmo/UI_AvatarIcon_Pingmo.webp'
import Pingmo_banner from './chars/Pingmo/UI_Gacha_AvatarImg_Pingmo.webp'
import Pingmo_bar from './chars/Pingmo/UI_NameCardPic_Pingmo_Alpha.webp'
import Pingmo_constellation1 from './chars/Pingmo/UI_Talent_S_Pingmo_01.webp'
import Pingmo_constellation2 from './chars/Pingmo/UI_Talent_S_Pingmo_02.webp'
import Pingmo_constellation4 from './chars/Pingmo/UI_Talent_S_Pingmo_03.webp'
import Pingmo_constellation6 from './chars/Pingmo/UI_Talent_S_Pingmo_04.webp'
import Pingmo_passive1 from './chars/Pingmo/UI_Talent_S_Pingmo_05.webp'
import Pingmo_passive2 from './chars/Pingmo/UI_Talent_S_Pingmo_06.webp'
import Pingmo_lockedPassive from './chars/Pingmo/UI_Talent_S_Pingmo_07.webp'
import Pingmo_passive3 from './chars/Pingmo/UI_Talent_S_Pingmo_08.webp'
import Pingmo_constellation3 from './chars/Pingmo/UI_Talent_U_Pingmo_01.webp'
import Pingmo_constellation5 from './chars/Pingmo/UI_Talent_U_Pingmo_02.webp'
import Qingping_burst from './chars/Qingping/Skill_E_Qingping_01.webp'
import Qingping_skill from './chars/Qingping/Skill_S_Qingping_01.webp'
import Qingping_icon from './chars/Qingping/UI_AvatarIcon_Qingping.webp'
import Qingping_banner from './chars/Qingping/UI_Gacha_AvatarImg_Qingping.webp'
import Qingping_bar from './chars/Qingping/UI_NameCardPic_Qingping_Alpha.webp'
import Qingping_constellation1 from './chars/Qingping/UI_Talent_S_Qingping_01.webp'
import Qingping_constellation2 from './chars/Qingping/UI_Talent_S_Qingping_02.webp'
import Qingping_constellation4 from './chars/Qingping/UI_Talent_S_Qingping_03.webp'
import Qingping_constellation6 from './chars/Qingping/UI_Talent_S_Qingping_04.webp'
import Qingping_passive1 from './chars/Qingping/UI_Talent_S_Qingping_05.webp'
import Qingping_passive2 from './chars/Qingping/UI_Talent_S_Qingping_06.webp'
import Qingping_lockedPassive from './chars/Qingping/UI_Talent_S_Qingping_07.webp'
import Qingping_passive3 from './chars/Qingping/UI_Talent_S_Qingping_08.webp'
import Qingping_constellation3 from './chars/Qingping/UI_Talent_U_Qingping_01.webp'
import Qingping_constellation5 from './chars/Qingping/UI_Talent_U_Qingping_02.webp'
import Shenhe_lockedPassive from './chars/Shenhe/UI_Talent_S_Shenhe_08.webp'
import Xianyun_lockedPassive from './chars/Xianyun/UI_Talent_S_Liuyun_08.webp'
import Xiao_lockedPassive from './chars/Xiao/UI_Talent_S_Xiao_08.webp'
import Yanfei_lockedPassive from './chars/Yanfei/UI_Talent_S_Feiyan_08.webp'
import Yelan_lockedPassive from './chars/Yelan/UI_Talent_S_Yelan_08.webp'
import Zhongli_lockedPassive from './chars/Zhongli/UI_Talent_S_Zhongli_08.webp'
import BetaPoleCarpio_icon from './weapons/BetaPoleCarpio/UI_EquipIcon_Pole_Carpio.webp'
import BetaPoleCarpio_awakenIcon from './weapons/BetaPoleCarpio/UI_EquipIcon_Pole_Carpio_Awaken.webp'
import BetaPoleJiegui_icon from './weapons/BetaPoleJiegui/UI_EquipIcon_Pole_Jiegui.webp'
import BetaPoleJiegui_awakenIcon from './weapons/BetaPoleJiegui/UI_EquipIcon_Pole_Jiegui_Awaken.webp'

export const betaCharAssets: Record<string, Partial<Record<string, string>>> = {
  Anastasya: {
    icon: Anastasya_icon,
    banner: Anastasya_banner,
    bar: Anastasya_bar,
    skill: Anastasya_skill,
    burst: Anastasya_burst,
    passive1: Anastasya_passive1,
    passive2: Anastasya_passive2,
    passive3: Anastasya_passive3,
    passive: Anastasya_passive,
    constellation1: Anastasya_constellation1,
    constellation2: Anastasya_constellation2,
    constellation3: Anastasya_constellation3,
    constellation4: Anastasya_constellation4,
    constellation5: Anastasya_constellation5,
    constellation6: Anastasya_constellation6,
    iconSide: Anastasya_icon,
  },
  Danica: {
    icon: Danica_icon,
    banner: Danica_banner,
    bar: Danica_bar,
    skill: Danica_skill,
    burst: Danica_burst,
    passive1: Danica_passive1,
    passive2: Danica_passive2,
    passive3: Danica_passive3,
    passive: Danica_passive,
    constellation1: Danica_constellation1,
    constellation2: Danica_constellation2,
    constellation3: Danica_constellation3,
    constellation4: Danica_constellation4,
    constellation5: Danica_constellation5,
    constellation6: Danica_constellation6,
    iconSide: Danica_icon,
  },
  Chongyun: { lockedPassive: Chongyun_lockedPassive },
  Ganyu: { lockedPassive: Ganyu_lockedPassive },
  HuTao: { lockedPassive: HuTao_lockedPassive },
  Keqing: { lockedPassive: Keqing_lockedPassive },
  Pingmo: {
    icon: Pingmo_icon,
    banner: Pingmo_banner,
    bar: Pingmo_bar,
    skill: Pingmo_skill,
    burst: Pingmo_burst,
    passive1: Pingmo_passive1,
    passive2: Pingmo_passive2,
    passive3: Pingmo_passive3,
    lockedPassive: Pingmo_lockedPassive,
    constellation1: Pingmo_constellation1,
    constellation2: Pingmo_constellation2,
    constellation3: Pingmo_constellation3,
    constellation4: Pingmo_constellation4,
    constellation5: Pingmo_constellation5,
    constellation6: Pingmo_constellation6,
    iconSide: Pingmo_icon,
  },
  Qingping: {
    icon: Qingping_icon,
    banner: Qingping_banner,
    bar: Qingping_bar,
    skill: Qingping_skill,
    burst: Qingping_burst,
    passive1: Qingping_passive1,
    passive2: Qingping_passive2,
    passive3: Qingping_passive3,
    lockedPassive: Qingping_lockedPassive,
    constellation1: Qingping_constellation1,
    constellation2: Qingping_constellation2,
    constellation3: Qingping_constellation3,
    constellation4: Qingping_constellation4,
    constellation5: Qingping_constellation5,
    constellation6: Qingping_constellation6,
    iconSide: Qingping_icon,
  },
  Shenhe: { lockedPassive: Shenhe_lockedPassive },
  Xianyun: { lockedPassive: Xianyun_lockedPassive },
  Xiao: { lockedPassive: Xiao_lockedPassive },
  Yanfei: { lockedPassive: Yanfei_lockedPassive },
  Yelan: { lockedPassive: Yelan_lockedPassive },
  Zhongli: { lockedPassive: Zhongli_lockedPassive },
}

export const betaArtifactAssets: Record<
  string,
  Partial<Record<string, string>>
> = {
  EmpyreanSojourn: {
    goblet: EmpyreanSojourn_goblet,
    plume: EmpyreanSojourn_plume,
    circlet: EmpyreanSojourn_circlet,
    flower: EmpyreanSojourn_flower,
    sands: EmpyreanSojourn_sands,
  },
  EpochalAdvent: {
    goblet: EpochalAdvent_goblet,
    plume: EpochalAdvent_plume,
    circlet: EpochalAdvent_circlet,
    flower: EpochalAdvent_flower,
    sands: EpochalAdvent_sands,
  },
}

export const betaWeaponAssets: Record<
  string,
  Partial<Record<string, string>>
> = {
  BetaPoleCarpio: {
    icon: BetaPoleCarpio_icon,
    awakenIcon: BetaPoleCarpio_awakenIcon,
  },
  BetaPoleJiegui: {
    icon: BetaPoleJiegui_icon,
    awakenIcon: BetaPoleJiegui_awakenIcon,
  },
}
