import { uiDataForTeam } from '@genshin-optimizer/gi/uidata'
import { constant, constantFold, infoManager } from '@genshin-optimizer/gi/wr'
import { data } from './index'

// Hu Tao passive1 CRIT Rate recipients (James, 2026-12-16: "tỉ lệ vẫn ko
// thấy nhảy" + Basic Stats label overwritten by the team-buff label):
// - Official FlutterBy (after Paramita ends): OTHER party members +12%,
//   Hu Tao herself does NOT receive it.
// - Beta passive1 (during Paramita): ALL Enlightened party members +12%,
//   including Hu Tao.
// - Both on: max, never +24% for anyone.
const teamCritRate = (data as any).teamBuff.premod.critRate_

function received(
  targetKey: string,
  conds: Record<string, string | undefined>,
  constellation = 2
): number {
  const huTaoConds: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(conds))
    if (v !== undefined) huTaoConds[k] = constant(v)
  const mock = {
    asc: constant(6),
    constellation: constant(constellation),
    conditional: {
      HuTao: huTaoConds,
      resonance: {
        ...(conds.teamAccord
          ? { BetaAccord: constant(conds.teamAccord) }
          : {}),
      },
    },
    target: { charKey: constant(targetKey) },
  }
  const [result] = constantFold([teamCritRate], mock as never, () => true) as [
    { value: number }
  ]
  return result.value
}

describe('Hu Tao passive1 CRIT Rate recipients', () => {
  const bothOn = { GuideToAfterlifeVoyage: 'on', FlutterBy: 'on' }

  it('FlutterBy alone: teammates +12%, Hu Tao +0', () => {
    const conds = { FlutterBy: 'on' }
    expect(received('HuTao', conds)).toBeCloseTo(0)
    expect(received('Yelan', conds)).toBeCloseTo(0.12)
    expect(received('Citlali', conds)).toBeCloseTo(0.12)
  })

  it('Paramita beta alone: Hu Tao and Enlightened +12%, others +0', () => {
    const conds = { GuideToAfterlifeVoyage: 'on' }
    expect(received('HuTao', conds)).toBeCloseTo(0.12)
    expect(received('Yelan', conds)).toBeCloseTo(0.12)
    expect(received('Pingmo', conds)).toBeCloseTo(0.12)
    expect(received('Citlali', conds)).toBeCloseTo(0)
  })

  it('both on: max +12% for everyone, never +24%', () => {
    expect(received('HuTao', bothOn)).toBeCloseTo(0.12)
    expect(received('Yelan', bothOn)).toBeCloseTo(0.12)
    expect(received('Citlali', bothOn)).toBeCloseTo(0.12)
  })

  it('toggling FlutterBy off drops teammates 12%, Hu Tao unchanged', () => {
    expect(received('Citlali', bothOn) - received('Citlali', {
      GuideToAfterlifeVoyage: 'on',
    })).toBeCloseTo(0.12)
    expect(received('HuTao', bothOn)).toBeCloseTo(
      received('HuTao', { GuideToAfterlifeVoyage: 'on' })
    )
  })

  it('toggling Paramita off drops Hu Tao 12% (FlutterBy does not cover her)', () => {
    expect(received('HuTao', bothOn) - received('HuTao', {
      FlutterBy: 'on',
    })).toBeCloseTo(0.12)
  })

  it('beta official: Paramita gives Hu Tao no CRIT Rate', () => {
    const conds = { GuideToAfterlifeVoyage: 'on', beta: 'official' }
    expect(received('HuTao', conds)).toBeCloseTo(0)
    expect(received('Yelan', conds)).toBeCloseTo(0)
  })

  it('C4: other party members +12%, Hu Tao +0, stacks with passive1 max', () => {
    const conds = { GardenOfEternalRest: 'on' }
    expect(received('HuTao', conds, 4)).toBeCloseTo(0)
    expect(received('Citlali', conds, 4)).toBeCloseTo(0.12)
    // C4 is a separate source: Citlali with FlutterBy + C4 = +24%
    expect(
      received('Citlali', { ...conds, FlutterBy: 'on' }, 4)
    ).toBeCloseTo(0.24)
    expect(received('HuTao', { ...conds, ...bothOn }, 4)).toBeCloseTo(0.12)
  })

  it('teamBuff propagates to Hu Tao and every teammate in a real team', () => {
    // James: "tắt là đồng đội cx tắt, bật là đồng đội cx nhận" + "cả hu
    // tao nữa" -- toggling Hu Tao's ticks must move teammates' received
    // CRIT Rate through uiDataForTeam, not only Hu Tao's own page.
    const teamReceived = (conds: Record<string, string>) => {
      const huTaoOwn = {
        asc: constant(6),
        constellation: constant(2),
        conditional: {
          HuTao: Object.fromEntries(
            Object.entries(conds).map(([k, v]) => [k, constant(v)])
          ),
          resonance: { BetaAccord: constant('on') },
        },
      }
      const ownFor = (k: string) => ({
        asc: constant(6),
        constellation: constant(0),
        charKey: constant(k),
      })
      const team = uiDataForTeam(
        {
          HuTao: [huTaoOwn as never, data as never],
          Yelan: [ownFor('Yelan') as never],
          Pingmo: [ownFor('Pingmo') as never],
          Citlali: [ownFor('Citlali') as never],
        } as never,
        'F' as never,
        'HuTao' as never
      )
      return Object.fromEntries(
        Object.entries(team).map(([k, v]) => [
          k,
          (v as any).target.getTeamBuff().premod.critRate_.value,
        ])
      ) as Record<string, number>
    }
    const both = teamReceived(bothOn)
    expect(both.HuTao).toBeCloseTo(0.12)
    expect(both.Yelan).toBeCloseTo(0.12)
    expect(both.Pingmo).toBeCloseTo(0.12)
    expect(both.Citlali).toBeCloseTo(0.12)
    // FlutterBy off, Paramita still on: only Citlali (non-Enlightened)
    // loses the buff; Hu Tao/Yelan/Pingmo keep beta +12%.
    const noFlutter = teamReceived({ GuideToAfterlifeVoyage: 'on' })
    expect(noFlutter.HuTao).toBeCloseTo(0.12)
    expect(noFlutter.Yelan).toBeCloseTo(0.12)
    expect(noFlutter.Pingmo).toBeCloseTo(0.12)
    expect(noFlutter.Citlali).toBeCloseTo(0)
    // Paramita off, FlutterBy on: Hu Tao loses +12%, teammates keep it.
    const noParamita = teamReceived({ FlutterBy: 'on' })
    expect(noParamita.HuTao).toBeCloseTo(0)
    expect(noParamita.Yelan).toBeCloseTo(0.12)
    expect(noParamita.Pingmo).toBeCloseTo(0.12)
    expect(noParamita.Citlali).toBeCloseTo(0.12)
    // Both off: nobody receives it.
    const none = teamReceived({})
    for (const k of ['HuTao', 'Yelan', 'Pingmo', 'Citlali'])
      expect(none[k]).toBeCloseTo(0)
  })

  it('display labels do not overwrite the global critRate_ stat label', () => {
    // infoMut with a custom name must not register under the shared stat
    // path, otherwise Basic Stats "Tỷ Lệ Bạo Kích" is replaced by the
    // team-buff field label everywhere.
    expect(infoManager['critRate_']).toBeUndefined()
  })
})
