import { SandboxStorage } from '@genshin-optimizer/common/database'
import { useDataManagerValues } from '@genshin-optimizer/common/database-ui'
import { LocalStorageUsageCard } from '@genshin-optimizer/common/react-util'
import { CardThemed, useTitle } from '@genshin-optimizer/common/ui'
import { ArtCharDatabase } from '@genshin-optimizer/gi/db'
import { DatabaseContext } from '@genshin-optimizer/gi/db-ui'
import { DatabaseCard } from '@genshin-optimizer/gi/ui'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import {
  Alert,
  Box,
  Button,
  CardContent,
  Divider,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import { useContext, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * M3a settings. Database slots/stats/import-export are the shared
 * `DatabaseCard` (4 slots in `gi/db`: rename, swap to current, delete
 * with confirm, GOOD file + pasted JSON import with merge summary,
 * download/copy export) — already sheets-free. This page adds what
 * Pando was missing: language (vi/en/chs, the maintained locales),
 * the Pando slice summary, bulk beta7350, and slot duplication.
 * No new persisted field, so old saves / GOOD round-trip are untouched.
 */
const languages = [
  { code: 'vi', label: 'Tiếng Việt' },
  { code: 'en', label: 'English' },
  { code: 'chs', label: '简体中文' },
] as const

export default function PageSettings() {
  const { t, i18n } = useTranslation('settings')
  useTitle(useMemo(() => t('title'), [t]))
  const current = i18n.languages[0]
  return (
    <CardThemed sx={{ my: 1 }}>
      <CardContent sx={{ py: 1 }}>
        <Typography variant="subtitle1">{t('title')}</Typography>
      </CardContent>
      <Divider />
      <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              {t('language')}
            </Typography>
            <ToggleButtonGroup
              exclusive
              value={languages.some((l) => l.code === current) ? current : null}
              onChange={(_, lang) => lang && i18n.changeLanguage(lang)}
              aria-label={t('language')}
            >
              {languages.map(({ code, label }) => (
                <ToggleButton key={code} value={code}>
                  {label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Box>
          <Box sx={{ flexGrow: 1, minWidth: 260 }}>
            <LocalStorageUsageCard />
          </Box>
        </Box>
        <PandoCard />
        <DatabaseCard />
      </CardContent>
    </CardThemed>
  )
}

function PandoCard() {
  const { t } = useTranslation('settings')
  const { database, databases, setDatabase } = useContext(DatabaseContext)
  const teams = useDataManagerValues(database.pandoTeams)
  const configs = useDataManagerValues(database.pandoOptConfigs)
  const lists = useDataManagerValues(database.pandoGeneratedBuildList)
  const [message, setMessage] = useState('')
  const betaOn = teams.filter((team) => team.beta7350).length
  const setAllBeta = (beta7350: boolean) => {
    for (const key of database.pandoTeams.keys)
      database.pandoTeams.set(key, { beta7350 })
  }
  const duplicate = () => {
    const index = databases.findIndex(
      (db) =>
        db !== database &&
        !db.chars.values.length &&
        !db.arts.values.length &&
        !db.weapons.values.length &&
        !db.teams.values.length &&
        !db.pandoTeams.values.length
    )
    if (index < 0) return setMessage(t('pando.noEmptySlot'))
    // Same sandbox-copy path as GOOD upload: every slice (GOOD + Pando)
    // is re-validated by the target database constructors.
    const storage = new SandboxStorage()
    storage.copyFrom(database.storage)
    const copy = new ArtCharDatabase(databases[index].dbIndex, storage)
    copy.dbMeta.set({ name: `${database.dbMeta.get().name} (2)` })
    copy.swapStorage(databases[index])
    setDatabase(index, copy)
    copy.toExtraLocalDB()
    setMessage(t('pando.duplicated', { slot: databases[index].dbIndex }))
  }
  return (
    <CardThemed bgt="light">
      <CardContent sx={{ py: 1 }}>
        <Typography variant="subtitle1">{t('pando.title')}</Typography>
      </CardContent>
      <Divider />
      <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
          <Typography>
            {t('pando.teams')} <strong>{teams.length}</strong>
          </Typography>
          <Typography>
            {t('pando.optConfigs')} <strong>{configs.length}</strong>
          </Typography>
          <Typography>
            {t('pando.buildLists')} <strong>{lists.length}</strong>
          </Typography>
          <Typography>
            {t('pando.betaOn')}{' '}
            <strong>
              {betaOn}/{teams.length}
            </strong>
          </Typography>
        </Box>
        <Typography variant="body2">
          {teams.length ? t('pando.betaNote') : t('pando.noTeams')}
        </Typography>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Button
            color="info"
            disabled={!teams.length || betaOn === teams.length}
            onClick={() => setAllBeta(true)}
          >
            {t('pando.allBeta')}
          </Button>
          <Button
            color="secondary"
            disabled={!teams.length || !betaOn}
            onClick={() => setAllBeta(false)}
          >
            {t('pando.allOfficial')}
          </Button>
          <Button
            color="success"
            startIcon={<ContentCopyIcon />}
            onClick={duplicate}
            title={t('pando.duplicateHint')}
          >
            {t('pando.duplicate')}
          </Button>
        </Box>
        {message && <Alert severity="info">{message}</Alert>}
        <Alert severity="warning">{t('pando.warning')}</Alert>
      </CardContent>
    </CardThemed>
  )
}
