export type SourceLocale = 'en' | 'chs'
export type ExtractionMethod =
  | 'raw-snapshot'
  | 'path-table'
  | 'manual-fixture'
  | 'unclassified'
export type ClassificationStatus =
  | 'verified-mechanic'
  | 'descriptive-only'
  | 'unresolved'
  | 'conflicting'
export type ConfidenceLevel = 'high' | 'medium' | 'low'
export type ReviewStatus = 'approved' | 'pending' | 'flagged'

/** Immutable provenance record linking a domain object back to upstream text/path. */
export interface SourceEvidence {
  readonly sourceEntity: string
  readonly version: string
  readonly locale: SourceLocale
  readonly path: string
  readonly rawText: string
  readonly extractionMethod: ExtractionMethod
  readonly classification: ClassificationStatus
  readonly confidence: ConfidenceLevel
  readonly reviewStatus: ReviewStatus
}

export function createSourceEvidence(input: SourceEvidence): SourceEvidence {
  return Object.freeze({ ...input })
}
