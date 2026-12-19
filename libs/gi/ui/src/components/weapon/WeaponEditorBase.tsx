import { useBoolState } from '@genshin-optimizer/common/react-util'
import {
  CardThemed,
  ModalWrapper,
  StarsDisplay,
} from '@genshin-optimizer/common/ui'
import { valueString } from '@genshin-optimizer/common/util'
import { weaponAsset } from '@genshin-optimizer/gi/assets'
import {
  type CharacterKey,
  type LocationCharacterKey,
  maxLevel,
  maxLevelLow,
  weaponMaxAscension,
} from '@genshin-optimizer/gi/consts'
import type { ICachedWeapon } from '@genshin-optimizer/gi/db'
import { useDatabase, useWeapon } from '@genshin-optimizer/gi/db-ui'
import {
  getCharStat,
  getWeaponStat,
  weaponHasRefinement,
} from '@genshin-optimizer/gi/stats'
import { Lock, LockOpen } from '@mui/icons-material'
import CloseIcon from '@mui/icons-material/Close'
import {
  Box,
  Button,
  ButtonGroup,
  CardContent,
  CardHeader,
  Divider,
  Grid,
  IconButton,
  ListItem,
  Typography,
} from '@mui/material'
import type { ReactNode } from 'react'
import { useCallback } from 'react'
import { resolveInfo } from '../../util/resolveInfo'
import { LocationAutocomplete } from '../character'
import { FieldDisplayList } from '../FieldDisplay'
import { RefinementDropdown } from '../RefinementDropdown'
import { WeaponLevelSelect } from './WeaponLevelSelect'
import { WeaponSelectionModal } from './WeaponSelectionModal'
import {
  WeaponDesc,
  WeaponName,
  WeaponPassiveDesc,
  WeaponPassiveName,
} from './WeaponTrans'
import { getWeaponMainSubStats } from './weaponMainSubStats'

export type WeaponStatsEditorCardProps = {
  weaponId: string
  footer?: boolean
  onClose?: () => void
  extraButtons?: JSX.Element
}

/**
 * Sheets-free weapon editor: main/sub stats come from gi/stats and the
 * passive name/description from localization. The legacy `WeaponEditor`
 * wrapper additionally injects the WR sheet document (conditional fields)
 * via `sheetDocument`; Pando UIs use this base directly so libs/gi/sheets
 * stays out of their bundle (the document never rendered there anyway:
 * it needs WR team data, which Pando pages do not provide).
 */
export function WeaponEditorBase({
  weaponId: propWeaponId,
  footer = false,
  onClose,
  extraButtons,
  sheetDocument,
}: WeaponStatsEditorCardProps & { sheetDocument?: ReactNode }) {
  const database = useDatabase()
  const weapon = useWeapon(propWeaponId)
  const {
    key,
    level = 0,
    refinement = 1,
    ascension = 0,
    lock,
    location = '',
    id,
  } = weapon ?? {}
  const weaponStat = key && getWeaponStat(key)
  const weaponType = weaponStat?.weaponType
  const weaponDispatch = useCallback(
    (newWeapon: Partial<ICachedWeapon>) => {
      database.weapons.set(propWeaponId, newWeapon)
    },
    [propWeaponId, database]
  )

  const setLocation = useCallback(
    (k: LocationCharacterKey | '') =>
      id && database.weapons.set(id, { location: k }),
    [database, id]
  )
  const filter = useCallback(
    (ck: CharacterKey) => weaponType === getCharStat(ck).weaponType,
    [weaponType]
  )

  const [showModal, onShowModal, onHideModal] = useBoolState()
  const img = key ? weaponAsset(key, ascension >= 2) : ''

  return (
    <ModalWrapper
      open={!!propWeaponId}
      onClose={onClose}
      containerProps={{ maxWidth: 'md' }}
    >
      <CardThemed bgt="light">
        <WeaponSelectionModal
          ascension={ascension}
          show={showModal}
          onHide={onHideModal}
          onSelect={(newKey) => {
            // If changing from 1* or 2* max level to a 3*+ weapon, convert the max level accordingly
            const lowStarWepAtMaxLevelChangingToHighStarWep =
              key &&
              !weaponHasRefinement(key) &&
              level === maxLevelLow &&
              weaponHasRefinement(newKey)
            weaponDispatch({
              key: newKey,
              level: lowStarWepAtMaxLevelChangingToHighStarWep
                ? maxLevel
                : level,
              ascension: lowStarWepAtMaxLevelChangingToHighStarWep
                ? weaponMaxAscension[5]
                : ascension,
            })
          }}
          // can only swap to a weapon of the same type
          weaponTypeFilter={weaponType}
        />
        <CardContent>
          {weaponStat && weapon && (
            <Grid container spacing={1.5}>
              {/* Left column */}
              <Grid
                size={{
                  xs: 12,
                  sm: 3,
                }}
              >
                <Grid container spacing={1.5}>
                  <Grid
                    size={{
                      xs: 6,
                      sm: 12,
                    }}
                  >
                    <Box sx={{ position: 'relative', display: 'flex' }}>
                      <Box
                        component="img"
                        src={img}
                        className={`grad-${weaponStat.rarity}star`}
                        sx={{
                          maxWidth: 256,
                          width: '100%',
                          height: 'auto',
                          borderRadius: 1,
                        }}
                      />
                      <IconButton
                        color="primary"
                        onClick={() =>
                          id && database.weapons.set(id, { lock: !lock })
                        }
                        sx={{
                          position: 'absolute',
                          right: 0,
                          bottom: 0,
                          zIndex: 2,
                        }}
                      >
                        {lock ? <Lock /> : <LockOpen />}
                      </IconButton>
                    </Box>
                  </Grid>
                  <Grid
                    size={{
                      xs: 6,
                      sm: 12,
                    }}
                  >
                    <Typography>
                      <small>{key && <WeaponDesc weaponKey={key} />}</small>
                    </Typography>
                  </Grid>
                </Grid>
              </Grid>
              {/* right column */}
              <Grid
                sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}
                size={{
                  xs: 12,
                  sm: 9,
                }}
              >
                <Box
                  sx={{
                    display: 'flex',
                    gap: 1,
                    flexWrap: 'wrap',
                  }}
                >
                  <ButtonGroup>
                    <Button color="info" onClick={onShowModal}>
                      {(key && <WeaponName weaponKey={key} />) ||
                        'Select a Weapon'}
                    </Button>
                    {key && weaponHasRefinement(key) && (
                      <RefinementDropdown
                        refinement={refinement}
                        setRefinement={(r) => weaponDispatch({ refinement: r })}
                      />
                    )}
                    {extraButtons}
                  </ButtonGroup>
                  {onClose && (
                    <IconButton onClick={onClose} sx={{ marginLeft: 'auto' }}>
                      <CloseIcon />
                    </IconButton>
                  )}
                </Box>
                <Box
                  sx={{
                    display: 'flex',
                    gap: 1,
                    flexWrap: 'wrap',
                  }}
                >
                  {key && (
                    <WeaponLevelSelect
                      level={level}
                      ascension={ascension}
                      setBoth={weaponDispatch}
                      useLow={!weaponHasRefinement(key)}
                    />
                  )}
                </Box>
                <StarsDisplay stars={weaponStat.rarity} />
                <Typography variant="subtitle1">
                  <strong>
                    {key && <WeaponPassiveName weaponKey={key} />}
                  </strong>
                </Typography>
                <Typography gutterBottom>
                  {key && (
                    <WeaponPassiveDesc
                      weaponKey={key}
                      refineIndex={refinement - 1}
                    />
                  )}
                </Typography>
                <Box
                  sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 1,
                  }}
                >
                  <CardThemed>
                    <CardHeader
                      title={'Main Stats'}
                      slotProps={{
                        title: { variant: 'subtitle2' },
                      }}
                    />
                    <Divider />
                    <FieldDisplayList>
                      {getWeaponMainSubStats(weapon)
                        .filter(({ value }) => !!value)
                        .map(({ path, value }) => {
                          const { name, icon, unit, fixed } = resolveInfo({
                            path,
                          })
                          return (
                            <ListItem
                              key={path}
                              sx={{
                                display: 'flex',
                                gap: 1,
                                alignItems: 'center',
                              }}
                            >
                              <Typography
                                component="div"
                                sx={{
                                  display: 'flex',
                                  gap: 1,
                                  alignItems: 'center',
                                  marginRight: 'auto',
                                }}
                              >
                                {icon}
                                {name}
                              </Typography>
                              <Typography>
                                {valueString(value, unit, fixed)}
                              </Typography>
                            </ListItem>
                          )
                        })}
                    </FieldDisplayList>
                  </CardThemed>
                  {sheetDocument}
                </Box>
              </Grid>
            </Grid>
          )}
        </CardContent>
        {footer && id && (
          <CardContent sx={{ py: 1 }}>
            <Grid container spacing={1}>
              <Grid
                sx={{
                  flexGrow: 1,
                }}
              >
                <LocationAutocomplete
                  location={location}
                  setLocation={setLocation}
                  filter={filter}
                  autoCompleteProps={{
                    getOptionDisabled: (t) => !t.key,
                    disableClearable: true,
                  }}
                />
              </Grid>
            </Grid>
          </CardContent>
        )}
      </CardThemed>
    </ModalWrapper>
  )
}
