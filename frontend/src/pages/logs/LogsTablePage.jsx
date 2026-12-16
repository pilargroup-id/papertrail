import { useEffect, useState } from 'react'
import Alert from '@mui/material/Alert'
import { useOutletContext } from 'react-router-dom'

import SearchLogs from '../../mobile/search-mobile/SearchLogs.jsx'
import LogsFilter from './LogsFilter.jsx'

const DEFAULT_PAGE_SIZE = 50
// Backend membatasi maksimal 100 baris per halaman.
const PAGE_SIZE_OPTIONS = [25, 50, 100]

// Kerangka bersama halaman log: pencarian, filter, dan pagination diproses di server.
// resource, initialFilters, getFields, dan toParams harus berupa referensi stabil (konstanta modul).
function LogsTablePage({
  title,
  idPrefix,
  searchPlaceholder,
  resource,
  initialFilters,
  getFields,
  toParams,
  TableComponent,
}) {
  const { searchQuery = '', searchProps: baseSearchProps, isAuthLoading = false } =
    useOutletContext() ?? {}
  const searchProps = baseSearchProps
    ? { ...baseSearchProps, placeholder: searchPlaceholder, ariaLabel: `Cari ${title}` }
    : undefined

  const [filters, setFilters] = useState(initialFilters)
  const [filterOptions, setFilterOptions] = useState({})
  const [filterOptionsError, setFilterOptionsError] = useState('')
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [pageState, setPageState] = useState({ key: '', page: 1 })
  const [rows, setRows] = useState([])
  const [meta, setMeta] = useState({ total: 0, totalPages: 1 })
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  // Nomor halaman hanya berlaku untuk kombinasi query yang sama; selain itu kembali ke halaman 1.
  const queryKey = JSON.stringify([filters, searchQuery, pageSize])
  const page = pageState.key === queryKey ? pageState.page : 1
  const goToPage = (nextPage) => setPageState({ key: queryKey, page: nextPage })

  useEffect(() => {
    if (isAuthLoading) {
      return undefined
    }

    const controller = new AbortController()

    async function loadFilterOptions() {
      try {
        const response = await resource.filterOptions({ signal: controller.signal })

        if (!controller.signal.aborted) {
          setFilterOptions(response?.data ?? {})
          setFilterOptionsError('')
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setFilterOptionsError(error.message || 'Gagal memuat pilihan filter.')
        }
      }
    }

    loadFilterOptions()

    return () => controller.abort()
  }, [isAuthLoading, resource])

  useEffect(() => {
    if (isAuthLoading) {
      return undefined
    }

    const controller = new AbortController()

    async function loadLogs() {
      setIsLoading(true)
      setErrorMessage('')

      try {
        const response = await resource.list(
          { ...toParams(filters), page, limit: pageSize, search: searchQuery },
          { signal: controller.signal },
        )

        if (controller.signal.aborted) {
          return
        }

        setRows(Array.isArray(response?.data) ? response.data : [])
        setMeta({
          total: Number(response?.meta?.total ?? 0),
          totalPages: Number(response?.meta?.totalPages ?? 1),
        })
      } catch (error) {
        if (controller.signal.aborted) {
          return
        }

        setRows([])
        setMeta({ total: 0, totalPages: 1 })
        setErrorMessage(error.message || `Gagal memuat ${title}.`)
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }

    loadLogs()

    return () => controller.abort()
  }, [isAuthLoading, resource, toParams, filters, page, pageSize, searchQuery, title])

  const hasActiveFilter = Object.values(filters).some(Boolean)
  const emptyMessage = isAuthLoading
    ? 'Memuat profil auth...'
    : isLoading
      ? 'Memuat data logs...'
      : errorMessage ||
        (hasActiveFilter
          ? 'Data tidak ditemukan untuk filter yang dipilih.'
          : searchQuery
            ? 'Data tidak ditemukan. Coba pakai kata kunci lain.'
            : 'Belum ada data.')

  const renderFilter = (variant) => (
    <LogsFilter
      dialogId={`${idPrefix}-${variant}-filter`}
      dialogLabel={`Filter ${title}`}
      fields={getFields(filterOptions)}
      filters={filters}
      isActive={hasActiveFilter}
      onFilterChange={(name, value) => setFilters((current) => ({ ...current, [name]: value }))}
      onReset={() => setFilters(initialFilters)}
    />
  )

  return (
    <section
      className="dashboard-panel users-table-card parents-table-card frp-page logs-page"
      aria-label={title}
    >
      <div className="users-table-card__header">
        <div>
          <p className="dashboard-panel__eyebrow">Audit Trail</p>
          <h1 className="dashboard-panel__title">{title}</h1>
        </div>

        <div className="users-table-card__actions frp-page__desktop-actions">
          <SearchLogs searchProps={searchProps} variant="desktop" />
          {renderFilter('desktop')}
        </div>
      </div>

      <SearchLogs searchProps={searchProps}>{renderFilter('mobile')}</SearchLogs>

      {filterOptionsError && !errorMessage ? (
        <Alert severity="warning" onClose={() => setFilterOptionsError('')}>
          {`Pilihan filter gagal dimuat: ${filterOptionsError}`}
        </Alert>
      ) : null}

      <div className="frp-page__table-section">
        <TableComponent
          rows={rows}
          tableLabel={`${title} table`}
          emptyMessage={emptyMessage}
          tableWrapperStyle={{ marginTop: '0.65rem' }}
          pagination={{
            currentPage: page,
            pageSize,
            pageSizeOptions: PAGE_SIZE_OPTIONS,
            totalRows: meta.total,
            totalPages: meta.totalPages,
            onPrevious: () => goToPage(Math.max(1, page - 1)),
            onNext: () => goToPage(Math.min(meta.totalPages, page + 1)),
            onPageSizeChange: setPageSize,
          }}
        />
      </div>
    </section>
  )
}

export default LogsTablePage
