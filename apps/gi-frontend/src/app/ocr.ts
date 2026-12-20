import { imageDataToCanvas } from '@genshin-optimizer/common/img-util'
import { ScanningQueue } from '@genshin-optimizer/gi/art-scanner'
import type { RecognizeResult } from 'tesseract.js'
import { createScheduler, createWorker } from 'tesseract.js'

/**
 * M3e OCR chunk. This module is ONLY reached through a dynamic import
 * from the Scanner page when the user picks images, so `tesseract.js`
 * and `gi/art-scanner` never ride into the shell, /optimize, or any
 * inventory page (they used to, via the legacy ArtifactEditor).
 *
 * Same engine settings as the legacy editor's ScanningUtil: 2 workers,
 * the `genshin_fast_09_04_21` traineddata served from ./assets (copied
 * by the Vite config). Like upstream, the tesseract worker/core scripts
 * themselves come from the tesseract.js CDN default, so the first scan
 * needs network; init failure is surfaced to the page instead of
 * stalling the queue.
 */
export type { Processed, ScanningData } from '@genshin-optimizer/gi/art-scanner'

export async function createScanner(): Promise<ScanningQueue> {
  const scheduler = createScheduler()
  const workers = await Promise.all(
    Array.from({ length: 2 }, () =>
      createWorker('genshin_fast_09_04_21', undefined, {
        errorHandler: console.error,
        langPath: './assets',
      })
    )
  )
  workers.forEach((w) => scheduler.addWorker(w))
  const textsFromImage = async (
    imageData: ImageData,
    options: object | undefined = undefined
  ): Promise<string[]> => {
    const canvas = imageDataToCanvas(imageData)
    const rec = (await scheduler.addJob(
      'recognize',
      canvas,
      options
    )) as RecognizeResult
    return rec.data.lines.map((line) => line.text)
  }
  return new ScanningQueue(textsFromImage, false)
}
