import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compileKitToPando } from './compiler/pando-compiler'
import type { ParsedKitFile } from './domain/ingest'
import { collectParsedKitFiles, validateParsedKitData } from './validate-kits'

export async function compileParsedKitsDir(
  inputDir: string,
  outputDir: string
): Promise<{
  compiled: number
  skippedNeedsReview: number
  betaAssumptions: number
  skippedNonCalc: number
  files: string[]
}> {
  return compileParsedKits([inputDir], outputDir)
}

export async function compileParsedKits(
  inputTargets: readonly string[],
  outputDir: string
): Promise<{
  compiled: number
  skippedNeedsReview: number
  betaAssumptions: number
  skippedNonCalc: number
  files: string[]
}> {
  await mkdir(outputDir, { recursive: true })
  const entries = await collectParsedKitFiles(inputTargets)

  let compiled = 0
  let skippedNeedsReview = 0
  let betaAssumptions = 0
  let skippedNonCalc = 0
  const files: string[] = []

  for (const filePath of entries) {
    const file = basename(filePath)
    const raw = await readFile(filePath, 'utf8')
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
    betaAssumptions += result.betaAssumptionCount
    skippedNonCalc += result.skippedNonCalcCount
    for (const w of result.warnings) {
      console.warn(w)
    }
    console.log(
      `[COMPILED] ${file} -> ${result.characterKey}.ts (effects=${result.compiledEffectsCount}, needsReview=${result.skippedNeedsReviewCount}, betaAssumptions=${result.betaAssumptionCount}, nonCalc=${result.skippedNonCalcCount})`
    )
  }

  return { compiled, skippedNeedsReview, betaAssumptions, skippedNonCalc, files }
}

const isCli =
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))

if (isCli) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..')
  const defaultInputDir = join(root, 'data', 'parsed-kits')
  const defaultOutputDir = join(root, 'data', 'generated-formulas')
  const args = process.argv.slice(2)
  const outputFlag = args.indexOf('--output')
  let outputDir = defaultOutputDir
  let inputTargets = args
  if (outputFlag >= 0) {
    if (!args[outputFlag + 1]) throw new Error('--output requires a directory')
    outputDir = resolve(args[outputFlag + 1])
    inputTargets = args.filter((_, i) => i !== outputFlag && i !== outputFlag + 1)
  } else if (args.length === 2 && (await stat(resolve(args[0]))).isDirectory()) {
    // Preserve the previous `inputDir outputDir` invocation.
    inputTargets = [args[0]]
    outputDir = resolve(args[1])
  }
  await compileParsedKits(
    inputTargets.length ? inputTargets : [defaultInputDir],
    outputDir
  )
}
