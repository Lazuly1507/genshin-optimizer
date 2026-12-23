import { fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'fs'
import { createInstance } from 'i18next'
import { join } from 'path'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { StatFilterDisplay } from './StatFilterCard'

const json = (ns: string) =>
  JSON.parse(
    readFileSync(
      join(__dirname, `../../../localization/assets/locales/vi/${ns}.json`),
      'utf8'
    )
  )

// Regression: opening "Thêm bộ lọc" used to stack-overflow via a
// self-recursive StatFilterStatLabel. Labels must be localized.
describe('StatFilterCard dropdown', () => {
  test('opens without recursion, localized labels', async () => {
    const i18n = createInstance()
    await i18n.use(initReactI18next).init({
      lng: 'vi',
      fallbackLng: false,
      ns: ['page_optimize', 'sheet'],
      defaultNS: 'page_optimize',
      resources: {
        vi: { page_optimize: json('page_optimize'), sheet: json('sheet') },
      },
      react: { useSuspense: false },
    })
    render(
      <I18nextProvider i18n={i18n}>
        <StatFilterDisplay
          statFilters={[]}
          setStatFilters={() => {}}
          disabled={false}
        />
      </I18nextProvider>
    )
    fireEvent.click(screen.getByText(/Thêm Bộ Lọc Chỉ Số/))
    expect(screen.getByText(/Tốc Độ Đánh/)).toBeTruthy()
    expect(screen.getByText(/Tăng Trị Liệu%/)).toBeTruthy()
    expect(screen.getByText(/Hiệu Quả Khiên/)).toBeTruthy()
    // Group B keys, localized; res_ is the character's own RES.
    expect(screen.getByText(/Tăng Trị Liệu Nhận Vào/)).toBeTruthy()
    expect(screen.getByText(/Tốc Độ Di Chuyển/)).toBeTruthy()
    expect(screen.getByText(/Giảm Hồi Chiêu/)).toBeTruthy()
    expect(screen.getByText(/Kháng Nhân Vật/)).toBeTruthy()
    expect(screen.getByText(/Tăng Sát Thương Phản Ứng/)).toBeTruthy()
  })

  test('group B items: ele/reaction dropdowns, no meaningless qt', async () => {
    const i18n = createInstance()
    await i18n.use(initReactI18next).init({
      lng: 'vi',
      fallbackLng: false,
      ns: ['page_optimize', 'sheet'],
      defaultNS: 'page_optimize',
      resources: {
        vi: { page_optimize: json('page_optimize'), sheet: json('sheet') },
      },
      react: { useSuspense: false },
    })
    render(
      <I18nextProvider i18n={i18n}>
        <StatFilterDisplay
          statFilters={[
            {
              tag: { q: 'res_', qt: 'final', ele: 'pyro' },
              value: 40,
              isMax: false,
              disabled: false,
            },
            {
              tag: { q: 'reaction_dmg_', qt: 'final', reaction: 'vaporize' },
              value: 15,
              isMax: false,
              disabled: false,
            },
            {
              tag: { q: 'shield_', qt: 'premod' },
              value: 10,
              isMax: false,
              disabled: false,
            },
          ]}
          setStatFilters={() => {}}
          disabled={false}
        />
      </I18nextProvider>
    )
    expect(screen.getByText(/Kháng Nhân Vật/)).toBeTruthy()
    expect(screen.getByText('Hỏa')).toBeTruthy()
    expect(screen.getByText(/Tăng Sát Thương Phản Ứng/)).toBeTruthy()
    expect(screen.getByText('Bốc Hơi')).toBeTruthy()
    // shield_ is premod-only: its qt control is hidden entirely, so
    // the only qt buttons are the two group B Final ones.
    expect(screen.getAllByText('Final')).toHaveLength(2)
    expect(screen.queryByText('Premod')).toBeNull()
    expect(screen.queryByText('Base')).toBeNull()
    // res_ element dropdown has no "no element" escape hatch.
    fireEvent.click(screen.getByText('Hỏa'))
    expect(screen.getByText('Thủy')).toBeTruthy()
    expect(screen.queryByText(/Không Nguyên Tố/)).toBeNull()
  })
})
