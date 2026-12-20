import type { CardBackgroundColor } from '@genshin-optimizer/common/ui'
import { CardThemed } from '@genshin-optimizer/common/ui'
import { evalIfFunc } from '@genshin-optimizer/common/util'
import { CalcContext, TagContext } from '@genshin-optimizer/game-opt/formula-ui'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp'
import type { SxProps, Theme, TypographyOwnProps } from '@mui/material'
import { Box, Button, Typography } from '@mui/material'
import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import type { Document, FieldsDocument, TextDocument } from '../types'
import { ConditionalsDisplay } from './ConditionalDisplay'
import { FieldsDisplay } from './FieldDisplay'
import { HeaderDisplay } from './HeaderDisplay'

const DocumentGroupContext = createContext(false)

function useInDocumentGroup() {
  return useContext(DocumentGroupContext)
}

/** Enables grouped document layout inside a caller-provided card surface. */
export function DocumentGroupProvider({ children }: { children: ReactNode }) {
  return (
    <DocumentGroupContext.Provider value={true}>
      {children}
    </DocumentGroupContext.Provider>
  )
}

/** Card wrapper for multiple {@link DocumentContent} siblings sharing one surface. */
export function DocumentGroup({
  children,
  bgt = 'normal',
  sx,
}: {
  children: ReactNode
  bgt?: CardBackgroundColor
  sx?: SxProps<Theme>
}) {
  return (
    <DocumentGroupProvider>
      <CardThemed bgt={bgt} sx={sx}>
        {children}
      </CardThemed>
    </DocumentGroupProvider>
  )
}

export function DocumentContent({
  document,
  bgt = 'normal',
  collapse = false,
  typoVariant = 'body1',
}: {
  document: Document
  bgt?: CardBackgroundColor
  collapse?: boolean
  typoVariant?: TypographyOwnProps['variant']
}) {
  switch (document.type) {
    case 'fields':
      return <FieldsSectionContent fieldsDocument={document} bgt={bgt} />
    case 'text':
      return collapse ? (
        <TextSectionDisplayCollapse
          textDocument={document}
          typoVariant={typoVariant}
        />
      ) : (
        <TextSectionDisplay textDocument={document} typoVariant={typoVariant} />
      )
    case 'conditional':
      return (
        <ConditionalsDisplay conditional={document.conditional} bgt={bgt} />
      )
    default:
      return null
  }
}

export function DocumentDisplay({
  document,
  bgt = 'normal',
  collapse = false,
  typoVariant = 'body1',
}: {
  document: Document
  bgt?: CardBackgroundColor
  collapse?: boolean
  typoVariant?: TypographyOwnProps['variant']
}) {
  const content = (
    <DocumentContent
      document={document}
      bgt={bgt}
      collapse={collapse}
      typoVariant={typoVariant}
    />
  )
  if (document.type === 'fields') {
    return <CardThemed bgt={bgt}>{content}</CardThemed>
  }
  return content
}

function FieldsSectionContent({
  fieldsDocument,
  bgt = 'normal',
}: {
  fieldsDocument: FieldsDocument
  bgt?: CardBackgroundColor
}) {
  return (
    <>
      {fieldsDocument.header && (
        <HeaderDisplay
          header={fieldsDocument.header}
          hideDivider={fieldsDocument.fields.length === 0}
        />
      )}
      <FieldsDisplay bgt={bgt} fields={fieldsDocument.fields} />
    </>
  )
}

function TextSectionDisplay({
  textDocument,
  typoVariant,
  clampLines,
  bodyRef,
}: {
  textDocument: TextDocument
  typoVariant?: TypographyOwnProps['variant']
  /** Collapsed preview: whole lines only, cut by line-clamp (no fade). */
  clampLines?: number
  bodyRef?: RefObject<HTMLDivElement>
}) {
  const calculator = useContext(CalcContext)
  const tag = useContext(TagContext)
  const grouped = useInDocumentGroup()
  if (!calculator) return null
  const body = evalIfFunc(textDocument.text, calculator.withTag(tag))
  const hasBody = body !== null && body !== undefined && body !== false
  return (
    <>
      {textDocument.header && (
        <HeaderDisplay
          header={textDocument.header}
          hideDivider={!hasBody}
          compact={grouped}
        />
      )}
      {hasBody && (
        <Typography
          component="div"
          variant={typoVariant}
          ref={bodyRef}
          sx={{
            px: 2,
            pb: grouped ? 1 : 2,
            pt: textDocument.header ? 0 : 2,
            ...(clampLines
              ? {
                  display: '-webkit-box',
                  WebkitBoxOrient: 'vertical',
                  WebkitLineClamp: clampLines,
                  overflow: 'hidden',
                  // Padding inside the clamp box lets half of the next
                  // line peek out under the ellipsis (seen in DOM QA).
                  pb: 0,
                }
              : {}),
          }}
        >
          {body}
        </Typography>
      )}
    </>
  )
}

function TextSectionDisplayCollapse({
  textDocument,
  typoVariant,
}: {
  textDocument: TextDocument
  typoVariant?: TypographyOwnProps['variant']
}) {
  const [expanded, setExpanded] = useState(false)
  const [overflowing, setOverflowing] = useState(false)
  const bodyRef = useRef<HTMLDivElement>(null)
  // Only offer the toggle when the clamped preview really hides text;
  // re-measure on width changes (slot count / breakpoint reflow).
  useLayoutEffect(() => {
    const el = bodyRef.current
    if (!el || expanded) return
    const measure = () => setOverflowing(el.scrollHeight > el.clientHeight + 1)
    measure()
    // jsdom has no ResizeObserver; the one measurement above still stands.
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [expanded, textDocument])
  return (
    <Box>
      {/* M1.6b: no fade mask at all. The old Collapse+mask cut a line in
          half and ghosted the description behind the slider below it;
          the preview is now whole lines via line-clamp, with a real
          in-flow chevron button instead of an overlaid icon. */}
      <TextSectionDisplay
        textDocument={textDocument}
        typoVariant={typoVariant}
        clampLines={expanded ? undefined : 3}
        bodyRef={bodyRef}
      />
      {(overflowing || expanded) && (
        <Button
          fullWidth
          size="small"
          color="inherit"
          aria-expanded={expanded}
          onClick={() => setExpanded((e) => !e)}
          sx={{ minHeight: 28, py: 0, color: 'text.secondary' }}
        >
          {expanded ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
        </Button>
      )}
    </Box>
  )
}
