// Negative tests for the M0a gate checkers: prove they actually catch a
// sheets module / a missing i18n key, using fixtures, without touching
// the real build. Run by the gate itself on every invocation.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  flatKeys,
  GZIP_BASELINE_BYTES,
  GZIP_BUDGET_BYTES,
  heavyBase64,
  i18nRegressions,
  sameGeneratedContent,
  sheetsModules,
  staticImports,
  translationNamespaces,
} from './check-gi-frontend.mjs'

describe('sheetsModules', () => {
  it('catches sheets modules in real sourcemap source shapes', () => {
    const sources = [
      '../../../../libs/gi/formula/src/data/char/Noelle.ts',
      '../../../../libs/gi/sheets/src/Character/Noelle/index.tsx',
      '..\\..\\..\\..\\libs\\gi\\sheets\\src\\index.ts',
      '../../../../libs/gi/sheets/src/Weapon/index.ts?usedExports=x',
      '../../../../node_modules/react/index.js',
      // Lookalikes that must NOT count:
      '../../../../libs/gi/sheets-compat/src/index.ts',
      '../../../../libs/gi/formula-ui/src/sheets/Noelle.tsx',
    ]
    assert.deepEqual(sheetsModules(sources), [
      'libs/gi/sheets/src/Character/Noelle/index.tsx',
      'libs/gi/sheets/src/index.ts',
      'libs/gi/sheets/src/Weapon/index.ts',
    ])
  })

  it('returns nothing for a clean Pando bundle', () => {
    assert.deepEqual(
      sheetsModules([
        '../../../../libs/gi/pando-page-optimize/src/index.tsx',
        '../../../../apps/gi-frontend/src/main.tsx',
      ]),
      []
    )
  })
})

describe('staticImports', () => {
  it('finds minified static imports and ignores dynamic ones', () => {
    const code =
      'const m=(i)=>i;import{i as e}from"./rolldown-runtime-A.js";' +
      'import"./side-effect.js";export{a}from"./re.js";' +
      'const lazy=()=>import("./settings.js");const s="./not-a-chunk.js";'
    assert.deepEqual(staticImports(code).sort(), [
      're.js',
      'rolldown-runtime-A.js',
      'side-effect.js',
    ])
  })
})

describe('i18nRegressions', () => {
  const en = flatKeys({ a: '1', b: { c: '2', d: '3' }, e: '4' })

  it('flags a new missing key and a new extra key', () => {
    const vi = flatKeys({ a: '1', b: { c: '2' }, z: '9' })
    const r = i18nRegressions(en, vi, { missing: ['e'] })
    assert.deepEqual(r.newMissing, ['b.d'])
    assert.deepEqual(r.newExtra, ['z'])
  })

  it('accepts exactly the baseline and notes fixed baseline keys', () => {
    const vi = flatKeys({ a: '1', b: { c: '2', d: '3' } })
    const r = i18nRegressions(en, vi, { missing: ['e', 'b.d'] })
    assert.deepEqual(r.newMissing, [])
    assert.deepEqual(r.newExtra, [])
    assert.deepEqual(r.staleBaseline, ['b.d'])
  })

  it('is hard parity when there is no baseline', () => {
    const r = i18nRegressions(en, flatKeys({ a: '1' }))
    assert.deepEqual(r.newMissing, ['b.c', 'b.d', 'e'])
  })
})

describe('translationNamespaces', () => {
  it('reads single and array literals, not variables', () => {
    const code = `
      const { t } = useTranslation('page_optimize')
      useTranslation(['page_character', 'artifact'])
      useTranslation(nss)
      useTranslation("ui")`
    assert.deepEqual(translationNamespaces(code).sort(), [
      'artifact',
      'page_character',
      'page_optimize',
      'ui',
    ])
  })
})

describe('heavyBase64', () => {
  it('catches inline assets, ignores tiny data URIs', () => {
    assert.deepEqual(
      heavyBase64(`x="data:image/png;base64,${'A'.repeat(2048)}"`),
      [2048]
    )
    assert.deepEqual(heavyBase64('x="data:image/png;base64,iVBORw0KGgo="'), [])
  })
})

describe('sameGeneratedContent', () => {
  it('passes when only CRLF vs LF differs, either direction', () => {
    const lf = Buffer.from('a\nb\n')
    const crlf = Buffer.from('a\r\nb\r\n')
    assert.equal(sameGeneratedContent(crlf, lf), true)
    assert.equal(sameGeneratedContent(lf, crlf), true)
  })
  it('fails on a one-character content difference, with or without CRLF', () => {
    assert.equal(
      sameGeneratedContent(Buffer.from('a\nb\n'), Buffer.from('a\nc\n')),
      false
    )
    assert.equal(
      sameGeneratedContent(
        Buffer.from('a\r\nb\r\n'),
        Buffer.from('a\nc\n')
      ),
      false
    )
    assert.equal(
      sameGeneratedContent(Buffer.from('a\n'), Buffer.from('a\nb\n')),
      false
    )
  })
})

describe('gzip budget', () => {
  it('keeps the M0 baseline and allows +10%', () => {
    assert.equal(GZIP_BASELINE_BYTES, 829090)
    assert.equal(GZIP_BUDGET_BYTES, 911999)
  })
})
