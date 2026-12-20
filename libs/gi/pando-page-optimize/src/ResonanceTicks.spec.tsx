import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import type { ResonanceTicks } from '@genshin-optimizer/gi/formula'
import {
  charData,
  enemy,
  genshinCalculatorWithEntries,
  own,
  ownBuff,
  pandoContextEntries,
  resonanceEntries,
  teamData,
  withMember,
} from '@genshin-optimizer/gi/formula'
import { fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'fs'
import { createInstance } from 'i18next'
import { join } from 'path'
import { useState } from 'react'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { ResonanceTicksView } from './ResonanceTicks'

const locale = (l: string) =>
  JSON.parse(
    readFileSync(
      join(
        __dirname,
        `../../localization/assets/locales/${l}/page_optimize.json`
      ),
      'utf8'
    )
  ) as Record<string, string>

const members = ['0', '1', '2', '3'] as const
const off: ResonanceTicks = {
  enemyFrozen: false,
  hasShield: false,
  geoResShred: false,
  nearbyDendro1: false,
  nearbyDendro2: false,
}

/** Ticks + the stats CharCalcProvider's calc would show for member 0. */
function Harness({ party }: { party: CharacterKey[] }) {
  const [ticks, setTicks] = useState(off)
  const srcs = members.slice(0, party.length)
  const calc = genshinCalculatorWithEntries([
    ...teamData(srcs),
    ...party.flatMap((key, i) =>
      withMember(
        srcs[i]!,
        ...charData({
          key,
          level: 1,
          talent: { auto: 1, skill: 1, burst: 1 },
          ascension: 0,
          constellation: 0,
        })
      )
    ),
    ownBuff.common.critMode.add('avg'),
    ...pandoContextEntries({ memberKeys: srcs, activeMember: '0' }),
    ...resonanceEntries(ticks),
  ]).withTag({ src: '0' })
  const v = (node: never) => calc.compute(node).val
  return (
    <div>
      <ResonanceTicksView
        party={party}
        ticks={ticks}
        onToggle={(k, on) => setTicks((t) => ({ ...t, [k]: on }))}
      />
      <div data-testid="stats">
        {[
          v(own.final.critRate_ as never),
          v(own.premod.dmg_ as never),
          v(enemy.common.preRes.geo as never),
          v(own.premod.eleMas as never),
        ].join('|')}
      </div>
    </div>
  )
}

async function renderIn(lng: string, party: CharacterKey[]) {
  const i18n = createInstance()
  await i18n.use(initReactI18next).init({
    lng,
    fallbackLng: false,
    ns: ['page_optimize'],
    defaultNS: 'page_optimize',
    resources: { [lng]: { page_optimize: locale(lng) } },
    react: { useSuspense: false },
  })
  return render(
    <I18nextProvider i18n={i18n}>
      <Harness party={party} />
    </I18nextProvider>
  )
}
const stats = () =>
  screen.getByTestId('stats').textContent!.split('|').map(Number)
const click = (label: string) => fireEvent.click(screen.getByLabelText(label))

describe('resonance ticks UI', () => {
  test('geo+cryo party: each tick moves the shown stat, en labels', async () => {
    const en = locale('en')
    await renderIn('en', ['Noelle', 'Ningguang', 'Kaeya', 'Chongyun'])
    expect(screen.getByText(en.resoGeo!)).toBeTruthy()
    expect(screen.getByText(en.resoCryo!)).toBeTruthy()
    expect(stats()).toEqual([0.05, 0, 0, 0])
    click(en.resoEnemyFrozen!)
    expect(stats()[0]).toBeCloseTo(0.2, 10)
    click(en.resoHasShield!)
    expect(stats()[1]).toBeCloseTo(0.15, 10)
    expect(stats()[2]).toBe(0)
    click(en.resoGeoResShred!)
    expect(stats()[2]).toBeCloseTo(-0.2, 10)
    click(en.resoHasShield!) // shield breaks, RES debuff stays
    expect(stats()[1]).toBe(0)
    expect(stats()[2]).toBeCloseTo(-0.2, 10)
  })

  test('dendro party: EM 50 -> 80 -> 100, vi labels', async () => {
    const vi = locale('vi')
    await renderIn('vi', ['Collei', 'Tighnari', 'Lisa', 'Amber'])
    expect(screen.getByText(vi.resoDendro!)).toBeTruthy()
    expect(stats()[3]).toBe(50)
    click(vi.resoDendro1!)
    expect(stats()[3]).toBe(80)
    click(vi.resoDendro2!)
    expect(stats()[3]).toBe(100)
  })

  test('unconditional rows say auto; under 4 hints, no element shows nothing', async () => {
    const chs = locale('chs')
    const { unmount } = await renderIn('chs', [
      'Amber',
      'Xiangling',
      'Sucrose',
      'Jean',
    ])
    // M1.6b: unconditional resonance says so instead of looking like a
    // tick that failed to render.
    expect(
      screen.getByText(
        (_, el) =>
          el?.tagName === 'P' &&
          (el.textContent ?? '').startsWith(chs.resoPyro!)
      )
    ).toBeTruthy()
    expect(screen.getAllByText(`(${chs.resoAuto})`)).toHaveLength(2)
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    unmount()
    const trio = await renderIn('chs', ['Noelle', 'Ningguang', 'Kaeya'])
    expect(screen.getByText(chs.resoNeedFour!)).toBeTruthy()
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    trio.unmount()
    await renderIn('chs', ['Noelle', 'Lisa', 'Amber', 'Kaeya'])
    expect(screen.queryByText(chs.resonanceTitle!)).toBeNull()
  })

  test('vi/en/chs all carry every resonance key, no English leftovers', () => {
    const keys = Object.keys(locale('en')).filter((k) => k.startsWith('reso'))
    expect(keys).toHaveLength(14)
    for (const l of ['vi', 'chs'])
      for (const k of keys) {
        expect(locale(l)[k], `${l}:${k}`).toBeTruthy()
        expect(locale(l)[k]).not.toBe(locale('en')[k])
      }
  })
})
