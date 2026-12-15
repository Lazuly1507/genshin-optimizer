// Beta assets served from Lunaris CDN (no binary files in repo).
const icon = 'https://api.lunaris.moe/data/assets/avataricon/UI_AvatarIcon_Qingping.webp'
// Lunaris has no side icon for this beta character yet (avatarside 404);
// reuse the avatar icon so the team tab does not show a broken image.
const iconSide = icon
const banner = 'https://api.lunaris.moe/data/assets/gachaimg/UI_Gacha_AvatarImg_Qingping.webp'
const bar = 'https://api.lunaris.moe/data/assets/namecardalpha/UI_NameCardPic_Qingping_Alpha.webp'
const skill = 'https://api.lunaris.moe/data/assets/skills/Skill_S_Qingping_01.webp'
const burst = 'https://api.lunaris.moe/data/assets/skills/Skill_E_Qingping_01.webp'
const passive1 = 'https://api.lunaris.moe/data/assets/skills/UI_Talent_S_Qingping_05.webp'
const passive2 = 'https://api.lunaris.moe/data/assets/skills/UI_Talent_S_Qingping_06.webp'
const passive3 = 'https://api.lunaris.moe/data/assets/skills/UI_Talent_S_Qingping_08.webp'
const lockedPassive = 'https://api.lunaris.moe/data/assets/skills/UI_Talent_S_Qingping_07.webp'
const constellation1 = 'https://api.lunaris.moe/data/assets/skills/UI_Talent_S_Qingping_01.webp'
const constellation2 = 'https://api.lunaris.moe/data/assets/skills/UI_Talent_S_Qingping_02.webp'
const constellation3 = 'https://api.lunaris.moe/data/assets/skills/UI_Talent_U_Qingping_01.webp'
const constellation4 = 'https://api.lunaris.moe/data/assets/skills/UI_Talent_S_Qingping_03.webp'
const constellation5 = 'https://api.lunaris.moe/data/assets/skills/UI_Talent_U_Qingping_02.webp'
const constellation6 = 'https://api.lunaris.moe/data/assets/skills/UI_Talent_S_Qingping_04.webp'

const data = {
  icon,
  iconSide,
  banner,
  bar,
  skill,
  burst,
  passive1,
  passive2,
  passive3,
  lockedPassive,
  constellation1,
  constellation2,
  constellation3,
  constellation4,
  constellation5,
  constellation6,
} as const
export default data
