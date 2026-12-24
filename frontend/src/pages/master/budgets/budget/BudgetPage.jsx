import { useEffect, useMemo, useState } from 'react';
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
import ButtonFilterFrp from '../../../../components/button/button-frp/ButtonFilterFrp.jsx';
import BudgetFilter from './BudgetFilter.jsx';
import {
  BUDGET_STATUS_ACTIVE,
  BUDGET_STATUS_ALL,
  BUDGET_STATUS_INACTIVE,
  initialBudgetFilters,
} from './budgetFilterConstants.js';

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
const BUDGET_MODULE_CODE = 'MASTER_BUDGET'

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

function normalizeFilterValue(value) {
  return String(value ?? '').trim().toLowerCase()
}

function getFilterOptions(rows, key) {
  return Array.from(
    new Set(
      rows
        .map((row) => row?.[key])
        .filter((value) => value !== undefined && value !== null && String(value).trim() !== '')
        .map((value) => String(value).trim()),
    ),
  ).sort((a, b) => a.localeCompare(b, 'id'))
}

function getBudgetPeriodKey(budget) {
  const year = Number(budget?.period_year)
  const month = Number(budget?.period_month)

  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return ''
  }

  return `${year}-${String(month).padStart(2, '0')}`
}

function matchesBudgetFilters(budget, filters) {
  const isActive = Number(budget?.is_active ?? 1) !== 0

  if (filters.status === BUDGET_STATUS_ACTIVE && !isActive) {
    return false
  }

  if (filters.status === BUDGET_STATUS_INACTIVE && isActive) {
    return false
  }

  return (
    (!filters.budgetType ||
      normalizeFilterValue(budget?.budget_type_name) === normalizeFilterValue(filters.budgetType)) &&
    (!filters.company ||
      normalizeFilterValue(budget?.company_name_snapshot) === normalizeFilterValue(filters.company)) &&
    (!filters.department ||
      normalizeFilterValue(budget?.department_name_snapshot) ===
        normalizeFilterValue(filters.department)) &&
    (!filters.period || getBudgetPeriodKey(budget) === filters.period)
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

function getBudgetActionKey(action, budget) {
  return `${action}:${budget.id}`
}

function isBudgetMovement(action) {
  return action === 'adjust' || action === 'transfer'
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
  const [reloadToken, setReloadToken] = useState(0)
  const [budgetDialog, setBudgetDialog] = useState(null)
  const [pendingBudgetActions, setPendingBudgetActions] = useState(() => new Set())
  const [budgetActionWarning, setBudgetActionWarning] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [exportError, setExportError] = useState('')
  // null = masih memuat; { all: true } = cross budget; { departmentId } = hanya divisi sendiri.
  const [budgetScope, setBudgetScope] = useState(null)
  const [canManageBudget, setCanManageBudget] = useState(false)
  // Tombol Create & Import hanya untuk user dengan izin create pada modul MASTER_BUDGET (IT otomatis).
  const [canCreateBudget, setCanCreateBudget] = useState(false)
  const [isFilterOpen, setIsFilterOpen] = useState(false)
  const [budgetFilters, setBudgetFilters] = useState(initialBudgetFilters)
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

    async function loadBudgetCreatePermission() {
      try {
        const response = await api.userModulePermissions.me(BUDGET_MODULE_CODE, { signal: controller.signal })
        const permission = response?.data?.data ?? response?.data ?? response ?? {}

        if (!controller.signal.aborted) {
          setCanCreateBudget(Number(permission?.can_create) === 1)
        }
      } catch {
        if (!controller.signal.aborted) {
          setCanCreateBudget(false)
        }
      }
    }

    loadBudgetScope()
    loadBudgetCreatePermission()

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

  const handleVendorCreated = (response) => {
    const budgetCode = getVendorFromResponse(response)?.budget_code

    setSuccessMessage(`Budget berhasil dibuat${budgetCode ? ` dengan kode ${budgetCode}` : ''}.`)
    setReloadToken((currentValue) => currentValue + 1)
  }

  const handleImportCompleted = ({ created = 0, updated = 0, skipped = 0 } = {}) => {
    const summary = [
      `${created} data ditambahkan`,
      updated ? `${updated} diperbarui` : '',
      skipped ? `${skipped} dilewati` : '',
    ].filter(Boolean)

    setSuccessMessage(`Import budget berhasil: ${summary.join(', ')}.`)
    setReloadToken((currentValue) => currentValue + 1)
  }

  const isBudgetActionPending = (action, budget) =>
    budget?.id != null && pendingBudgetActions.has(getBudgetActionKey(action, budget))

  const openBudgetDialog = (action, budget) => {
    if (budget?.id == null || isBudgetActionPending(action, budget)) {
      return
    }

    if (isBudgetMovement(action)) {
      setSuccessMessage('')
    }
    setBudgetDialog({ action, budget })
  }

  const closeBudgetDialog = (dialog) => {
    // Respons yang tiba setelah dialog ditutup tidak boleh menutup dialog berikutnya.
    setBudgetDialog((currentDialog) => currentDialog === dialog ? null : currentDialog)
    if (isBudgetMovement(dialog.action)) {
      setReloadToken((currentValue) => currentValue + 1)
    }
  }

  const runBudgetRequest = async ({ action, budget }, request) => {
    const actionKey = getBudgetActionKey(action, budget)
    setPendingBudgetActions((currentActions) => new Set(currentActions).add(actionKey))

    try {
      return await request()
    } catch (error) {
      if (isBudgetMovement(action) && (!error.status || error.status >= 500)) {
        const actionLabel = action === 'adjust' ? 'Adjustment' : 'Transfer'
        const budgetCode = budget.budget_code ?? budget.id
        setBudgetActionWarning(
          `Status ${actionLabel} untuk budget ${budgetCode} belum dapat dipastikan. Periksa History budget sebelum mencoba lagi.`,
        )
        setReloadToken((currentValue) => currentValue + 1)
      }
      throw error
    } finally {
      setPendingBudgetActions((currentActions) => {
        const nextActions = new Set(currentActions)
        nextActions.delete(actionKey)
        return nextActions
      })
    }
  }

  const handleBudgetUpdated = (response) => {
    const updatedVendor = getVendorFromResponse(response)

    if (updatedVendor?.id !== undefined && updatedVendor?.id !== null) {
      setBudgetType((currentVendors) =>
        updateVendorRecord(currentVendors, updatedVendor.id, updatedVendor),
      )
    } else {
      setReloadToken((currentValue) => currentValue + 1)
    }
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

  const updateBudgetFilter = (filterName, value) => {
    setBudgetFilters((currentFilters) => ({
      ...currentFilters,
      [filterName]: value,
    }))
  }

  const budgetTypeFilterOptions = useMemo(() => getFilterOptions(budgets, 'budget_type_name'), [budgets])
  const companyFilterOptions = useMemo(() => getFilterOptions(budgets, 'company_name_snapshot'), [budgets])
  const departmentFilterOptions = useMemo(
    () => getFilterOptions(budgets, 'department_name_snapshot'),
    [budgets],
  )
  const hasActiveBudgetFilter = Boolean(
    budgetFilters.budgetType ||
      budgetFilters.company ||
      budgetFilters.department ||
      budgetFilters.period ||
      budgetFilters.status !== BUDGET_STATUS_ALL,
  )
  const visibleBudgets = useMemo(
    () => budgets.filter((budget) => matchesBudgetFilters(budget, budgetFilters)),
    [budgets, budgetFilters],
  )

  const emptyMessage = scopeErrorMessage
    ? scopeErrorMessage
    : isLoading || !budgetScope
    ? 'Memuat data Budget Type...'
    : errorMessage ||
      (hasActiveBudgetFilter
        ? 'Data tidak ditemukan untuk filter yang dipilih.'
        : searchQuery
        ? 'Data tidak ditemukan. Coba pakai kata kunci lain.'
        : 'Belum ada data.')

  const dialogBudget = budgetDialog?.budget
  const closeActiveBudgetDialog = () => closeBudgetDialog(budgetDialog)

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
          <ButtonFilterFrp
            label={isFilterOpen ? 'Tutup filter' : 'Buka filter'}
            dialogId="budget-desktop-filter"
            dialogLabel="Filter Budget"
            isOpen={isFilterOpen}
            isActive={hasActiveBudgetFilter}
            onClose={() => setIsFilterOpen(false)}
            onClick={() => setIsFilterOpen((isOpen) => !isOpen)}
          >
            <BudgetFilter
              filters={budgetFilters}
              budgetTypeOptions={budgetTypeFilterOptions}
              companyOptions={companyFilterOptions}
              departmentOptions={departmentFilterOptions}
              isActive={hasActiveBudgetFilter}
              onFilterChange={updateBudgetFilter}
              onReset={() => setBudgetFilters(initialBudgetFilters)}
            />
          </ButtonFilterFrp>
          {canCreateBudget && (
            <ButtonImportBudgets
              onClick={() => setSuccessMessage('')}
              onImported={handleImportCompleted}
            />
          )}
          <ButtonExportBudgets
            onClick={() => {
              setSuccessMessage('')
              setExportError('')
            }}
            departmentId={budgetScope?.all ? undefined : budgetScope?.departmentId}
            onExported={() => setSuccessMessage('Data budget berhasil diunduh.')}
            onPeriodExported={() => setSuccessMessage('Laporan budget semua periode berhasil diunduh.')}
            onError={(error) => setExportError(error.message || 'Gagal mengunduh data budget.')}
          />
          {canCreateBudget && (
            <ButtonCreateBudgets
              onClick={() => setSuccessMessage('')}
              dialogProps={{
                onCreated: handleVendorCreated,
              }}
            >
              Create
            </ButtonCreateBudgets>
          )}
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

      {budgetActionWarning && (
        <Alert severity="warning" onClose={() => setBudgetActionWarning('')}>
          {budgetActionWarning}
        </Alert>
      )}

      <DataTableBudget
        rows={scopeErrorMessage ? [] : visibleBudgets}
        tableLabel={`${pageTitle} table`}
        emptyMessage={emptyMessage}
        SwitchComponent={Switch}
        onEdit={canManageBudget ? (budget) => openBudgetDialog('edit', budget) : undefined}
        onTransfer={canManageBudget ? (budget) => openBudgetDialog('transfer', budget) : undefined}
        onAdjust={canManageBudget ? (budget) => openBudgetDialog('adjust', budget) : undefined}
        onHistory={canManageBudget ? (budget) => openBudgetDialog('history', budget) : undefined}
        onPeriodRecap={canManageBudget ? (budget) => openBudgetDialog('recap', budget) : undefined}
        isActionPending={isBudgetActionPending}
        isStatusUpdating={(vendor) => updatingStatusIds.has(String(vendor?.id))}
        onStatusChange={canManageBudget ? handleVendorStatusChange : undefined}
      />

      {budgetDialog?.action === 'edit' && (
        <DialogEditBudgets
          key={dialogBudget.id}
          isOpen
          title={`Edit ${dialogBudget.project_name ?? 'Budget'}`}
          budget={dialogBudget}
          onClose={closeActiveBudgetDialog}
          onUpdated={handleBudgetUpdated}
          updateBudget={(id, data) => runBudgetRequest(budgetDialog, () => api.budgets.update(id, data))}
        />
      )}

      {budgetDialog?.action === 'transfer' && (
        <DialogTransferBudget
          key={dialogBudget.id}
          source={dialogBudget}
          onClose={closeActiveBudgetDialog}
          onTransferred={() => setSuccessMessage('Transfer budget berhasil.')}
          transferBudget={(data) => runBudgetRequest(budgetDialog, () => api.budgets.transfer(data))}
        />
      )}

      {budgetDialog?.action === 'adjust' && (
        <DialogAdjustBudget
          key={dialogBudget.id}
          budget={dialogBudget}
          onClose={closeActiveBudgetDialog}
          onAdjusted={({ operation }) => {
            const budgetCode = dialogBudget.budget_code
            setSuccessMessage(
              `${operation === 'DECREASE' ? 'Pengurangan' : 'Penambahan'} budget${budgetCode ? ` ${budgetCode}` : ''} berhasil.`,
            )
          }}
          adjustBudget={(id, data) => runBudgetRequest(budgetDialog, () => api.budgets.adjust(id, data))}
        />
      )}

      {budgetDialog?.action === 'recap' && (
        <DialogBudgetPeriodRecap
          key={dialogBudget.id}
          budget={dialogBudget}
          onClose={closeActiveBudgetDialog}
        />
      )}

      {budgetDialog?.action === 'history' && (
        <DrawerBudgetHistory
          key={dialogBudget.id}
          isOpen
          budget={dialogBudget}
          budgetRows={budgets}
          onClose={closeActiveBudgetDialog}
        />
      )}
    </section>

  )
}

export default BudgetsPage
