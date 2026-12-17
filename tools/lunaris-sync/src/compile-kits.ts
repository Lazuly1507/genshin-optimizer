import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compileKitToPando } from './compiler/pando-compiler'
import type { ParsedKitFile } from './domain/ingest'
import { validateParsedKitData } from './validate-kits'

export async function compileParsedKitsDir(
  inputDir: string,
  outputDir: string
): Promise<{ compiled: number; skippedNeedsReview: number; files: string[] }> {
  await mkdir(outputDir, { recursive: true })
  const entries = (await readdir(inputDir))
    .filter((f) => f.endsWith('.json'))
    .sort()

  let compiled = 0
  let skippedNeedsReview = 0
  const files: string[] = []

  for (const file of entries) {
    const raw = await readFile(join(inputDir, file), 'utf8')
    const data = JSON.parse(raw) as ParsedKitFile
    const validation = validateParsedKitData(file, data)
    if (validation.schemaErrors.length > 0) {
      throw new Error(
        `Schema errors in ${file}: ${validation.schemaErrors.join('; ')}`
      )
    }

    const result = compileKitToPando(data)
    const outFile = join(outputDir, `${result.characterKey}.ts`)
    await writeFile(outFile, result.code, 'utf8')
    files.push(outFile)
    compiled += result.compiledEffectsCount
    skippedNeedsReview += result.skippedNeedsReviewCount
    for (const w of result.warnings) {
      console.warn(w)
    }
    console.log(
      `[COMPILED] ${file} -> ${result.characterKey}.ts (effects=${result.compiledEffectsCount}, needsReview=${result.skippedNeedsReviewCount})`
    )
  }

  return { compiled, skippedNeedsReview, files }
}

const isCli =
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))

if (isCli) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..')
  const inputDir = process.argv[2]
    ? resolve(process.argv[2])
    : join(root, 'data', 'parsed-kits')
  const outputDir = process.argv[3]
    ? resolve(process.argv[3])
    : join(root, 'data', 'generated-formulas')
  await compileParsedKitsDir(inputDir, outputDir)
}
