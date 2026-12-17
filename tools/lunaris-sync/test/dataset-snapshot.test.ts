import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadDatasetSnapshot, saveDatasetSnapshot } from '../src/domain/ingest'
import { fetchDatasetSnapshot } from '../src/lunaris'

describe('complete Lunaris dataset snapshots', () => {
  it('stores and hash-verifies char, weapon, and artifact lists/details', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'lunaris-dataset-'))
    try {
      const fakeFetch = async (url: string): Promise<unknown> => {
        if (url.endsWith('/charlist.json')) return { '10000036': { name: 'Chongyun' } }
        if (url.endsWith('/weaponlist.json')) return { '12517': { name: 'Torrents of Spring' } }
        if (url.endsWith('/artifactlist.json')) return { '15050': { name: 'Empyrean Sojourn' } }
        if (url.endsWith('/char/10000036.json')) return { passives: { p4: { params: [0.4] } } }
        if (url.endsWith('/weapon/12517.json')) return { passive: { refinements: [0.2] } }
        if (url.endsWith('/artifact/15050.json')) return { setBonuses: { '4pc': [0.3] } }
        throw new Error(`Unexpected URL: ${url}`)
      }

      const snapshot = await fetchDatasetSnapshot('7.3.50', 'en', fakeFetch)
      await saveDatasetSnapshot(snapshot, dir)

      const manifest = JSON.parse(
        await readFile(join(dir, '7.3.50', 'en', 'manifest.json'), 'utf8')
      )
      expect(Object.keys(manifest.hashes)).toHaveLength(6)
      expect(manifest.entityIds).toEqual({
        char: ['10000036'],
        weapon: ['12517'],
        artifact: ['15050'],
      })

      const reloaded = await loadDatasetSnapshot('7.3.50', 'en', dir)
      expect(reloaded.lists).toEqual(snapshot.lists)
      expect(reloaded.details).toEqual(snapshot.details)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
