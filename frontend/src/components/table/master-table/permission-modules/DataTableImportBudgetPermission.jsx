import DataTableAction, { DataTableStatus } from '../../DataTableAction.jsx'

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

function getUserName(importUser) {
  return importUser?.name_snapshot || importUser?.username_snapshot || importUser?.user_id || '-'
}

function getUsernameSubtitle(importUser) {
  return `Username: ${importUser?.username_snapshot || '-'}`
}

function getIsActive(importUser) {
  return Number(importUser?.is_active) === 1
}

function getStatusLabel(importUser) {
  return getIsActive(importUser) ? 'Aktif' : 'Nonaktif'
}

function getStatusVariant(importUser) {
  return getIsActive(importUser) ? 'active' : 'inactive'
}

const columnsImportBudgetPermission = [
  {
    key: 'user',
    header: 'User',
    accessor: getUserName,
    type: 'identity',
    subtitleAccessor: getUsernameSubtitle,
    minWidth: 260,
  },
  {
    key: 'user_id',
    header: 'User ID',
    accessor: 'user_id',
    nowrap: true,
    minWidth: 300,
  },
  {
    key: 'status',
    header: 'Status',
    accessor: getStatusLabel,
    type: 'status',
    variantAccessor: getStatusVariant,
    nowrap: true,
  },
  {
    key: 'granted_at',
    header: 'Granted At',
    accessor: 'granted_at',
    format: formatDateTime,
    nowrap: true,
    minWidth: 170,
  },
  {
    key: 'updated_at',
    header: 'Updated At',
    accessor: 'updated_at',
    format: formatDateTime,
    nowrap: true,
    minWidth: 170,
  },
]

function DataTableImportBudgetPermission({
  rows = [],
  tableLabel = 'Budget import permission table',
  emptyMessage = 'Belum ada data.',
  isStatusUpdating,
  onStatusChange,
  SwitchComponent,
  ...props
}) {
  const renderStatus = (importUser) => {
    const statusPill = (
      <DataTableStatus className="banks-status-toggle__pill" variant={getStatusVariant(importUser)}>
        {getStatusLabel(importUser)}
      </DataTableStatus>
    )

    if (!SwitchComponent || !onStatusChange) {
      return statusPill
    }

    return (
      <SwitchComponent
        className="banks-status-toggle__switch"
        label={statusPill}
        checked={getIsActive(importUser)}
        disabled={Boolean(isStatusUpdating?.(importUser))}
        aria-label={`Ubah akses import budget ${getUserName(importUser)}`}
        onClick={(event) => event.stopPropagation()}
        onChange={(event) => onStatusChange(importUser, event.target.checked ? 1 : 0)}
      />
    )
  }

  const columns = columnsImportBudgetPermission.map((column) =>
    column.key === 'status' ? { ...column, render: renderStatus } : column,
  )

  return (
    <DataTableAction
      rows={rows}
      columns={columns}
      useDefaultActions={false}
      fitToRows
      getRowId={(importUser, index) => importUser?.user_id ?? index}
      tableLabel={tableLabel}
      emptyMessage={emptyMessage}
      mobileCard={{
        subtitle: getUsernameSubtitle,
        rows: [
          { key: 'status', label: 'Status', value: renderStatus },
          { key: 'user_id', label: 'User ID', value: (importUser) => importUser?.user_id ?? '-' },
          {
            key: 'granted_at',
            label: 'Granted At',
            value: (importUser) => formatDateTime(importUser?.granted_at),
          },
          {
            key: 'updated_at',
            label: 'Updated At',
            value: (importUser) => formatDateTime(importUser?.updated_at),
          },
        ],
      }}
      {...props}
    />
  )
}

export default DataTableImportBudgetPermission
