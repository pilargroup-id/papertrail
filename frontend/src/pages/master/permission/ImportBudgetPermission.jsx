import { useCallback, useEffect, useMemo, useState } from 'react'
import Alert from '@mui/material/Alert'
import { useOutletContext } from 'react-router-dom'

import api from '../../../services/api.js'
import Switch from '../../../components/forms/Switch.jsx'
import SearchFrp from '../../../mobile/search-mobile/SearchFrp.jsx'
import DataTableImportBudgetPermission from '../../../components/table/master-table/permission-modules/DataTableImportBudgetPermission.jsx'
import DialogGrantImportBudget from '../../../components/Dialog/dialog-permission-modules/DialogGrantImportBudget.jsx'
import { getRowsFromResponse } from '../../../components/Dialog/dialog-permission-modules/permissionModuleFormUtils.js'

function matchesSearch(importUser, searchQuery) {
  const normalizedQuery = searchQuery.trim().toLowerCase()

  return [importUser?.name_snapshot, importUser?.username_snapshot, importUser?.user_id].some(
    (value) => String(value ?? '').toLowerCase().includes(normalizedQuery),
  )
}

function ImportBudgetPermission() {
  const { activePage, currentUser, isAuthLoading, searchProps: baseSearchProps, searchQuery = '' } =
    useOutletContext() ?? {}
  const pageTitle = activePage?.title ?? 'Budget Import Permission'
  const pageEyebrow = activePage?.eyebrow ?? 'Permission Management'
  const searchProps = baseSearchProps
    ? {
        ...baseSearchProps,
        placeholder: 'Cari nama, username, user ID...',
        ariaLabel: 'Cari user import budget',
      }
    : undefined

  const [importUsers, setImportUsers] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [statusError, setStatusError] = useState('')
  const [updatingUserIds, setUpdatingUserIds] = useState(() => new Set())
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)

  // currentUser ikut memicu muat ulang karena hak akses mengikuti departemen yang sedang aktif.
  useEffect(() => {
    if (isAuthLoading) {
      return undefined
    }

    const controller = new AbortController()

    async function loadImportUsers() {
      setIsLoading(true)
      setLoadError('')

      try {
        const response = await api.budgetImportUsers.list({ signal: controller.signal })

        if (!controller.signal.aborted) {
          setImportUsers(getRowsFromResponse(response))
        }
      } catch (error) {
        if (controller.signal.aborted) {
          return
        }

        setImportUsers([])
        setLoadError(
          error.status === 403
            ? 'Hanya user IT yang dapat mengelola akses import budget.'
            : error.message || 'Gagal memuat data akses import budget.',
        )
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }

    loadImportUsers()

    return () => controller.abort()
  }, [currentUser, isAuthLoading, reloadToken])

  const reload = () => setReloadToken((currentValue) => currentValue + 1)
  const closeDialog = useCallback(() => setIsDialogOpen(false), [])

  const handleGranted = () => {
    closeDialog()
    reload()
  }

  const handleStatusChange = async (importUser, isActive) => {
    const userId = importUser.user_id

    setStatusError('')
    setUpdatingUserIds((currentIds) => new Set(currentIds).add(userId))

    try {
      // Backend menimpa snapshot dengan isi payload, jadi username dan nama harus ikut dikirim.
      await api.budgetImportUsers.set({
        user_id: userId,
        username: importUser.username_snapshot,
        name: importUser.name_snapshot,
        is_active: isActive,
      })
      setImportUsers((currentUsers) =>
        currentUsers.map((user) =>
          user.user_id === userId ? { ...user, is_active: isActive } : user,
        ),
      )
      reload()
    } catch (error) {
      setStatusError(error.message || 'Gagal memperbarui akses import budget.')
    } finally {
      setUpdatingUserIds((currentIds) => {
        const nextIds = new Set(currentIds)
        nextIds.delete(userId)

        return nextIds
      })
    }
  }

  // Endpoint tidak menerima parameter pencarian, jadi penyaringan dilakukan di sini.
  const visibleUsers = useMemo(
    () => importUsers.filter((importUser) => matchesSearch(importUser, searchQuery)),
    [importUsers, searchQuery],
  )
  const activeUserIds = useMemo(
    () =>
      new Set(
        importUsers
          .filter((importUser) => Number(importUser.is_active) === 1)
          .map((importUser) => String(importUser.user_id)),
      ),
    [importUsers],
  )

  const emptyMessage = isLoading
    ? 'Memuat data akses import budget...'
    : loadError ||
      (searchQuery
        ? 'Data tidak ditemukan. Coba pakai kata kunci lain.'
        : 'Belum ada user yang diberi akses import budget.')

  return (
    <section
      className="dashboard-panel users-table-card parents-table-card"
      aria-label={pageTitle}
    >
      <div className="users-table-card__header">
        <div>
          <p className="dashboard-panel__eyebrow">{pageEyebrow}</p>
          <h1 className="dashboard-panel__title">{pageTitle}</h1>
        </div>

        <div className="users-table-card__actions frp-page__desktop-actions">
          <SearchFrp searchProps={searchProps} variant="desktop" />
          <button
            type="button"
            className="dashboard-popup__button dashboard-popup__button--primary"
            style={{ borderRadius: 8 }}
            aria-haspopup="dialog"
            aria-expanded={isDialogOpen}
            disabled={isLoading || Boolean(loadError)}
            onClick={() => setIsDialogOpen(true)}
          >
            Tambah User
          </button>
        </div>
      </div>

      <SearchFrp searchProps={searchProps} />

      {statusError && (
        <Alert severity="error" onClose={() => setStatusError('')}>
          {statusError}
        </Alert>
      )}

      <DataTableImportBudgetPermission
        rows={visibleUsers}
        tableLabel={`${pageTitle} table`}
        emptyMessage={emptyMessage}
        SwitchComponent={Switch}
        isStatusUpdating={(importUser) => updatingUserIds.has(importUser.user_id)}
        onStatusChange={handleStatusChange}
      />

      {isDialogOpen && (
        <DialogGrantImportBudget
          activeUserIds={activeUserIds}
          onClose={closeDialog}
          onGranted={handleGranted}
        />
      )}
    </section>
  )
}

export default ImportBudgetPermission
