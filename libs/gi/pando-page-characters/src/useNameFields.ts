import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

const searchLngs = ['vi', 'en', 'chs'] as const

/**
 * Name search fields in vi/en/chs at once: the locale bundles are the
 * app's own local `assets/locales` files (i18next http backend, no
 * external request), loaded on demand for this lazy route only. Until
 * a bundle lands, search still matches the key and the current UI
 * language; the state bump re-runs filters once all three are in.
 */
export function useNameFields(ns: string) {
  const { t, i18n } = useTranslation(ns)
  const [loaded, setLoaded] = useState(0)
  useEffect(() => {
    let alive = true
    i18n
      .loadNamespaces(ns)
      .then(() => i18n.loadLanguages([...searchLngs]))
      .then(() => alive && setLoaded((n) => n + 1))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [i18n, ns])
  const nameFields = useCallback(
    (key: string, locKey: string = key): readonly string[] => {
      void loaded
      const fields = [key, t(`${ns}:${locKey}`)]
      for (const lng of searchLngs) {
        const name = i18n.getResource(lng, ns, locKey)
        if (typeof name === 'string') fields.push(name)
      }
      return fields
    },
    [i18n, ns, t, loaded]
  )
  const displayName = useCallback((key: string) => t(`${ns}:${key}`), [ns, t])
  return { nameFields, displayName }
}
