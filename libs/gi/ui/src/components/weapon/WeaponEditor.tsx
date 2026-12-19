import { CharacterContext, useWeapon } from '@genshin-optimizer/gi/db-ui'
import { getWeaponSheet } from '@genshin-optimizer/gi/sheets'
import { useContext } from 'react'
import { DataContext } from '../../context'
import { useTeamData } from '../../hooks'
import { DocumentDisplay } from '../DocumentDisplay'
import type { WeaponStatsEditorCardProps } from './WeaponEditorBase'
import { WeaponEditorBase } from './WeaponEditorBase'

/**
 * Legacy (WR) weapon editor: the sheets-free `WeaponEditorBase` plus the
 * WR sheet document (passive conditional fields) computed from team data.
 * Pando UIs should use `WeaponEditorBase` directly to keep libs/gi/sheets
 * out of their bundle.
 */
export function WeaponEditor(props: WeaponStatsEditorCardProps) {
  const { teamData } = useContext(DataContext)
  const { character } = useContext(CharacterContext)
  const weapon = useWeapon(props.weaponId)
  const weaponSheet = weapon?.key && getWeaponSheet(weapon.key)
  const newTeamData = useTeamData(0, undefined, weapon)
  const newData = character && newTeamData?.[character.key]?.target
  return (
    <WeaponEditorBase
      {...props}
      sheetDocument={
        newData && weaponSheet?.document ? (
          <DataContext.Provider value={{ data: newData, teamData }}>
            <DocumentDisplay sections={weaponSheet.document} />
          </DataContext.Provider>
        ) : undefined
      }
    />
  )
}
