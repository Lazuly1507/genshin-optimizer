// Beta assets served from Lunaris CDN (no binary files in repo).
// Local frozen copies live in `../../../beta7350/chars/Anastasya/` and
// the beta7350 overlay in `../../../beta7350/index.ts` wins at runtime,
// mirroring Pingmo/Qingping.
const icon =
  'https://api.lunaris.moe/data/assets/avataricon/UI_AvatarIcon_Anastasya.webp'
// Lunaris has no side icon for this beta character yet (avatarside 404);
// reuse the avatar icon so the team tab does not show a broken image.
const iconSide = icon
const banner =
  'https://api.lunaris.moe/data/assets/gachaimg/UI_Gacha_AvatarImg_Anastasya.webp'
const bar =
  'https://api.lunaris.moe/data/assets/namecardalpha/UI_NameCardPic_Anastasya_Alpha.webp'
const skill =
  'https://api.lunaris.moe/data/assets/skills/Skill_S_Anastasya_01.webp'
const burst =
  'https://api.lunaris.moe/data/assets/skills/Skill_E_Anastasya_01.webp'
const passive1 =
  'https://api.lunaris.moe/data/assets/skills/UI_Talent_S_Anastasya_05.webp'
const passive2 =
  'https://api.lunaris.moe/data/assets/skills/UI_Talent_S_Anastasya_06.webp'
const passive3 =
  'https://api.lunaris.moe/data/assets/skills/UI_Talent_S_Anastasya_07.webp'
const passive =
  'https://api.lunaris.moe/data/assets/skills/UI_Talent_S_Anastasya_08.webp'
const constellation1 =
  'https://api.lunaris.moe/data/assets/skills/UI_Talent_S_Anastasya_01.webp'
const constellation2 =
  'https://api.lunaris.moe/data/assets/skills/UI_Talent_S_Anastasya_02.webp'
const constellation3 =
  'https://api.lunaris.moe/data/assets/skills/UI_Talent_U_Anastasya_01.webp'
const constellation4 =
  'https://api.lunaris.moe/data/assets/skills/UI_Talent_S_Anastasya_03.webp'
const constellation5 =
  'https://api.lunaris.moe/data/assets/skills/UI_Talent_U_Anastasya_02.webp'
const constellation6 =
  'https://api.lunaris.moe/data/assets/skills/UI_Talent_S_Anastasya_04.webp'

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
  passive,
  constellation1,
  constellation2,
  constellation3,
  constellation4,
  constellation5,
  constellation6,
} as const
export default data
