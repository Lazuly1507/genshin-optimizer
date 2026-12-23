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
    expect(screen.getByText(/Tăng Trị Liệu/)).toBeTruthy()
    expect(screen.getByText(/Hiệu Quả Khiên/)).toBeTruthy()
  })
})
