import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import api from '../../../../services/api.js';
import DataTableVendorBanks from '../../../../components/table/master-table/vendor-banks/DataTableVendorBanks.jsx';
import SearchFrp from '../../../../mobile/search-mobile/SearchFrp.jsx';
import ButtonFilterFrp from '../../../../components/button/button-frp/ButtonFilterFrp.jsx';
import VendorMasterFilter from '../VendorMasterFilter.jsx';

// Button Vendor Banks
import Switch from '../../../../components/forms/Switch.jsx';
import ButtonCreateVendorBanks from '../../../../components/button/button-vendor-banks/ButtonCreateVendorBanks.jsx';

// Dialog Vendor Banks
import DialogEditVendorBanks from '../../../../components/Dialog/dialog-vendor-banks/DialogEditVendorBanks.jsx';

const initialFilters = { is_active: '', bank_id: '', is_primary: '' }

const statusFilterField = {
  name: 'is_active',
  label: 'Status',
  allLabel: 'All Status',
  options: [
    { value: '1', label: 'Aktif' },
    { value: '0', label: 'Nonaktif' },
  ],
}

const primaryFilterField = {
  name: 'is_primary',
  label: 'Primary',
  allLabel: 'All Primary',
  options: [
    { value: '1', label: 'Primary' },
    { value: '0', label: 'Secondary' },
  ],
}

const BANK_PAGE_SIZE = 100

async function fetchAllBanks(options) {
  const banks = []

  for (let page = 1; ; page += 1) {
    const response = await api.banks.list({ page, limit: BANK_PAGE_SIZE }, options)

    banks.push(...getRowsFromResponse(response))

    if (page >= (Number(response?.meta?.totalPages) || 1)) {
      return banks
    }
  }
}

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

function getVendorBanksFromResponse(response) {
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

function updateVendorBanksStatus(currentVendorBanks, banksId, isActive, updatedBanks) {
  return currentVendorBanks.map((vendorBanks) => {
    if (String(vendorBanks?.id) !== String(banksId)) {
      return vendorBanks
    }

    return {
      ...vendorBanks,
      ...(updatedBanks ?? {}),
      is_active: updatedBanks?.is_active ?? isActive,
    }
  })
}

function updateVendorBanksRecord(currentVendorBanks, banksId, updatedBanks) {
  return currentVendorBanks.map((vendorBanks) =>
    String(vendorBanks?.id) === String(banksId)
      ? {
          ...vendorBanks,
          ...updatedBanks,
        }
      : vendorBanks,
  )
}

function VendorBanksPage(props) {
  const outletContext = useOutletContext() ?? {}
  const activePage = props.activePage ?? outletContext.activePage
  const searchQuery = props.searchQuery ?? outletContext.searchQuery ?? ''
  const baseSearchProps = props.searchProps ?? outletContext.searchProps
  const searchProps = baseSearchProps
    ? { ...baseSearchProps, placeholder: 'Cari vendor, bank...', ariaLabel: 'Cari vendor banks' }
    : undefined
  const pageTitle = activePage?.title ?? 'Vendor Banks Account'
  const pageEyebrow = activePage?.eyebrow ?? 'Master Data'
  const [vendorBanks, setVendorBanks] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [updatingStatusIds, setUpdatingStatusIds] = useState(() => new Set())
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)
  const [isFilterOpen, setIsFilterOpen] = useState(false)
  const [filters, setFilters] = useState(initialFilters)
  const [bankOptions, setBankOptions] = useState([])
  const [selectedVendorBanks, setSelectedVendorBanks] = useState(null)

  const hasActiveFilter = Object.values(filters).some((value) => value !== '')
  const filterFields = [
    statusFilterField,
    { name: 'bank_id', label: 'Bank', allLabel: 'All Bank', options: bankOptions },
    primaryFilterField,
  ]

  useEffect(() => {
    const controller = new AbortController()

    async function loadBankOptions() {
      try {
        const banks = await fetchAllBanks({ signal: controller.signal })

        setBankOptions(banks.map((bank) => ({ value: String(bank.id), label: bank.name })))
      } catch (error) {
        if (!controller.signal.aborted) {
          setErrorMessage(error.message || 'Gagal memuat pilihan bank.')
        }
      }
    }

    loadBankOptions()

    return () => controller.abort()
  }, [])

  useEffect(() => {
    const controller = new AbortController()

    async function loadVendorBanks() {
      setIsLoading(true)
      setErrorMessage('')

      try {
        const response = await api.vendorBankAccounts.list(
          {
            page: 1,
            limit: 100,
            q: searchQuery,
            ...filters,
          },
          {
            signal: controller.signal,
          },
        )

        setVendorBanks(getRowsFromResponse(response))
      } catch (error) {
        if (error.name === 'AbortError') {
          return
        }

        setVendorBanks([])
        setErrorMessage(error.message || 'Gagal memuat data vendor banks.')
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }

    loadVendorBanks()

    return () => controller.abort()
  }, [searchQuery, filters, reloadToken])

  const updateFilter = (filterName, value) => {
    setFilters((currentFilters) => ({ ...currentFilters, [filterName]: value }))
  }

  // Baris yang diubah bisa tidak lagi cocok dengan filter aktif, jadi muat ulang dari server.
  const reloadFilteredRows = () => {
    if (hasActiveFilter) {
      setReloadToken((currentValue) => currentValue + 1)
    }
  }

  const handleVendorBanksCreated = () => {
    setReloadToken((currentValue) => currentValue + 1)
  }

  const openEditDialog = (vendorBanks) => {
    setSelectedVendorBanks(vendorBanks)
    setIsEditDialogOpen(true)
  }

  const closeEditDialog = () => {
    setIsEditDialogOpen(false)
    setSelectedVendorBanks(null)
  }

  const handleVendorBanksUpdated = async (response) => {
    const updatedVendorBanks = getVendorBanksFromResponse(response)

    if (updatedVendorBanks?.id !== undefined && updatedVendorBanks?.id !== null) {
      setVendorBanks((currentBanks) =>
        updateVendorBanksRecord(currentBanks, updatedVendorBanks.id, updatedVendorBanks),
      )
    } else if (selectedVendorBanks?.id !== undefined && selectedVendorBanks?.id !== null) {
      setReloadToken((currentValue) => currentValue + 1)
    }

    reloadFilteredRows()
    closeEditDialog()
  }

  const handleVendorBanksStatusChange = async (vendorBanks, nextIsActive) => {
    const vendorBanksId = vendorBanks?.id

    if (vendorBanksId === undefined || vendorBanksId === null) {
      return
    }

    const banksIdKey = String(vendorBanksId)
    const normalizedIsActive = nextIsActive ? 1 : 0

    setErrorMessage('')
    setUpdatingStatusIds((currentIds) => new Set(currentIds).add(banksIdKey))
    setVendorBanks((currentVendorBanks) =>
      updateVendorBanksStatus(currentVendorBanks, vendorBanksId, normalizedIsActive),
    )

    try {
      const response = await api.vendorBankAccounts.updateStatus(vendorBanksId, normalizedIsActive)
      const updatedVendorBanks = getVendorBanksFromResponse(response)

      if (updatedVendorBanks) {
        setVendorBanks((currentVendorBanks) =>
          updateVendorBanksStatus(currentVendorBanks, vendorBanksId, normalizedIsActive, updatedVendorBanks),
        )
      }

      reloadFilteredRows()
    } catch (error) {
      setVendorBanks((currentVendorBanks) =>
        currentVendorBanks.map((currentVendorBanks) =>
          String(currentVendorBanks?.id) === banksIdKey ? vendorBanks : currentVendorBanks,
        ),
      )
      setErrorMessage(error.message || 'Gagal memperbarui status banks.')
    } finally {
      setUpdatingStatusIds((currentIds) => {
        const nextIds = new Set(currentIds)
        nextIds.delete(banksIdKey)
        return nextIds
      })
    }
  }

  const emptyMessage = isLoading
    ? 'Memuat data Vendor Banks...'
    : errorMessage ||
      (hasActiveFilter
        ? 'Data tidak ditemukan untuk filter yang dipilih.'
        : searchQuery
          ? 'Data tidak ditemukan. Coba pakai kata kunci lain.'
          : 'Belum ada data.')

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

        <div className="users-table-card__actions" style={{ alignItems: 'center', flexWrap: 'nowrap' }}>
          <SearchFrp searchProps={searchProps} variant="desktop" />
          <ButtonFilterFrp
            label={isFilterOpen ? 'Tutup filter' : 'Buka filter'}
            dialogId="vendor-banks-filter"
            dialogLabel="Filter Vendor Banks"
            isOpen={isFilterOpen}
            isActive={hasActiveFilter}
            onClose={() => setIsFilterOpen(false)}
            onClick={() => setIsFilterOpen((isOpen) => !isOpen)}
          >
            <VendorMasterFilter
              fields={filterFields}
              filters={filters}
              isActive={hasActiveFilter}
              onFilterChange={updateFilter}
              onReset={() => setFilters(initialFilters)}
            />
          </ButtonFilterFrp>
          <ButtonCreateVendorBanks
            dialogProps={{
              onCreated: handleVendorBanksCreated,
            }}
          >
            Create
          </ButtonCreateVendorBanks>
        </div>
      </div>

      <SearchFrp searchProps={searchProps} />

      <DataTableVendorBanks
        rows={vendorBanks}
        tableLabel={`${pageTitle} table`}
        emptyMessage={emptyMessage}
        SwitchComponent={Switch}
        onEdit={openEditDialog}
        isStatusUpdating={(vendorBanks) => updatingStatusIds.has(String(vendorBanks?.id))}
        onStatusChange={handleVendorBanksStatusChange}
      />

      <DialogEditVendorBanks
        isOpen={isEditDialogOpen}
        title={`Edit ${selectedVendorBanks?.account_name ?? 'Vendor Bank Account'}`}
        vendorBanks={selectedVendorBanks}
        onClose={closeEditDialog}
        onUpdated={handleVendorBanksUpdated}
      />
    </section>

  )
}

export default VendorBanksPage
