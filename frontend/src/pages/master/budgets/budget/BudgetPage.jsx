import { useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import { useOutletContext } from 'react-router-dom';
import api from '../../../../services/api.js';
import DialogEditBudgets from '../../../../components/Dialog/dialog-budgets/DialogEditBudgets.jsx';
import DialogTransferBudget from '../../../../components/Dialog/dialog-budgets/DialogTransferBudget.jsx';
import DialogAdjustBudget from '../../../../components/Dialog/dialog-budgets/DialogAdjustBudget.jsx';
import DrawerBudgetHistory from '../../../../components/Dialog/dialog-budgets/DrawerBudgetHistory.jsx';
import DialogBudgetPeriodRecap from '../../../../components/Dialog/dialog-budgets/DialogBudgetPeriodRecap.jsx';
import DataTableBudget from '../../../../components/table/master-table/budget/DataTableBudget.jsx';
import SearchFrp from '../../../../mobile/search-mobile/SearchFrp.jsx';

// Button Vendor
import Switch from '../../../../components/forms/Switch.jsx';
import ButtonCreateBudgets from '../../../../components/button/button-budgets/ButtonCreateBudgets.jsx';
import ButtonImportBudgets from '../../../../components/button/button-budgets/ButtonImportBudgets.jsx';
import ButtonExportBudgets from '../../../../components/button/button-budgets/ButtonExportBudgets.jsx';
// import ButtonCreateBudgetType from '../../../../components/butt/dialog-budget-type/DialogEditBudgetType.jsx';

function getRowsFromResponse(response) {
  if (Array.isArray(response)) {
    return response
  }

  if (Array.isArray(response?.data)) {
    return response.data
  }

  if (Array.isArray(response?.data?.data)) {
    return response.data.data
  }

  if (Array.isArray(response?.rows)) {
    return response.rows
  }

  return []
}

const CROSS_BUDGET_ACCESS_TYPE = 'CROSS_BUDGET'

function getAuthUser(response) {
  return response?.data?.data ?? response?.data ?? response ?? {}
}

function getPrimaryItem(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return null
  }

  return items.find((item) => Number(item?.is_primary) === 1) || items[0]
}

// Divisi aktif pengguna (mengikuti konteks organisasi yang dipilih, sama seperti FRP).
function getUserDivisionId(user = {}) {
  const primaryDepartment = getPrimaryItem(user.departments)

  return (
    user.context_department_id ??
    user.department_id ??
    primaryDepartment?.department_id ??
    primaryDepartment?.id ??
    null
  )
}

const IT_DEPARTMENT_ID = 8
const IT_MANAGER_JOB_LEVEL_VALUE = 4
const FULL_ACCESS_JOB_LEVEL_VALUE = 6

// Kolom action (Edit/Transfer/Adjust/History) dan switch status hanya untuk
// Manager IT (department_id 8 + job_level_value 4) atau Direksi (job_level_value 6).
function canManageBudgetActions(user = {}) {
  const jobLevelValue = Number(user?.job_level_value ?? user?.jobLevelValue)

  if (jobLevelValue === FULL_ACCESS_JOB_LEVEL_VALUE) {
    return true
  }

  if (jobLevelValue !== IT_MANAGER_JOB_LEVEL_VALUE) {
    return false
  }

  const departmentIds = [
    user?.department_id,
    user?.context_department_id,
    getUserDivisionId(user),
  ]

  return departmentIds.some((id) => Number(id) === IT_DEPARTMENT_ID)
}

// Departemen dengan aturan CROSS_BUDGET aktif (modul apa pun) boleh melihat semua budget.
function hasAnyCrossBudgetRule(divisionId, rules = []) {
  if (divisionId === null || divisionId === undefined || divisionId === '') {
    return false
  }

  return rules.some(
    (rule) =>
      Number(rule?.is_active ?? 1) !== 0 &&
      String(rule?.access_type ?? CROSS_BUDGET_ACCESS_TYPE).trim().toUpperCase() ===
        CROSS_BUDGET_ACCESS_TYPE &&
      String(rule?.department_id) === String(divisionId),
  )
}

function getVendorFromResponse(response) {
  const candidates = [
    response?.data?.data,
    response?.data,
    response,
  ]

  return candidates.find(
    (candidate) =>
      candidate &&
      typeof candidate === 'object' &&
      !Array.isArray(candidate) &&
      ('id' in candidate || 'is_active' in candidate),
  ) ?? null
}

function updateVendorStatus(budgets, budgetsId, isActive, updatedBudgetType) {
  return budgets.map((budgets) => {
    if (String(budgets?.id) !== String(budgetsId)) {
      return budgets
    }

    return {
      ...budgets,
      ...(updatedBudgetType ?? {}),
      is_active: updatedBudgetType?.is_active ?? isActive,
    }
  })
}

function updateVendorRecord(budgets, budgetsId, updatedBudgetType) {
  return budgets.map((budgets) =>
    String(budgets?.id) === String(budgetsId)
      ? {
          ...budgets,
          ...updatedBudgetType,
        }
      : budgets,
  )
}

function BudgetsPage(props) {
  const outletContext = useOutletContext() ?? {}
  const activePage = props.activePage ?? outletContext.activePage
  const searchQuery = props.searchQuery ?? outletContext.searchQuery ?? ''
  const baseSearchProps = props.searchProps ?? outletContext.searchProps
  const searchProps = baseSearchProps
    ? {
        ...baseSearchProps,
        placeholder: 'Cari nama, kode budget, company, departemen...',
        ariaLabel: 'Cari budget',
      }
    : undefined
  const pageTitle = activePage?.title ?? 'Budget'
  const pageEyebrow = activePage?.eyebrow ?? 'Master Data'
  const [budgets, setBudgetType] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [updatingStatusIds, setUpdatingStatusIds] = useState(() => new Set())
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)
  const [selectedBudgetType, setSelectedBudgetType] = useState(null)
  const [transferSource, setTransferSource] = useState(null)
  const [adjustTarget, setAdjustTarget] = useState(null)
  const [successMessage, setSuccessMessage] = useState('')
  const [exportError, setExportError] = useState('')
  const [historyBudget, setHistoryBudget] = useState(null)
  const [isHistoryOpen, setIsHistoryOpen] = useState(false)
  const [periodRecapBudget, setPeriodRecapBudget] = useState(null)
  // null = masih memuat; { all: true } = cross budget; { departmentId } = hanya divisi sendiri.
  const [budgetScope, setBudgetScope] = useState(null)
  const [canManageBudget, setCanManageBudget] = useState(false)
  const scopeErrorMessage = !budgetScope
    ? ''
    : budgetScope.error ||
      (!budgetScope.all && !budgetScope.departmentId
        ? 'Divisi Anda tidak ditemukan, data budget tidak dapat ditampilkan.'
        : '')

  useEffect(() => {
    const controller = new AbortController()

    async function loadBudgetScope() {
      try {
        const [authResponse, rulesResponse] = await Promise.all([
          api.auth.me({ signal: controller.signal }),
          api.budgetAccessRules.list(
            {
              page: 1,
              limit: 200,
              access_type: CROSS_BUDGET_ACCESS_TYPE,
              is_active: 1,
            },
            { signal: controller.signal },
          ),
        ])

        if (controller.signal.aborted) {
          return
        }

        const authUser = getAuthUser(authResponse)
        const divisionId = getUserDivisionId(authUser)

        setCanManageBudget(canManageBudgetActions(authUser))
        setBudgetScope(
          hasAnyCrossBudgetRule(divisionId, getRowsFromResponse(rulesResponse))
            ? { all: true }
            : { departmentId: divisionId },
        )
      } catch (error) {
        if (controller.signal.aborted) {
          return
        }

        setBudgetScope({ error: error.message || 'Gagal memuat hak akses budget.' })
      }
    }

    loadBudgetScope()

    return () => controller.abort()
  }, [])

  useEffect(() => {
    // Jangan memuat budget sebelum cakupan divisi diketahui (atau bila gagal diketahui).
    if (!budgetScope || scopeErrorMessage) {
      return undefined
    }

    const controller = new AbortController()

    async function loadVendors() {
      setIsLoading(true)
      setErrorMessage('')

      try {
        const response = await api.budgets.list(
          {
            page: 1,
            limit: 100,
            q: searchQuery,
            department_id: budgetScope.all ? undefined : budgetScope.departmentId,
          },
          {
            signal: controller.signal,
          },
        )

        if (!controller.signal.aborted) {
          setBudgetType(getRowsFromResponse(response))
        }
      } catch (error) {
        if (controller.signal.aborted) {
          return
        }

        setBudgetType([])
        setErrorMessage(error.message || 'Gagal memuat data Budget Type.')
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }

    loadVendors()

    return () => controller.abort()
  }, [searchQuery, reloadToken, budgetScope, scopeErrorMessage])

  const handleVendorCreated = () => {
    setReloadToken((currentValue) => currentValue + 1)
  }

  const handleTransferCompleted = () => {
    setTransferSource(null)
    setSuccessMessage('Transfer budget berhasil.')
    setReloadToken((currentValue) => currentValue + 1)
  }

  const handleAdjustCompleted = ({ operation } = {}) => {
    const budgetCode = adjustTarget?.budget_code
    setAdjustTarget(null)
    setSuccessMessage(
      `${operation === 'DECREASE' ? 'Pengurangan' : 'Penambahan'} budget${budgetCode ? ` ${budgetCode}` : ''} berhasil.`,
    )
    setReloadToken((currentValue) => currentValue + 1)
  }

  const handleImportCompleted = ({ applied = 0, skipped = 0 } = {}) => {
    setSuccessMessage(
      `Import budget berhasil: ${applied} data ditambahkan${skipped ? `, ${skipped} dilewati` : ''}.`,
    )
    setReloadToken((currentValue) => currentValue + 1)
  }

  const openBudgetHistory = (budget) => {
    if (budget?.id === undefined || budget?.id === null) {
      return
    }

    setHistoryBudget(budget)
    setIsHistoryOpen(true)
  }

  const openEditDialog = (budgets) => {
    setSelectedBudgetType(budgets)
    setIsEditDialogOpen(true)
  }

  const closeEditDialog = () => {
    setIsEditDialogOpen(false)
    setSelectedBudgetType(null)
  }

  const handleVendorUpdated = async (response) => {
    const updatedVendor = getVendorFromResponse(response)

    if (updatedVendor?.id !== undefined && updatedVendor?.id !== null) {
      setBudgetType((currentVendors) =>
        updateVendorRecord(currentVendors, updatedVendor.id, updatedVendor),
      )
    } else if (selectedBudgetType?.id !== undefined && selectedBudgetType?.id !== null) {
      setReloadToken((currentValue) => currentValue + 1)
    }

    closeEditDialog()
  }

  const handleVendorStatusChange = async (budgets, nextIsActive) => {
    const budgetsId = budgets?.id

    if (budgetsId === undefined || budgetsId === null) {
      return
    }

    const budgetsIdKey = String(budgetsId)
    const normalizedIsActive = nextIsActive ? 1 : 0

    setErrorMessage('')
    setUpdatingStatusIds((currentIds) => new Set(currentIds).add(budgetsIdKey))
    setBudgetType((currentVendors) =>
      updateVendorStatus(currentVendors, budgetsId, normalizedIsActive),
    )

    try {
      const response = await api.budgets.updateStatus(budgetsId, normalizedIsActive)
      const updatedVendor = getVendorFromResponse(response)

      if (updatedVendor) {
        setBudgetType((currentVendors) =>
          updateVendorStatus(currentVendors, budgetsId, normalizedIsActive, updatedVendor),
        )
      }
    } catch (error) {
      setBudgetType((currentVendors) =>
        currentVendors.map((currentVendor) =>
          String(currentVendor?.id) === budgetsIdKey ? budgets : currentVendor,
        ),
      )
      setErrorMessage(error.message || 'Gagal memperbarui status Budget Type.')
    } finally {
      setUpdatingStatusIds((currentIds) => {
        const nextIds = new Set(currentIds)
        nextIds.delete(budgetsIdKey)

        return nextIds
      })
    }
  }

  const emptyMessage = scopeErrorMessage
    ? scopeErrorMessage
    : isLoading || !budgetScope
    ? 'Memuat data Budget Type...'
    : errorMessage ||(searchQuery ? 'Data tidak ditemukan. Coba pakai kata kunci lain.' : 'Belum ada data.')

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
          <ButtonImportBudgets
            onClick={() => setSuccessMessage('')}
            onImported={handleImportCompleted}
          />
          <ButtonExportBudgets
            onClick={() => {
              setSuccessMessage('')
              setExportError('')
            }}
            onExported={() => setSuccessMessage('Data budget berhasil diunduh.')}
            onError={(error) => setExportError(error.message || 'Gagal mengunduh data budget.')}
          />
          <ButtonCreateBudgets
            dialogProps={{
              onCreated: handleVendorCreated,
            }}
          >
            Create
          </ButtonCreateBudgets>
        </div>
      </div>

      {successMessage && (
        <Alert severity="success" role="status" onClose={() => setSuccessMessage('')}>
          {successMessage}
        </Alert>
      )}

      {exportError && (
        <Alert severity="error" role="alert" onClose={() => setExportError('')}>
          {exportError}
        </Alert>
      )}

      <DataTableBudget
        rows={scopeErrorMessage ? [] : budgets}
        tableLabel={`${pageTitle} table`}
        emptyMessage={emptyMessage}
        SwitchComponent={Switch}
        onEdit={canManageBudget ? openEditDialog : undefined}
        onTransfer={
          canManageBudget
            ? (budget) => {
                setSuccessMessage('')
                setTransferSource(budget)
              }
            : undefined
        }
        onAdjust={
          canManageBudget
            ? (budget) => {
                setSuccessMessage('')
                setAdjustTarget(budget)
              }
            : undefined
        }
        onHistory={canManageBudget ? openBudgetHistory : undefined}
        onPeriodRecap={canManageBudget ? setPeriodRecapBudget : undefined}
        isStatusUpdating={(vendor) => updatingStatusIds.has(String(vendor?.id))}
        onStatusChange={canManageBudget ? handleVendorStatusChange : undefined}
      />

      <DialogEditBudgets
        key={selectedBudgetType?.id ?? 'budget-edit-dialog'}
        isOpen={isEditDialogOpen}
        title={`Edit ${selectedBudgetType?.project_name ?? 'Budget'}`}
        budgetType={selectedBudgetType}
        onClose={closeEditDialog}
        onUpdated={handleVendorUpdated}
      />

      {transferSource && (
        <DialogTransferBudget
          source={transferSource}
          onClose={() => {
            setTransferSource(null)
            // Muat ulang agar saldo di tabel tidak basi setelah transfer gagal/dibatalkan.
            setReloadToken((currentValue) => currentValue + 1)
          }}
          onTransferred={handleTransferCompleted}
        />
      )}

      {adjustTarget && (
        <DialogAdjustBudget
          key={adjustTarget.id}
          budget={adjustTarget}
          onClose={() => {
            setAdjustTarget(null)
            // Muat ulang agar saldo di tabel tidak basi setelah adjustment gagal/dibatalkan.
            setReloadToken((currentValue) => currentValue + 1)
          }}
          onAdjusted={handleAdjustCompleted}
        />
      )}

      {periodRecapBudget && (
        <DialogBudgetPeriodRecap
          key={periodRecapBudget.id}
          budget={periodRecapBudget}
          onClose={() => setPeriodRecapBudget(null)}
        />
      )}

      <DrawerBudgetHistory
        key={historyBudget?.id ?? 'budget-history-drawer'}
        isOpen={isHistoryOpen}
        budget={historyBudget}
        budgetRows={budgets}
        onClose={() => setIsHistoryOpen(false)}
      />
    </section>

  )
}

export default BudgetsPage
