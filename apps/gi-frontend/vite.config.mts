// viteStaticCopy contains some `require`, so we need to have our config as .mts instead of .ts.
// https://vitejs.dev/guide/troubleshooting.html#this-package-is-esm-only

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { nxViteTsPaths } from '@nx/vite/plugins/nx-tsconfig-paths.plugin'
/// <reference types="vitest" />
import react from '@vitejs/plugin-react'
import { defineConfig, normalizePath } from 'vite'
import { viteStaticCopy } from 'vite-plugin-static-copy'
import pkg from '../../package.json' with { type: 'json' }

/**
 * Drop `material` from allStat_gen.json for this app only (~438 kB raw).
 * Nothing in gi-frontend or the libs it bundles reads `allStats.material`
 * (the only runtime reader in the repo is the legacy page-doc, which this
 * app does not include; there is no dynamic `allStats[key]` /
 * `Object.keys(allStats)` access). The generated file on disk and the
 * legacy apps/frontend build are untouched.
 */
function stripAllStatMaterial() {
  return {
    name: 'strip-allstat-material',
    enforce: 'pre' as const,
    load(id: string) {
      const file = id.split('?')[0]
      if (!file.endsWith('libs/gi/stats/src/allStat_gen.json')) return null
      const { material: _material, ...rest } = JSON.parse(
        readFileSync(file, 'utf8')
      )
      // Vite's JSON plugin still transforms this, so hand it JSON.
      return JSON.stringify(rest)
    },
  }
}

/**
 * M3e: drop emitted assets no chunk/CSS references. Barrel imports make
 * Rolldown parse the legacy artifact editor even though tree-shaking
 * removes all of its JS, and its upload screenshots (fullscreen.png
 * 7.9 MB, scanned.png) were still copied into dist. An asset whose
 * hashed file name appears in no chunk or stylesheet cannot be fetched
 * at runtime, so removing it is safe; static-copy files (locales,
 * OCR traineddata) are not bundle assets and are untouched.
 */
function dropUnreferencedAssets() {
  return {
    name: 'drop-unreferenced-assets',
    generateBundle(_options: unknown, bundle: Record<string, any>) {
      const code = Object.values(bundle)
        .map(
          (o: any) =>
            o.code ?? (o.fileName?.endsWith('.css') ? String(o.source) : '')
        )
        .join('\n')
      for (const [name, o] of Object.entries(bundle) as [string, any][])
        if (
          o.type === 'asset' &&
          !o.fileName.endsWith('.html') &&
          !o.fileName.endsWith('.css') &&
          !o.fileName.endsWith('.map') &&
          !code.includes(o.fileName.split('/').pop())
        )
          delete bundle[name]
    },
  }
}

export default defineConfig(() => ({
  base: '',
  root: __dirname,
  cacheDir: '../../node_modules/.vite/apps/gi-frontend',

  server: {
    port: 4210,
    host: 'localhost',
    fs: {
      allow: ['../..'],
    },
  },

  preview: {
    port: 4310,
    host: 'localhost',
  },

  plugins: [
    stripAllStatMaterial(),
    dropUnreferencedAssets(),
    react(),
    nxViteTsPaths(),
    viteStaticCopy({
      targets: [
        {
          src: normalizePath(
            resolve('../../libs/common/localization/assets/locales')
          ),
          dest: 'assets',
        },
        {
          src: normalizePath(
            resolve('../../libs/gi/localization/assets/locales')
          ),
          dest: 'assets',
        },
        {
          src: normalizePath(
            resolve('../../libs/gi/dm-localization/assets/locales')
          ),
          dest: 'assets',
        },
        {
          src: normalizePath(
            resolve('../../libs/gi/silly-wisher-names/assets/locales')
          ),
          dest: 'assets',
        },
        {
          // M3e Scanner OCR traineddata (fetched by tesseract only when
          // a scan starts; never part of any JS chunk). Single source of
          // truth stays the legacy assets folder.
          src: normalizePath(
            resolve('../frontend/assets/genshin_fast_09_04_21.traineddata.gz')
          ),
          dest: 'assets',
        },
      ],
      watch: {
        reloadPageOnChange: true,
      },
    }),
  ],

  define: {
    'process.env': process.env,
    __VERSION__: `"${pkg.version}"`,
  },

  worker: {
    plugins: () => [stripAllStatMaterial(), nxViteTsPaths()],
  },

  build: {
    sourcemap: true,
    outDir: '../../dist/apps/gi-frontend',
    // outDir is outside root, so Vite would otherwise keep orphaned chunks
    // from previous builds.
    emptyOutDir: true,
    // Never inline assets as base64 data URIs into JS (icons are served as
    // hashed files under assets/ and cached separately).
    assetsInlineLimit: 0,
    rolldownOptions: {
      treeshake: {
        // gi/ui modules have no import side effects (only its index pulls in
        // theme/App.scss). Without this, barrel re-exports keep unused
        // top-level `memo(...)` components (e.g. the WR BuildDisplayItem)
        // and everything they import in the bundle.
        moduleSideEffects: [
          { test: /libs\/gi\/ui\/src\/(?!index\.ts)/, sideEffects: false },
        ],
      },
    },
    reportCompressedSize: true,
    commonjsOptions: {
      transformMixedEsModules: true,
    },
  },

  test: {
    watch: false,
    globals: true,
    environment: 'jsdom',
    passWithNoTests: true,
    include: ['src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    reporters: ['default'],
    coverage: {
      reportsDirectory: '../../coverage/apps/gi-frontend',
      provider: 'v8',
    },
  },
}))
