import { CardThemed } from '@genshin-optimizer/common/ui'
import { ArtifactEditorSlim } from '@genshin-optimizer/gi/ui'
import DocumentScannerIcon from '@mui/icons-material/DocumentScanner'
import {
  Alert,
  Box,
  Button,
  CardContent,
  CircularProgress,
  Divider,
  Link,
  Typography,
} from '@mui/material'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link as RouterLink } from 'react-router-dom'
import type { Processed, ScanningData } from './ocr'

/**
 * M3e Scanner. The page chunk itself is light: `tesseract.js` +
 * `gi/art-scanner` live in `./ocr`, dynamically imported only when the
 * user actually picks images, so no other route (and not even opening
 * this page) downloads OCR. Scanned pieces are reviewed one by one in
 * the slim editor before anything is written to the db — OCR output is
 * never saved sight-unseen. External inventory scanners (which export
 * GOOD) are linked, not bundled.
 */
type Queue = {
  addFiles: (files: { f: File; fName: string }[]) => void
  shiftProcessed: () => Processed | undefined
  callback: (data: ScanningData) => void
}

const externalScanners = [
  {
    name: 'Inventory Kamera',
    href: 'https://github.com/taiwenlee/Inventory_Kamera/blob/master/README.md',
  },
  {
    name: 'AdeptiScanner GI',
    href: 'https://github.com/D1firehail/AdeptiScanner-GI/blob/master/README.md',
  },
  {
    name: 'Irminsul',
    href: 'https://konkers.github.io/irminsul/02-quickstart.html',
  },
  { name: 'artiscan', href: 'https://artiscan.ninjabay.org/' },
  { name: 'Enka.Network', href: 'https://enka.network/' },
] as const

export default function PageScanner() {
  const { t } = useTranslation('ui')
  const queueRef = useRef<Queue | undefined>(undefined)
  const [data, setData] = useState<ScanningData>()
  const [current, setCurrent] = useState<Processed>()
  const [editing, setEditing] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [saved, setSaved] = useState(0)

  const advance = () => {
    setEditing(false)
    setCurrent(queueRef.current?.shiftProcessed())
  }
  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return
    setError(false)
    try {
      if (!queueRef.current) {
        setLoading(true)
        const { createScanner } = await import('./ocr.js')
        const queue = (await createScanner()) as Queue
        queue.callback = (d) => {
          setData(d)
          setCurrent((c) => c ?? queue.shiftProcessed())
        }
        queueRef.current = queue
      }
      queueRef.current.addFiles(
        Array.from(files).map((f) => ({ f, fName: f.name }))
      )
    } catch (e) {
      console.error(e)
      setError(true)
    } finally {
      setLoading(false)
    }
  }

  return (
    <CardThemed sx={{ my: 1 }}>
      <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Typography variant="h6">{t('tabs.scanner')}</Typography>
        <Typography>{t('pandoScanner.intro')}</Typography>
        <Typography variant="body2" color="text.secondary">
          {t('pandoScanner.howto')}
        </Typography>
        <Box
          sx={{
            display: 'flex',
            gap: 1,
            flexWrap: 'wrap',
            alignItems: 'center',
          }}
        >
          <Button
            component="label"
            variant="contained"
            startIcon={<DocumentScannerIcon />}
            disabled={loading}
          >
            {t('pandoScanner.pick')}
            <input
              data-testid="scannerFileInput"
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                void onFiles(e.target.files)
                e.target.value = ''
              }}
            />
          </Button>
          {loading && <CircularProgress size={22} />}
          {loading && (
            <Typography variant="body2">
              {t('pandoScanner.loadingOcr')}
            </Typography>
          )}
        </Box>
        {error && <Alert severity="error">{t('pandoScanner.error')}</Alert>}
        {data && (
          <Typography variant="body2" data-testid="scannerStatus">
            {t('pandoScanner.status', {
              scanning: data.scanningNum,
              waiting: data.outstandingNum,
              done: data.processedNum + (current ? 1 : 0),
              saved,
            })}
          </Typography>
        )}
        {current && (
          <Box
            sx={{
              display: 'flex',
              gap: 2,
              flexWrap: 'wrap',
              alignItems: 'flex-start',
            }}
          >
            <Box
              component="img"
              src={current.imageURL}
              alt={current.fileName}
              sx={{ maxWidth: 320, width: '100%', borderRadius: 2 }}
            />
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <Typography variant="subtitle2">{current.fileName}</Typography>
              <Typography variant="body2">
                {t('pandoScanner.reviewHint')}
              </Typography>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button
                  data-testid="scannerReview"
                  variant="contained"
                  color="success"
                  onClick={() => setEditing(true)}
                >
                  {t('pandoScanner.review')}
                </Button>
                <Button color="secondary" onClick={advance}>
                  {t('pandoScanner.skip')}
                </Button>
              </Box>
            </Box>
          </Box>
        )}
        <Divider />
        <Typography variant="subtitle1">
          {t('pandoScanner.externalTitle')}
        </Typography>
        <Typography variant="body2">
          {t('pandoScanner.externalHint')}
        </Typography>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          {externalScanners.map(({ name, href }) => (
            <Button
              key={name}
              component={Link}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              variant="outlined"
              size="small"
            >
              {name}
            </Button>
          ))}
          <Button
            component={RouterLink}
            to="/settings"
            variant="outlined"
            size="small"
            color="info"
          >
            {t('pandoScanner.importGood')}
          </Button>
        </Box>
      </CardContent>
      <ArtifactEditorSlim
        artifactId={editing && current ? 'new' : undefined}
        scannedDraft={current?.artifact}
        onSaved={() => setSaved((n) => n + 1)}
        onClose={advance}
      />
    </CardThemed>
  )
}
