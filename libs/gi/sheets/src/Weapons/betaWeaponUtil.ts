import { allStats } from '@genshin-optimizer/gi/stats'
import { constant, input, lookup, naught } from '@genshin-optimizer/gi/wr'

// Beta (Lunaris Unreleased 7.3.50) polearms have Liyue-wielder bonuses.
// Character region is known from allStat char data, so the wielder check is
// automatic instead of a manual conditional. Includes beta Pingmo/Qingping,
// whose region is liyue in the integrated data.
const liyueCharKeys = Object.entries(allStats.char.data)
  .filter(([, c]) => c.region === 'liyue')
  .map(([key]) => key)

/** 1 when the equipping character is from Liyue, otherwise 0. */
export const wielderIsLiyue = lookup(
  input.charKey,
  Object.fromEntries(liyueCharKeys.map((key) => [key, constant(1)])),
  naught
)
