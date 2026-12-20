import { theme } from '@genshin-optimizer/gi/theme'
import { ThemeProvider } from '@mui/material'
import { render, screen } from '@testing-library/react'
import { readFileSync } from 'fs'
import { createInstance } from 'i18next'
import { join } from 'path'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import PageScanner from './PageScanner'

/**
 * M3.5a oracle: /scanner is the original external-tool page rendered
 * with the real vi locale — 4 cards, the /settings GOOD link, lazy
 * previews, safe external links, and no in-browser OCR upload at all.
 */
const vi = JSON.parse(
  readFileSync(
    join(
      __dirname,
      '../../../../libs/gi/localization/assets/locales/vi/page_scanner.json'
    ),
    'utf8'
  )
)

async function renderScanner() {
  const i18n = createInstance()
  await i18n.use(initReactI18next).init({
    lng: 'vi',
    ns: ['page_scanner'],
    defaultNS: 'page_scanner',
    resources: { vi: { page_scanner: vi } },
    interpolation: { escapeValue: false },
  })
  return render(
    <ThemeProvider theme={theme}>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <PageScanner />
        </MemoryRouter>
      </I18nextProvider>
    </ThemeProvider>
  )
}

describe('PageScanner (M3.5a external tools only)', () => {
  it('renders all 4 original cards with vi copy and warning chips', async () => {
    await renderScanner()
    for (const name of [
      'Artiscan',
      'Inventory Kamera',
      'AdeptiScanner',
      'Irminsul',
    ])
      expect(screen.getByText(name)).toBeTruthy()
    // Irminsul vi keys did not exist upstream (EN fallback); M3.5a adds them.
    expect(screen.getByText(/Nghe gói tin mạng/)).toBeTruthy()
    expect(screen.getAllByText('Điều khiển tự động')).toHaveLength(3)
    expect(screen.getAllByText(/GOOD/)).not.toHaveLength(0)
  })

  it('links the intro to /settings and has no OCR upload', async () => {
    const { container } = await renderScanner()
    const settings = container.querySelector('a[href="/settings"]')
    expect(settings?.textContent).toContain('Cài Đặt')
    expect(container.querySelector('input[type="file"]')).toBeNull()
    expect(container.textContent).not.toContain('pandoScanner')
  })

  it('every external link is a safe new tab; previews are lazy', async () => {
    const { container } = await renderScanner()
    const external = [
      ...container.querySelectorAll<HTMLAnchorElement>('a[href^="http"]'),
    ]
    expect(external.length).toBeGreaterThanOrEqual(12)
    for (const a of external) {
      expect(a.target, a.href).toBe('_blank')
      expect(a.rel, a.href).toContain('noopener')
      expect(a.rel, a.href).toContain('noreferrer')
    }
    const hrefs = external.map((a) => a.href)
    for (const url of [
      'https://artiscan.ninjabay.org/',
      'https://github.com/taiwenlee/Inventory_Kamera/blob/master/README.md',
      'https://github.com/D1firehail/AdeptiScanner-GI/blob/master/README.md',
      'https://konkers.github.io/irminsul/02-quickstart.html',
      'https://enka.network/',
    ])
      expect(hrefs).toContain(url)
    const imgs = [...container.querySelectorAll('img')]
    expect(imgs).toHaveLength(4)
    for (const img of imgs) {
      expect(img.getAttribute('loading')).toBe('lazy')
      expect(img.getAttribute('src')).toBeTruthy()
      expect(img.getAttribute('src')).not.toContain('data:image')
    }
  })
})
