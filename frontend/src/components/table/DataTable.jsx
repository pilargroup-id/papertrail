import { Fragment, isValidElement, useRef, useState } from 'react'
import {
  Box,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
} from '@mui/material'

import CreateButton from '../button/ButtonCreate.jsx'
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from '../layoute/TemplateIcons.jsx'
import DetailCard from '../../mobile/data-card/DetailCard.jsx'

function getDefaultRowId(row, index) {
  return row?.id ?? row?.userId ?? row?.key ?? index
}

function normalizeList(items) {
  if (!Array.isArray(items)) {
    return []
  }

  return items.map((item) => String(item).trim()).filter(Boolean)
}

function sanitizeId(value) {
  return String(value).replace(/[^a-zA-Z0-9_-]/g, '-') || 'row'
}

function joinClassNames(...classNames) {
  return classNames.flat().filter(Boolean).join(' ')
}

function resolveTemplateValue(value, row, index) {
  return typeof value === 'function' ? value(row, index) : value
}

function getPathValue(source, path) {
  if (!path || typeof path !== 'string') {
    return undefined
  }

  return path.split('.').reduce((currentValue, key) => currentValue?.[key], source)
}

function getRowsPerPageOptions(options, pageSize) {
  const normalizedOptions = (Array.isArray(options) ? options : [50, 100, 250, 500])
    .map((option) => Number(option))
    .filter((option) => Number.isInteger(option) && option > 0)
  const normalizedPageSize = Number(pageSize)

  if (
    Number.isInteger(normalizedPageSize) &&
    normalizedPageSize > 0 &&
    !normalizedOptions.includes(normalizedPageSize)
  ) {
    return [...normalizedOptions, normalizedPageSize].sort((a, b) => a - b)
  }

  return normalizedOptions
}

function getDefaultPaginationConfig(pagination) {
  if (pagination && typeof pagination === 'object') {
    return pagination
  }

  return {}
}

function getColumnValue(column, row, index) {
  if (typeof column.render === 'function') {
    return column.render(row, index)
  }

  if (typeof column.accessor === 'function') {
    return column.accessor(row, index)
  }

  if (typeof column.accessor === 'string') {
    return getPathValue(row, column.accessor)
  }

  if (column.key) {
    return getPathValue(row, column.key)
  }

  return null
}

function getColumnOptionValue(option, row, index) {
  if (typeof option === 'function') {
    return option(row, index)
  }

  if (typeof option === 'string') {
    return getPathValue(row, option)
  }

  return option
}

function getColumnClassName(column, target) {
  const columnKey = sanitizeId(
    column.key ?? (typeof column.accessor === 'string' ? column.accessor : target),
  )
  const baseClassName = target === 'header' ? 'users-table__header-cell' : 'users-table__cell'
  const configuredClassName = target === 'header' ? column.headerClassName : column.cellClassName
  const alignClassName = column.align ? `${baseClassName}--align-${column.align}` : ''
  const typeClassName = column.type ? `${baseClassName}--${column.type}` : ''

  return joinClassNames(
    baseClassName,
    `${baseClassName}--${columnKey}`,
    typeClassName,
    alignClassName,
    column.nowrap ? `${baseClassName}--nowrap` : '',
    column.truncate ? `${baseClassName}--truncate` : '',
    configuredClassName,
  )
}

function getColumnStyle(column, target, resizedWidth) {
  const configuredStyle = target === 'header' ? column.headerStyle : column.cellStyle

  return {
    width: column.width,
    minWidth: column.minWidth,
    maxWidth: column.maxWidth,
    ...configuredStyle,
    ...(resizedWidth !== undefined ? {
      width: resizedWidth,
      minWidth: 0,
      maxWidth: 'none',
    } : {}),
  }
}

function getColumnResizeMinimum(column) {
  const configuredMinimum = getColumnStyle(column, 'header').minWidth
  const pixelMinimum =
    typeof configuredMinimum === 'number'
      ? configuredMinimum
      : typeof configuredMinimum === 'string' && configuredMinimum.trim().endsWith('px')
        ? Number.parseFloat(configuredMinimum)
        : 0

  return Math.max(column.type === 'identity' ? 160 : 80, pixelMinimum || 0)
}

function getColumnKey(column, index) {
  if (column.key) {
    return column.key
  }

  if (typeof column.accessor === 'string') {
    return column.accessor
  }

  return `column-${index}`
}

function getUniqueRowRenderKeys(rows, getRowId) {
  const rowKeys = rows.map((row, index) => String(getRowId(row, index)))
  const keyCounts = rowKeys.reduce((counts, rowKey) => {
    counts.set(rowKey, (counts.get(rowKey) ?? 0) + 1)
    return counts
  }, new Map())
  const keyOccurrences = new Map()

  return rowKeys.map((rowKey) => {
    if ((keyCounts.get(rowKey) ?? 0) <= 1) {
      return rowKey
    }

    const occurrence = keyOccurrences.get(rowKey) ?? 0
    keyOccurrences.set(rowKey, occurrence + 1)

    return `${rowKey}-${occurrence}`
  })
}

function formatColumnText(value, column, row, index) {
  if (typeof column.format === 'function') {
    return column.format(value, row, index)
  }

  if (column.prefix || column.suffix) {
    return `${column.prefix ?? ''}${value ?? ''}${column.suffix ?? ''}`
  }

  return value
}

function renderColumnValue(column, row, index) {
  const value = getColumnValue(column, row, index)

  if (isValidElement(value)) {
    return value
  }

  if (column.type === 'identity') {
    const title =
      resolveTemplateValue(column.title, row, index) ??
      getColumnOptionValue(column.titleAccessor, row, index) ??
      value
    const subtitle =
      resolveTemplateValue(column.subtitle, row, index) ??
      getColumnOptionValue(column.subtitleAccessor, row, index)
    const initials =
      resolveTemplateValue(column.initials, row, index) ??
      getColumnOptionValue(column.initialsAccessor, row, index)
    const badgeValue =
      resolveTemplateValue(column.badge, row, index) ??
      getColumnOptionValue(column.badgeAccessor, row, index)

    return (
      <DataTableIdentity
        title={title}
        subtitle={subtitle}
        initials={initials}
        badge={badgeValue}
        showAvatar={column.showAvatar !== false}
      />
    )
  }

  if (column.type === 'status') {
    const variant =
      resolveTemplateValue(column.variant, row, index) ??
      getColumnOptionValue(column.variantAccessor, row, index) ??
      String(value ?? 'active').toLowerCase()

    return (
      <DataTableStatus variant={variant} inline={column.inline ?? false}>
        {formatColumnText(value, column, row, index)}
      </DataTableStatus>
    )
  }

  if (column.type === 'chips') {
    return (
      <DataTableChips
        items={Array.isArray(value) ? value : normalizeList(String(value ?? '').split(','))}
        empty={column.empty ?? '-'}
        variant={column.variant ?? 'app'}
      />
    )
  }

  return renderBasicValue(formatColumnText(value, column, row, index))
}

function renderBasicValue(value) {
  if (isValidElement(value)) {
    return value
  }

  if (Array.isArray(value)) {
    return <DataTableChips items={value} />
  }

  if (value === null) {
    return <span className="users-table__detail-value users-table__detail-value--muted">null</span>
  }

  if (value === undefined || value === '') {
    return <span className="users-table__detail-value users-table__detail-value--muted">-</span>
  }

  return value
}

function renderDetailValue(value) {
  if (isValidElement(value)) {
    return value
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return <span className="users-table__detail-value users-table__detail-value--mono">[]</span>
    }

    return (
      <div className="users-table__detail-chips">
        {value.map((item, index) => (
          <span className="users-table__detail-chip" key={`${item}-${index}`}>
            {item}
          </span>
        ))}
      </div>
    )
  }

  if (value === null) {
    return <span className="users-table__detail-value users-table__detail-value--muted">null</span>
  }

  if (value === undefined || value === '') {
    return <span className="users-table__detail-value users-table__detail-value--muted">-</span>
  }

  return (
    <span
      className={`users-table__detail-value${
        typeof value === 'number' ? ' users-table__detail-value--mono' : ''
      }`}
    >
      {String(value)}
    </span>
  )
}

function getDetailSections(detail, row, index) {
  if (!detail) {
    return []
  }

  if (typeof detail.sections === 'function') {
    return detail.sections(row, index) ?? []
  }

  return detail.sections ?? []
}

function resolveResponsiveValue(value, row, index) {
  if (typeof value === 'function') {
    return value(row, index)
  }

  if (typeof value === 'string') {
    const pathValue = getPathValue(row, value)

    return pathValue === undefined ? value : pathValue
  }

  return value
}

function resolveActionFlag(flag, row, index) {
  return typeof flag === 'function' ? flag(row, index) : flag
}

function getIdentityColumnContent(column, row, index) {
  const value = getColumnValue(column, row, index)

  return {
    title:
      resolveTemplateValue(column.title, row, index) ??
      getColumnOptionValue(column.titleAccessor, row, index) ??
      value,
    subtitle:
      resolveTemplateValue(column.subtitle, row, index) ??
      getColumnOptionValue(column.subtitleAccessor, row, index),
    badge:
      resolveTemplateValue(column.badge, row, index) ??
      getColumnOptionValue(column.badgeAccessor, row, index),
  }
}

function getColumnPlainValue(column, row, index) {
  const value = getColumnValue(column, row, index)

  if (isValidElement(value)) {
    return value
  }

  if (column.type === 'identity') {
    return getIdentityColumnContent(column, row, index).title
  }

  if (column.type === 'chips') {
    return Array.isArray(value) ? value : normalizeList(String(value ?? '').split(','))
  }

  return formatColumnText(value, column, row, index)
}

function getStatusColumnContent(column, row, index) {
  const value = getColumnValue(column, row, index)

  return {
    label: formatColumnText(value, column, row, index),
    variant:
      resolveTemplateValue(column.variant, row, index) ??
      getColumnOptionValue(column.variantAccessor, row, index) ??
      String(value ?? 'active').toLowerCase(),
  }
}

function resolveMobileCardRows(rowsConfig, row, index, defaultRows) {
  if (typeof rowsConfig === 'function') {
    return rowsConfig(row, index) ?? defaultRows
  }

  if (!Array.isArray(rowsConfig)) {
    return defaultRows
  }

  return rowsConfig
    .filter((field) => !(field?.hidden?.(row, index) ?? field?.hidden))
    .map((field, fieldIndex) => ({
      key: field.key ?? `${field.label ?? 'field'}-${fieldIndex}`,
      label: resolveResponsiveValue(field.label, row, index),
      value:
        typeof field.render === 'function'
          ? field.render(row, index)
          : resolveResponsiveValue(field.value, row, index),
      variant: resolveResponsiveValue(field.variant, row, index),
    }))
}

function resolveMobileCardSections(sectionsConfig, row, index, detail) {
  const sourceSections =
    sectionsConfig === true || sectionsConfig === undefined
      ? getDetailSections(detail, row, index)
      : typeof sectionsConfig === 'function'
        ? sectionsConfig(row, index) ?? []
        : Array.isArray(sectionsConfig)
          ? sectionsConfig
          : []

  return sourceSections.map((section, sectionIndex) => ({
    key: section.key ?? section.title ?? `section-${sectionIndex}`,
    title: resolveResponsiveValue(section.title, row, index),
    wide: Boolean(resolveResponsiveValue(section.wide, row, index)),
    fields: (section.fields ?? [])
      .filter((field) => !(field?.hidden?.(row, index) ?? field?.hidden))
      .map((field, fieldIndex) => ({
        key: field.key ?? field.label ?? `field-${fieldIndex}`,
        label: resolveResponsiveValue(field.label, row, index),
        value:
          typeof field.render === 'function'
            ? field.render(row, index)
            : resolveResponsiveValue(field.value, row, index),
        kind: resolveResponsiveValue(field.kind, row, index),
      })),
  }))
}

function resolveMobileCardMetadata(metadataConfig, row, index) {
  if (typeof metadataConfig === 'function') {
    return metadataConfig(row, index) ?? {}
  }

  if (!metadataConfig || typeof metadataConfig !== 'object') {
    return {}
  }

  const items = Array.isArray(metadataConfig.items)
    ? metadataConfig.items
        .filter((item) => !(item?.hidden?.(row, index) ?? item?.hidden))
        .map((item, itemIndex) => ({
          key: item.key ?? item.label ?? `meta-${itemIndex}`,
          label: resolveResponsiveValue(item.label, row, index),
          value:
            typeof item.render === 'function'
              ? item.render(row, index)
              : resolveResponsiveValue(item.value, row, index),
        }))
    : undefined

  return {
    date: resolveResponsiveValue(metadataConfig.date, row, index),
    dateLabel: resolveResponsiveValue(metadataConfig.dateLabel, row, index),
    time: resolveResponsiveValue(metadataConfig.time, row, index),
    timeLabel: resolveResponsiveValue(metadataConfig.timeLabel, row, index),
    items,
  }
}

function resolveMobileCardActions(actionsConfig, row, index, defaultActions) {
  const sourceActions =
    typeof actionsConfig === 'function'
      ? actionsConfig(row, index, defaultActions) ?? defaultActions
      : Array.isArray(actionsConfig)
        ? actionsConfig
        : defaultActions

  return sourceActions
    .filter(
      (action) =>
        !resolveActionFlag(action?.hidden, row, index) &&
        !resolveActionFlag(action?.mobileHidden, row, index),
    )
    .map((action) => ({
      key: action.key ?? action.label,
      label: resolveResponsiveValue(action.label ?? action.key ?? 'Action', row, index),
      variant: resolveResponsiveValue(action.variant, row, index),
      icon: action.icon,
      buttonComponent: action.buttonComponent,
      mobileButtonComponent: action.mobileButtonComponent,
      mobilePlacement: resolveResponsiveValue(action.mobilePlacement, row, index),
      disabled: resolveActionFlag(action.disabled, row, index),
      onClick: (event) => action.onClick?.(row, index, event),
    }))
}

function isActionColumn(column) {
  return (
    column.type === 'action' ||
    String(column.headerClassName ?? '').includes('users-table__action-header') ||
    String(column.cellClassName ?? '').includes('users-table__action-cell')
  )
}

function getDefaultMobileTitleColumn(columns) {
  return columns.find(
    (column) => !column.mobileHidden && column.type !== 'status' && !isActionColumn(column),
  )
}

function getDefaultMobileCardSurface(mobileCard) {
  if (mobileCard && typeof mobileCard === 'object' && typeof mobileCard.surface === 'string') {
    return mobileCard.surface
  }

  return 'card'
}

function getColumnDataKeys(column) {
  return [
    column.accessor,
    column.key,
    column.titleAccessor,
    column.subtitleAccessor,
    column.badgeAccessor,
    column.initialsAccessor,
    column.variantAccessor,
  ].filter((key) => typeof key === 'string' && key.length > 0)
}

function formatMobileDataLabel(key) {
  return String(key)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\bid\b/gi, 'ID')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function getDefaultMobileCardRows(columns, row, index, titleColumn) {
  const representedKeys = new Set(columns.flatMap(getColumnDataKeys))
  const columnRows = columns
    .filter(
      (column) =>
        !column.mobileHidden &&
        column.type !== 'identity' &&
        column.type !== 'status' &&
        !isActionColumn(column) &&
        column !== titleColumn,
    )
    .map((column, columnIndex) => ({
      key: column.key ?? `mobile-row-${columnIndex}`,
      label: column.mobileLabel ?? column.header,
      value: getColumnPlainValue(column, row, index),
      variant: column.mobileVariant,
    }))

  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    return columnRows
  }

  const extraRows = Object.entries(row)
    .filter(([key, value]) => !representedKeys.has(key) && value !== undefined)
    .map(([key, value]) => ({
      key: `data-${key}`,
      label: formatMobileDataLabel(key),
      value,
    }))

  return [...columnRows, ...extraRows]
}

function buildMobileCardProps({
  mobileCard,
  row,
  index,
  rowKey,
  columns,
  detail,
  actions,
  onRowClick,
  defaultSurface,
}) {
  const mobileCardConfig =
    mobileCard && typeof mobileCard === 'object' ? mobileCard : {}
  const identityColumn = columns.find((column) => column.type === 'identity')
  const statusColumn = columns.find((column) => column.type === 'status')
  const titleColumn = identityColumn ?? getDefaultMobileTitleColumn(columns)
  const identityContent = identityColumn ? getIdentityColumnContent(identityColumn, row, index) : {}
  const defaultStatus = statusColumn ? getStatusColumnContent(statusColumn, row, index) : null
  const defaultRows = getDefaultMobileCardRows(columns, row, index, titleColumn)
  const headerConfig = mobileCardConfig.header ?? {}
  const resolvedTitle =
    resolveResponsiveValue(mobileCardConfig.title, row, index) ??
    identityContent.title ??
    row.name ??
    row.title ??
    (titleColumn ? getColumnPlainValue(titleColumn, row, index) : null) ??
    rowKey
  const resolvedOnClick =
    typeof mobileCardConfig.onClick === 'function'
      ? () => mobileCardConfig.onClick(row, index)
      : typeof onRowClick === 'function'
        ? () => onRowClick(row, index)
        : undefined

  return {
    header: {
      id: resolveResponsiveValue(headerConfig.id, row, index) ?? rowKey,
      type: resolveResponsiveValue(headerConfig.type, row, index),
      status: {
        label:
          resolveResponsiveValue(headerConfig.status?.label, row, index) ??
          defaultStatus?.label,
        variant:
          resolveResponsiveValue(headerConfig.status?.variant, row, index) ??
          defaultStatus?.variant,
      },
    },
    title: resolvedTitle,
    subtitle:
      resolveResponsiveValue(mobileCardConfig.subtitle, row, index) ?? identityContent.subtitle,
    description:
      resolveResponsiveValue(mobileCardConfig.description, row, index) ??
      resolveTemplateValue(detail?.description, row, index),
    rows: resolveMobileCardRows(mobileCardConfig.rows, row, index, defaultRows),
    metadata: resolveMobileCardMetadata(mobileCardConfig.metadata, row, index),
    sections: resolveMobileCardSections(mobileCardConfig.sections, row, index, detail),
    expandableTitle:
      resolveResponsiveValue(mobileCardConfig.expandableTitle, row, index) ??
      detail?.columnLabel ??
      'Detail',
    expandableContent:
      resolveResponsiveValue(mobileCardConfig.expandableContent, row, index) ??
      (typeof detail?.render === 'function' ? detail.render(row, index) : null),
    expandableOnClick:
      typeof mobileCardConfig.expandableOnClick === 'function'
        ? (event) => mobileCardConfig.expandableOnClick(row, index, event)
        : undefined,
    actions: resolveMobileCardActions(
      mobileCardConfig.actions,
      row,
      index,
      actions,
    ),
    className: resolveResponsiveValue(mobileCardConfig.className, row, index) ?? '',
    defaultExpanded:
      resolveResponsiveValue(mobileCardConfig.defaultExpanded, row, index) ?? false,
    surface: resolveResponsiveValue(mobileCardConfig.surface, row, index) ?? defaultSurface,
    onClick: resolvedOnClick,
  }
}

export function DataTableStatus({
  children,
  variant = 'active',
  inline = false,
  className = '',
}) {
  const statusClassName = [
    'users-table__status',
    inline ? 'users-table__status--inline' : '',
    variant ? `users-table__status--${variant}` : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return <span className={statusClassName}>{children ?? '-'}</span>
}

export function DataTableChips({ items = [], empty = '-', variant = 'app', className = '' }) {
  const normalizedItems = normalizeList(items)

  if (normalizedItems.length === 0) {
    return <span className="users-table__apps-empty">{empty}</span>
  }

  return (
    <div className={['users-table__apps', className].filter(Boolean).join(' ')}>
      {normalizedItems.map((item, index) => (
        <DataTableStatus key={`${item}-${index}`} variant={variant} inline>
          {item}
        </DataTableStatus>
      ))}
    </div>
  )
}

export function DataTableIdentity({ title, subtitle, badge, showAvatar = true, className = '' }) {
  return (
    <div className={['users-table__identity', className].filter(Boolean).join(' ')}>
      {showAvatar ? (
      <span
        className="users-table__avatar"
        style={{
          background: '#f3f4f6',
          color: '#6b7280',
          border: '1px solid #e5e7eb',
          boxSizing: 'border-box',
        }}
        aria-hidden="true"
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          focusable="false"
        >
          <circle cx="12" cy="8" r="4" />
          <path d="M20 21a8 8 0 0 0-16 0" />
        </svg>
      </span>
      ) : null}

      <div className="users-table__identity-copy">
        <div className="users-table__name-row">
          <strong className="users-table__name">{title}</strong>
          {badge}
        </div>

        {subtitle ? (
          <p
            className="users-table__meta"
            style={{
              margin: 0,
              color: '#4b5563',
              fontSize: '0.875rem',
              fontWeight: 500,
              fontFamily: 'inherit',
              lineHeight: 1.5,
              letterSpacing: 'normal',
              overflowWrap: 'anywhere',
            }}
          >
            {subtitle}
          </p>
        ) : null}
      </div>
    </div>
  )
}

function DataTable({
  rows = [],
  columns = [],
  getRowId = getDefaultRowId,
  detail = null,
  detailTogglePlacement = 'column',
  actions = [],
  mobileCard,
  pagination = true,
  tableLabel = 'Data table',
  tableMessage = '',
  emptyMessage,
  idPrefix = 'data-table',
  className = '',
  tableWrapperStyle,
  onRowClick,
  getRowClassName,
}) {
  const [expandedRowKey, setExpandedRowKey] = useState(null)
  const [localPage, setLocalPage] = useState(1)
  const [localPageSize, setLocalPageSize] = useState(
    getDefaultPaginationConfig(pagination).pageSize ?? 50,
  )
  const [columnLayout, setColumnLayout] = useState(null)
  const [resizingColumn, setResizingColumn] = useState(null)
  const columnResizeRef = useRef(null)
  const layoutRef = useRef(null)
  const hasDetail = Boolean(detail)
  const detailToggleInFirstCell =
    hasDetail && detailTogglePlacement === 'first-cell' && columns.length > 0
  const showDetailColumn = hasDetail && !detailToggleInFirstCell
  const hasMobileCard = mobileCard !== false
  const mobileCardSurface = getDefaultMobileCardSurface(mobileCard)
  const hasPagination = pagination !== false && pagination !== null
  const paginationConfig = getDefaultPaginationConfig(pagination)
  const isControlledPagination =
    hasPagination &&
    typeof paginationConfig.onPrevious === 'function' &&
    typeof paginationConfig.onNext === 'function'
  const effectivePageSize = Number(paginationConfig.pageSize ?? localPageSize)
  const totalRows = Number(paginationConfig.totalRows ?? rows.length)
  const totalPages = Math.max(
    1,
    Number(paginationConfig.totalPages) ||
      Math.ceil(totalRows / (Number.isInteger(effectivePageSize) && effectivePageSize > 0 ? effectivePageSize : 1)),
  )
  const currentPage = Math.min(
    Math.max(1, Number(paginationConfig.currentPage ?? localPage) || 1),
    totalPages,
  )
  const rowsPerPageOptions = getRowsPerPageOptions(paginationConfig.pageSizeOptions, effectivePageSize)
  const displayRows =
    hasPagination && !isControlledPagination
      ? rows.slice((currentPage - 1) * effectivePageSize, currentPage * effectivePageSize)
      : rows
  const visibleExpandedRowKey = displayRows.some(
    (row, index) => String(getRowId(row, index)) === expandedRowKey,
  )
    ? expandedRowKey
    : null
  const resolvedEmptyMessage = emptyMessage ?? tableMessage ?? 'Belum ada data.'
  const colSpan = columns.length + (showDetailColumn ? 1 : 0)
  const rowRenderKeys = getUniqueRowRenderKeys(displayRows, getRowId)
  const columnLayoutKey = JSON.stringify([columns.map(getColumnKey), showDetailColumn])
  const columnWidths = columnLayout?.key === columnLayoutKey ? columnLayout.widths : null
  const resizedTableWidth = columnWidths?.reduce((total, width) => total + width, 0)

  const measureColumnLayout = (target) => ({
    key: columnLayoutKey,
    widths: Array.from(target.closest('table').tHead.rows[0].cells, (cell) =>
      cell.getBoundingClientRect().width,
    ),
  })

  const handleColumnResizeStart = (event, column, columnIndex) => {
    if (event.button !== 0 || !event.isPrimary) {
      return
    }

    event.preventDefault()
    event.stopPropagation()
    const layout = measureColumnLayout(event.currentTarget)
    columnResizeRef.current = {
      layout,
      previousLayout: columnLayout,
      pointerId: event.pointerId,
      columnIndex,
      startX: event.clientX,
      minWidth: getColumnResizeMinimum(column),
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    setColumnLayout(layout)
    setResizingColumn(columnIndex)
  }

  const handleColumnResizeMove = (event) => {
    const resize = columnResizeRef.current

    if (
      !resize ||
      resize.pointerId !== event.pointerId ||
      resize.layout.key !== columnLayoutKey
    ) {
      return
    }

    const width = Math.max(
      resize.minWidth,
      resize.layout.widths[resize.columnIndex] + event.clientX - resize.startX,
    )
    setColumnLayout({
      ...resize.layout,
      widths: resize.layout.widths.map((currentWidth, index) =>
        index === resize.columnIndex ? width : currentWidth,
      ),
    })
  }

  const handleColumnResizeEnd = (event) => {
    const resize = columnResizeRef.current

    if (!resize || resize.pointerId !== event.pointerId) {
      return
    }

    if (event.type === 'pointercancel') {
      setColumnLayout(resize.previousLayout)
    }

    columnResizeRef.current = null
    setResizingColumn(null)

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const handleColumnResizeKeyDown = (event, column, columnIndex) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home'].includes(event.key)) {
      return
    }

    event.preventDefault()
    event.stopPropagation()

    if (event.key === 'Home') {
      setColumnLayout(null)
      return
    }

    const layout = measureColumnLayout(event.currentTarget)
    const step = (event.shiftKey ? 50 : 10) * (event.key === 'ArrowRight' ? 1 : -1)
    layout.widths[columnIndex] = Math.max(
      getColumnResizeMinimum(column),
      layout.widths[columnIndex] + step,
    )
    setColumnLayout(layout)
  }

  const handleToggleRow = (rowKey) => {
    if (!hasDetail) {
      return
    }

    setExpandedRowKey((currentRowKey) => (currentRowKey === rowKey ? null : rowKey))
  }

  const handleRowKeyDown = (event, rowKey) => {
    if (!hasDetail || (event.key !== 'Enter' && event.key !== ' ')) {
      return
    }

    event.preventDefault()
    handleToggleRow(rowKey)
  }

  const handleRowClick = (row, index, rowKey) => {
    onRowClick?.(row, index)
    handleToggleRow(rowKey)
  }

  const handlePageSizeChange = (value) => {
    const nextPageSize = Number(value)

    if (!Number.isInteger(nextPageSize) || nextPageSize <= 0) {
      return
    }

    if (typeof paginationConfig.onPageSizeChange === 'function') {
      paginationConfig.onPageSizeChange(nextPageSize)
      return
    }

    setLocalPageSize(nextPageSize)
    setLocalPage(1)
  }

  const handlePreviousPage = () => {
    if (typeof paginationConfig.onPrevious === 'function') {
      paginationConfig.onPrevious()
      return
    }

    setLocalPage((page) => Math.max(1, page - 1))
  }

  const handleNextPage = () => {
    if (typeof paginationConfig.onNext === 'function') {
      paginationConfig.onNext()
      return
    }

    setLocalPage((page) => Math.min(totalPages, page + 1))
  }

  const handleTablePageChange = (event, newPage) => {
    const nextPage = newPage + 1

    if (nextPage < currentPage) {
      handlePreviousPage()
    } else if (nextPage > currentPage) {
      handleNextPage()
    }
  }

  // Di mobile tombol halaman ada di ujung daftar kartu, jadi kembali ke kartu pertama.
  const handleMobilePageChange = (changePage) => {
    changePage()
    layoutRef.current?.scrollIntoView({ block: 'start' })
  }

  const handleTableRowsPerPageChange = (event) => {
    handlePageSizeChange(event.target.value)
  }

  const renderDetailToggleButton = (rowKey, isExpanded, accordionId, className = '') => (
    <CreateButton
      variant="icon"
      className={joinClassNames('users-table__icon-button--pagination-card', className)}
      type="button"
      onClick={(event) => {
        event.stopPropagation()
        handleToggleRow(rowKey)
      }}
      aria-label={isExpanded ? 'Tutup detail' : 'Buka detail'}
      aria-expanded={isExpanded}
      aria-controls={accordionId}
      title={isExpanded ? 'Tutup detail' : 'Buka detail'}
    >
      {isExpanded ? (
        <ChevronUp size={16} aria-hidden="true" />
      ) : (
        <ChevronDown size={16} aria-hidden="true" />
      )}
    </CreateButton>
  )

  return (
    <div
      ref={layoutRef}
      className={joinClassNames(
        'users-table-layout',
        hasMobileCard ? 'users-table-layout--with-mobile' : '',
      )}
    >
      <Box
        className={['users-table-wrapper', className].filter(Boolean).join(' ')}
        style={tableWrapperStyle}
        role="region"
        aria-label={tableLabel}
        tabIndex={0}
      >
        <Table
          className="users-table"
          aria-label={tableLabel}
          style={columnWidths ? {
            tableLayout: 'fixed',
            width: resizedTableWidth,
            minWidth: resizedTableWidth,
            userSelect: resizingColumn !== null ? 'none' : undefined,
          } : undefined}
          sx={columnWidths ? {
            '& > tbody > .users-table__row > td': {
              overflow: 'hidden',
              overflowWrap: 'anywhere',
              textOverflow: 'ellipsis',
            },
            '&& > tbody > .users-table__row .users-table__identity': { minWidth: 0 },
          } : undefined}
        >
          {columnWidths ? (
            <colgroup>
              {columnWidths.map((width, index) => (
                <col key={index} style={{ width }} />
              ))}
            </colgroup>
          ) : null}
          <TableHead>
            <TableRow>
              {columns.map((column, columnIndex) => (
                <TableCell
                  component="th"
                  key={getColumnKey(column, columnIndex)}
                  scope="col"
                  className={getColumnClassName(column, 'header')}
                  style={{
                    ...getColumnStyle(column, 'header', columnWidths?.[columnIndex]),
                    position: 'relative',
                    ...(columnWidths ? {
                      overflowWrap: 'anywhere',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    } : {}),
                  }}
                >
                  {column.header}
                  {column.resizable !== false ? (
                    <Box
                      component="span"
                      role="separator"
                      tabIndex={0}
                      aria-orientation="vertical"
                      aria-valuemin={getColumnResizeMinimum(column)}
                      aria-label={`Atur lebar kolom ${
                        typeof column.header === 'string'
                          ? column.header
                          : column.key ?? columnIndex + 1
                      }`}
                      aria-valuenow={columnWidths ? Math.round(columnWidths[columnIndex]) : undefined}
                      aria-valuetext={columnWidths ? `${Math.round(columnWidths[columnIndex])} piksel` : 'Lebar otomatis'}
                      title="Tarik untuk mengatur lebar. Klik dua kali atau tekan Home untuk mengembalikan lebar tabel."
                      onPointerDown={(event) => handleColumnResizeStart(event, column, columnIndex)}
                      onPointerMove={handleColumnResizeMove}
                      onPointerUp={handleColumnResizeEnd}
                      onPointerCancel={handleColumnResizeEnd}
                      onLostPointerCapture={handleColumnResizeEnd}
                      onKeyDown={(event) => handleColumnResizeKeyDown(event, column, columnIndex)}
                      onClick={(event) => event.stopPropagation()}
                      onDoubleClick={(event) => {
                        event.stopPropagation()
                        setColumnLayout(null)
                      }}
                      sx={{
                        position: 'absolute',
                        top: 0,
                        right: 0,
                        bottom: 0,
                        width: 10,
                        cursor: 'col-resize',
                        touchAction: 'none',
                        userSelect: 'none',
                        zIndex: 1,
                        '&::after': {
                          content: '""',
                          position: 'absolute',
                          top: '25%',
                          bottom: '25%',
                          left: '50%',
                          width: '1px',
                          backgroundColor: '#9ca3af',
                          opacity: resizingColumn === columnIndex ? 1 : 0,
                        },
                        '&:hover::after, &:focus-visible::after': { opacity: 1 },
                        '&:focus-visible': {
                          outline: '2px solid #9ca3af',
                          outlineOffset: '-2px',
                        },
                      }}
                    />
                  ) : null}
                </TableCell>
              ))}

              {showDetailColumn ? (
                <TableCell component="th" scope="col" className="users-table__detail-header">
                  {detail.columnLabel ?? 'Detail'}
                </TableCell>
              ) : null}
            </TableRow>
          </TableHead>

          <TableBody>
            {displayRows.length > 0 ? (
              displayRows.map((row, index) => {
                const rowId = getRowId(row, index)
                const rowKey = String(rowId)
                const rowRenderKey = rowRenderKeys[index] ?? rowKey
                const safeRowId = sanitizeId(rowKey)
                const isExpanded = visibleExpandedRowKey === rowKey
                const isRowInteractive = hasDetail || typeof onRowClick === 'function'
                const accordionId = `${idPrefix}-accordion-${safeRowId}`
                const detailSections = getDetailSections(detail, row, index)
                const detailTitle = resolveTemplateValue(detail?.title, row, index)
                const detailDescription = resolveTemplateValue(detail?.description, row, index)
                const detailEyebrow = resolveTemplateValue(detail?.eyebrow, row, index)
                const rowClassName = [
                  'users-table__row',
                  index % 2 === 1 ? 'users-table__row--zebra' : '',
                  isRowInteractive ? 'users-table__row--interactive' : '',
                  isExpanded ? 'users-table__row--expanded' : '',
                  getRowClassName?.(row, index),
                ]
                  .filter(Boolean)
                  .join(' ')

                return (
                  <Fragment key={rowRenderKey}>
                    <TableRow
                      hover={isRowInteractive}
                      className={rowClassName}
                      onClick={
                        isRowInteractive ? () => handleRowClick(row, index, rowKey) : undefined
                      }
                      onKeyDown={(event) => handleRowKeyDown(event, rowKey)}
                      tabIndex={hasDetail ? 0 : undefined}
                      aria-expanded={hasDetail ? isExpanded : undefined}
                      aria-controls={hasDetail ? accordionId : undefined}
                    >
                      {columns.map((column, columnIndex) => {
                        const columnValue = renderColumnValue(column, row, index)
                        const showInlineToggle = detailToggleInFirstCell && columnIndex === 0

                        return (
                          <TableCell
                            key={getColumnKey(column, columnIndex)}
                            className={getColumnClassName(column, 'cell')}
                            style={getColumnStyle(column, 'cell', columnWidths?.[columnIndex])}
                          >
                            {showInlineToggle ? (
                              <div className="users-table__cell-content users-table__cell-content--with-toggle">
                                {renderDetailToggleButton(
                                  rowKey,
                                  isExpanded,
                                  accordionId,
                                  'users-table__cell-toggle-button',
                                )}
                                <div className="users-table__cell-value">{columnValue}</div>
                              </div>
                            ) : (
                              columnValue
                            )}
                          </TableCell>
                        )
                      })}

                      {showDetailColumn ? (
                        <TableCell className="users-table__detail-cell">
                          {renderDetailToggleButton(rowKey, isExpanded, accordionId)}
                        </TableCell>
                      ) : null}
                    </TableRow>

                    {hasDetail && isExpanded ? (
                      <TableRow className="users-table__accordion-row">
                        <TableCell colSpan={colSpan}>
                          <div className="users-table__accordion" id={accordionId}>
                            <div className="users-table__accordion-header">
                              <div className="users-table__accordion-copy">
                                <p className="users-table__accordion-eyebrow">
                                  {detailEyebrow ?? 'Detail'}
                                </p>
                                <h3 className="users-table__accordion-title">
                                  {detailTitle ?? row.name ?? row.title ?? rowId}
                                </h3>
                                {detailDescription ? (
                                  <p className="users-table__accordion-description">
                                    {detailDescription}
                                  </p>
                                ) : null}
                              </div>
                            </div>

                            {typeof detail.render === 'function' ? detail.render(row, index) : null}

                            {detailSections.length > 0 ? (
                              <div className="users-table__detail-shell">
                                {detailSections.map((section) => (
                                  <section
                                    key={section.title}
                                    className={`users-table__detail-section${
                                      section.wide ? ' users-table__detail-section--wide' : ''
                                    }`}
                                  >
                                    <div className="users-table__detail-section-header">
                                      <p className="users-table__detail-section-eyebrow">
                                        {section.title}
                                      </p>
                                    </div>

                                    <dl className="users-table__detail-list">
                                      {(section.fields ?? []).map((field) => {
                                        const fieldValue =
                                          typeof field.render === 'function'
                                            ? field.render(row, index)
                                            : resolveTemplateValue(field.value, row, index)

                                        return (
                                          <div
                                            key={field.label}
                                            className={`users-table__detail-row${
                                              field.kind === 'chips'
                                                ? ' users-table__detail-row--stacked'
                                                : ''
                                            }`}
                                          >
                                            <dt className="users-table__detail-label">
                                              {field.label}
                                            </dt>
                                            <dd className="users-table__detail-field">
                                              {renderDetailValue(fieldValue)}
                                            </dd>
                                          </div>
                                        )
                                      })}
                                    </dl>
                                  </section>
                                ))}
                              </div>
                            ) : null}

                            {actions.length > 0 ? (
                              <div className="users-table__accordion-actions">
                                {actions.map((action) => {
                                  if (action.hidden?.(row, index)) {
                                    return null
                                  }

                                  const Icon = action.icon

                                  return (
                                    <CreateButton
                                      key={action.key ?? action.label}
                                      variant="accordion"
                                      tone={action.variant === 'danger' ? 'danger' : 'default'}
                                      type="button"
                                      disabled={action.disabled?.(row, index) ?? action.disabled}
                                      onClick={(event) => {
                                        event.stopPropagation()
                                        action.onClick?.(row, index, event)
                                      }}
                                    >
                                      {Icon ? <Icon size={16} aria-hidden="true" /> : null}
                                      {action.label}
                                    </CreateButton>
                                  )
                                })}
                              </div>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </Fragment>
                )
              })
            ) : (
              <TableRow>
                <TableCell colSpan={colSpan}>
                  <div className="users-table__empty">{resolvedEmptyMessage}</div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Box>

      {hasMobileCard ? (
        <div className="users-table-mobile">
          {displayRows.length > 0 ? (
            <div
              className={joinClassNames(
                'users-table-mobile__cards',
                mobileCardSurface === 'embedded' ? 'users-table-mobile__cards--embedded' : '',
              )}
            >
              {displayRows.map((row, index) => {
                const rowKey = String(getRowId(row, index))
                const rowRenderKey = rowRenderKeys[index] ?? rowKey
                const cardProps = buildMobileCardProps({
                  mobileCard,
                  row,
                  index,
                  rowKey,
                  columns,
                  detail,
                  actions,
                  onRowClick,
                  defaultSurface: mobileCardSurface,
                })

                return <DetailCard key={rowRenderKey} {...cardProps} />
              })}
            </div>
          ) : (
            <div className="users-table__empty">{resolvedEmptyMessage}</div>
          )}
        </div>
      ) : null}

      {hasPagination ? (
        <footer
          className="users-table-pagination-shell"
          aria-label={paginationConfig.ariaLabel ?? `${tableLabel} pagination`}
        >
          <TablePagination
            id={idPrefix}
            component="div"
            className="users-table-pagination"
            count={totalRows}
            page={currentPage - 1}
            onPageChange={handleTablePageChange}
            rowsPerPage={effectivePageSize}
            onRowsPerPageChange={handleTableRowsPerPageChange}
            rowsPerPageOptions={rowsPerPageOptions}
            labelRowsPerPage={paginationConfig.pageSizeLabel ?? 'Rows per page'}
            slotProps={{
              select: {
                MenuProps: {
                  anchorOrigin: { vertical: 'top', horizontal: 'left' },
                  transformOrigin: { vertical: 'bottom', horizontal: 'left' },
                },
              },
            }}
            labelDisplayedRows={
              paginationConfig.summary
                ? () => paginationConfig.summary
                : ({ from, to, count }) => `${from}–${to} of ${count}`
            }
            getItemAriaLabel={(type) =>
              type === 'previous'
                ? (paginationConfig.previousLabel ?? 'Previous')
                : (paginationConfig.nextLabel ?? 'Next')
            }
            aria-label={paginationConfig.ariaLabel ?? `${tableLabel} pagination`}
          />

          <div className="users-table-pagination-mobile">
            <span aria-live="polite">
              {totalPages > 1
                ? `${(currentPage - 1) * effectivePageSize + 1}–${Math.min(currentPage * effectivePageSize, totalRows)} dari ${totalRows}`
                : (paginationConfig.summary ?? `${totalRows} data`)}
            </span>
            {totalPages > 1 ? (
              <div className="users-table-pagination-mobile__nav">
                <button
                  type="button"
                  aria-label="Halaman sebelumnya"
                  disabled={currentPage <= 1}
                  onClick={() => handleMobilePageChange(handlePreviousPage)}
                >
                  <ChevronLeft size={20} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Halaman berikutnya"
                  disabled={currentPage >= totalPages}
                  onClick={() => handleMobilePageChange(handleNextPage)}
                >
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </div>
        </footer>
      ) : null}
    </div>
  )
}

export default DataTable
