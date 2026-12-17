import { useState } from 'react'

import DataTableAction, { DataTableStatus } from '../../DataTableAction.jsx'
import MenuBudgetActions from './MenuBudgetActions.jsx'
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded'
import TuneRoundedIcon from '@mui/icons-material/TuneRounded'
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded'
import { Edit03, MoreVertical, SwitchHorizontal01 } from '../../../layoute/TemplateIcons.jsx'

function AdjustIcon({ size = 16 }) {
  return <TuneRoundedIcon aria-hidden="true" sx={{ fontSize: size }} />
}

function HistoryIcon({ size = 16 }) {
  return <HistoryRoundedIcon aria-hidden="true" sx={{ fontSize: size }} />
}

function MoreActionButton({ label, icon: Icon, disabled, onClick }) {
  return (
    <button
      type="button"
      className="users-table__icon-button frp-icon-button frp-icon-button--with-label frp-icon-button--more"
      aria-haspopup="menu"
      disabled={disabled}
      title="Lihat aksi budget"
      onClick={onClick}
    >
      <Icon size={16} aria-hidden="true" />
      <span>{label}</span>
    </button>
  )
}

function MobileMoreActionButton({ label, disabled, onClick }) {
  return (
    <button
      type="button"
      className="detail-card-mobile__action detail-card-mobile__action--more"
      aria-haspopup="menu"
      disabled={disabled}
      onClick={onClick}
    >
      {label}
    </button>
  )
}

function formatDateTime(value) {
  if (!value) {
    return '-'
  }

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return value
  }

  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

const rupiahFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

function formatRupiah(value) {
  if (value === undefined || value === null || value === '') {
    return '-'
  }

  const number = Number(value)

  return Number.isFinite(number) ? rupiahFormatter.format(number) : String(value)
}

const periodFormatter = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' })

function formatPeriod(budget) {
  const year = Number(budget?.period_year)
  const month = Number(budget?.period_month)

  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return '-'
  }

  return periodFormatter.format(new Date(year, month - 1, 1))
}

function getPeriodSortValue(budget) {
  return (Number(budget?.period_year) || 0) * 100 + (Number(budget?.period_month) || 0)
}

function PeriodRecapButton({ budget, onClick }) {
  const label = formatPeriod(budget)

  return (
    <button
      type="button"
      className="users-table__icon-button frp-icon-button frp-icon-button--with-label"
      disabled={!budget?.id}
      title={`Lihat rekap adjustment per periode ${budget?.budget_code ?? ''}`.trim()}
      aria-label={`Rekap periode ${label}`}
      onClick={(event) => {
        event.stopPropagation()
        onClick(budget)
      }}
    >
      <CalendarMonthRoundedIcon aria-hidden="true" sx={{ fontSize: 16 }} />
      <span>{label}</span>
    </button>
  )
}

function getBanksStatusLabel(budgets) {
  return Number(budgets?.is_active) === 1 ? 'Aktif' : 'Nonaktif'
}

function getBanksStatusVariant(budgets) {
  return Number(budgets?.is_active) === 1 ? 'active' : 'inactive'
}

function getIsBanksActive(budgets) {
  return Number(budgets?.is_active) === 1
}

function renderBanksStatus(budgets, index, {
  isStatusUpdating,
  onStatusChange,
  SwitchComponent,
}) {
  const isActive = getIsBanksActive(budgets)
  const isUpdating =
    typeof isStatusUpdating === 'function'
      ? Boolean(isStatusUpdating(budgets, index))
      : false
  const isDisabled = budgets?.id === undefined || budgets?.id === null || isUpdating
  const statusLabel = getBanksStatusLabel(budgets)
  const statusPill = (
    <DataTableStatus
      className="banks-status-toggle__pill"
      variant={getBanksStatusVariant(budgets)}
    >
      {statusLabel}
    </DataTableStatus>
  )

  return (
    <>
      {SwitchComponent ? (
        <SwitchComponent
          className="banks-status-toggle__switch"
          label={statusPill}
          checked={isActive}
          disabled={isDisabled}
          aria-label={`Ubah status banks ${budgets?.name ?? budgets?.id ?? index}`}
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => {
            event.stopPropagation()
            onStatusChange?.(budgets, event.target.checked ? 1 : 0, index)
          }}
        />
      ) : (
        statusPill
      )}
    </>
  )
}

const columnsDataTableBudgetType = [
  {
    key: 'project_name',
    header: 'Budget Name',
    accessor: 'project_name',
    type: 'identity',
    subtitleAccessor: (budget) => `Budget Code: ${budget?.budget_code ?? '-'}`,
    minWidth: 260,
  },
  {
    key: 'budget_amount',
    header: 'Budget Amount',
    accessor: (budget) => Number(budget?.budget_remaining) || 0,
    type: 'identity',
    showAvatar: false,
    titleAccessor: (budget) => `Remaining: ${formatRupiah(budget?.budget_remaining)}`,
    subtitleAccessor: (budget) => `Budget: ${formatRupiah(budget?.budget_amount)}`,
    minWidth: 220,
  },
  {
    key: 'budget_usage',
    header: 'Used & Reserved',
    accessor: (budget) => (Number(budget?.budget_used) || 0) + (Number(budget?.budget_reserved) || 0),
    type: 'identity',
    showAvatar: false,
    titleAccessor: (budget) => `Used: ${formatRupiah(budget?.budget_used)}`,
    subtitleAccessor: (budget) => `Reserved: ${formatRupiah(budget?.budget_reserved)}`,
    minWidth: 220,
  },
  {
    key: 'period',
    header: 'Periode',
    accessor: formatPeriod,
    sortAccessor: getPeriodSortValue,
    sortType: 'number',
    nowrap: true,
    minWidth: 140,
  },
  {
    key: 'budget_type_name',
    header: 'Budget Type',
    accessor: 'budget_type_name',
    type: 'identity',
    subtitleAccessor: (budget) => `Code: ${budget?.budget_type_code ?? '-'}`,
    minWidth: 220,
  },
  {
    key: 'company_name_snapshot',
    header: 'Company',
    accessor: 'company_name_snapshot',
    minWidth: 220,
  },
  {
    key: 'department_name_snapshot',
    header: 'Departments',
    accessor: 'department_name_snapshot',
    type: 'identity',
    subtitleAccessor: (budget) => `Class: ${budget?.department_class_snapshot ?? '-'}`,
    minWidth: 220,
  },
  {
    key: 'status',
    header: 'Status',
    accessor: getBanksStatusLabel,
    type: 'status',
    variantAccessor: getBanksStatusVariant,
    nowrap: true,
  },
  {
    key: 'created_at',
    header: 'Created At',
    accessor: 'created_at',
    format: formatDateTime,
    nowrap: true,
    minWidth: 170,
  },
]

const defaultMobileCard = {
  subtitle: (budget) => `Budget Code: ${budget?.budget_code ?? '-'}`,
  rows: [
    { key: 'period', label: 'Periode', value: formatPeriod },
    { key: 'budget_remaining', label: 'Remaining', value: (budget) => formatRupiah(budget?.budget_remaining) },
    { key: 'budget_amount', label: 'Budget Amount', value: (budget) => formatRupiah(budget?.budget_amount) },
    { key: 'budget_reserved', label: 'Reserved', value: (budget) => formatRupiah(budget?.budget_reserved) },
    { key: 'budget_used', label: 'Used', value: (budget) => formatRupiah(budget?.budget_used) },
    { key: 'budget_type_name', label: 'Budget Type', value: (budget) => budget?.budget_type_name ?? '-' },
    { key: 'company_name_snapshot', label: 'Company', value: (budget) => budget?.company_name_snapshot ?? '-' },
    {
      key: 'department_name_snapshot',
      label: 'Department',
      value: (budget) => [budget?.department_name_snapshot, budget?.department_class_snapshot]
        .filter(Boolean)
        .join(' · ') || '-',
    },
    { key: 'created_at', label: 'Created At', value: (budget) => formatDateTime(budget?.created_at) },
  ],
}

function DataTableBudgetType({
  rows = [],
  columns = columnsDataTableBudgetType,
  actions,
  getRowId = (budgets, index) => budgets?.id ?? index,
  tableLabel = 'Budget table',
  emptyMessage = 'Belum ada data.',
  isActionPending,
  isStatusUpdating,
  onEdit,
  onTransfer,
  onAdjust,
  onHistory,
  onPeriodRecap,
  onStatusChange,
  SwitchComponent,
  mobileCard = defaultMobileCard,
  className,
  ...props
}) {
  // Target tetap disimpan saat menu ditutup agar isi dan posisinya stabil selama animasi tutup.
  const [actionTarget, setActionTarget] = useState(null)
  const [isActionMenuOpen, setIsActionMenuOpen] = useState(false)
  const canOpenPeriodRecap = typeof onPeriodRecap === 'function'
  const columnsWithPeriod = canOpenPeriodRecap
    ? columns.map((column) =>
        column.key === 'period'
          ? { ...column, render: (budget) => <PeriodRecapButton budget={budget} onClick={onPeriodRecap} /> }
          : column,
      )
    : columns
  const mobileCardWithPeriod = canOpenPeriodRecap && mobileCard && Array.isArray(mobileCard.rows)
    ? {
        ...mobileCard,
        rows: mobileCard.rows.map((row) =>
          row.key === 'period'
            ? { ...row, value: (budget) => <PeriodRecapButton budget={budget} onClick={onPeriodRecap} /> }
            : row,
        ),
      }
    : mobileCard
  const shouldRenderStatusSwitch =
    typeof onStatusChange === 'function' && typeof SwitchComponent === 'function'
  const resolvedColumns = shouldRenderStatusSwitch
    ? columnsWithPeriod.map((column) =>
        column.key === 'status'
          ? {
              ...column,
              render: (budgets, index) =>
                renderBanksStatus(budgets, index, {
                  isStatusUpdating,
                  onStatusChange,
                  SwitchComponent,
                }),
            }
          : column,
      )
    : columnsWithPeriod
  const resolvedMobileCard =
    shouldRenderStatusSwitch && mobileCardWithPeriod !== false
      ? {
          ...(mobileCardWithPeriod ?? {}),
          header: {
            ...(mobileCardWithPeriod?.header ?? {}),
            status: {
              label: (budgets) => getBanksStatusLabel(budgets),
              variant: (budgets) => getBanksStatusVariant(budgets),
              ...(mobileCardWithPeriod?.header?.status ?? {}),
            },
          },
        }
      : mobileCardWithPeriod
  const budgetActions = [
    typeof onEdit === 'function'
      ? {
          key: 'edit',
          label: 'Edit',
          description: 'Ubah data budget',
          icon: Edit03,
          disabled: (budget) => isActionPending?.('edit', budget),
          onClick: onEdit,
        }
      : null,
    typeof onTransfer === 'function'
      ? {
          key: 'transfer',
          label: 'Transfer',
          description: 'Pindahkan saldo ke budget lain',
          icon: SwitchHorizontal01,
          hidden: (budget) => !getIsBanksActive(budget),
          disabled: (budget) =>
            !budget?.id || !(Number(budget.budget_remaining) > 0) || isActionPending?.('transfer', budget),
          onClick: onTransfer,
        }
      : null,
    typeof onAdjust === 'function'
      ? {
          key: 'adjust',
          label: 'Adjust',
          description: 'Tambah atau kurangi budget',
          icon: AdjustIcon,
          hidden: (budget) => !getIsBanksActive(budget),
          disabled: (budget) => !budget?.id || isActionPending?.('adjust', budget),
          onClick: onAdjust,
        }
      : null,
    typeof onHistory === 'function'
      ? {
          key: 'history',
          label: 'History',
          description: 'Lihat riwayat transaksi budget',
          icon: HistoryIcon,
          disabled: (budget) => !budget?.id,
          onClick: onHistory,
        }
      : null,
  ].filter(Boolean)
  const defaultActions = budgetActions.length > 0
    ? [
        {
          key: 'more',
          label: 'More',
          icon: MoreVertical,
          buttonComponent: MoreActionButton,
          mobileButtonComponent: MobileMoreActionButton,
          disabled: (budget) => !budget?.id,
          onClick: (budget, index, event) => {
            setActionTarget({ budget, index, anchorEl: event.currentTarget })
            setIsActionMenuOpen(true)
          },
        },
      ]
    : []
  const menuActions = actionTarget
    ? budgetActions
        .filter((action) => !action.hidden?.(actionTarget.budget))
        .map((action) => ({
          ...action,
          disabled: Boolean(action.disabled?.(actionTarget.budget)),
          onClick: (event) => {
            setIsActionMenuOpen(false)
            action.onClick(actionTarget.budget, actionTarget.index, event)
          },
        }))
    : []
  const resolvedActions = Array.isArray(actions) ? actions : defaultActions

  return (
    <>
      <DataTableAction
        rows={rows}
        columns={resolvedColumns}
        actions={resolvedActions}
        useDefaultActions={false}
        fitToRows
        getRowId={getRowId}
        tableLabel={tableLabel}
        emptyMessage={emptyMessage}
        mobileCard={resolvedMobileCard}
        actionColumnPosition="start"
        actionCellClassName="users-table__action-cell frp-table__action-cell"
        className={['frp-table--actions', className].filter(Boolean).join(' ')}
        {...props}
      />
      {actionTarget ? (
        <MenuBudgetActions
          anchorEl={actionTarget.anchorEl}
          open={isActionMenuOpen}
          actions={menuActions}
          onClose={() => setIsActionMenuOpen(false)}
        />
      ) : null}
    </>
  )
}

export default DataTableBudgetType
