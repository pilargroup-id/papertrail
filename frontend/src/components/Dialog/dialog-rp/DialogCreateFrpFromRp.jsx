import { useEffect, useRef, useState } from 'react'

import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Drawer from '@mui/material/Drawer'
import IconButton from '@mui/material/IconButton'
import Stack from '@mui/material/Stack'
import MuiTextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import AddRoundedIcon from '@mui/icons-material/AddRounded'

import api from '../../../services/api.js'
import {
  FORM_DRAFT_KEYS,
  clearFormDraft,
  loadFormDraft,
  saveFormDraft,
} from '../../../services/formDraftStorage.js'
import { XClose } from '../../layoute/TemplateIcons.jsx'
import DialogConfirmDraft from '../DialogConfirmDraft.jsx'
import DraftRestoredBanner from '../DraftRestoredBanner.jsx'
import TabsInformation from '../dialog-frp/tabs-create-frp/TabsInformation.jsx'
import TabsVendor from '../dialog-frp/tabs-create-frp/TabsVendor.jsx'
import RpFieldHint from '../dialog-frp/tabs-create-frp/RpFieldHint.jsx'
import FrpItemsFromRpSection from './tabs-create-frp-from-rp/FrpItemsFromRpSection.jsx'
import RpReferencePreview from './tabs-create-frp-from-rp/RpReferencePreview.jsx'
import {
  createNewFrpItem,
  formatRupiah,
  getItemFrpAmount,
  mapBudgetOptions,
  mapRpItemsToFormItems,
} from './tabs-create-frp-from-rp/frpItemsFromRpUtils.js'
import { formatDateValue } from './tabs-details-rp/detailRpUtils.jsx'

const getTodayDateValue = () => {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const date = String(today.getDate()).padStart(2, '0')

  return `${year}-${month}-${date}`
}

const createInitialFormValues = () => ({
  frp_date: getTodayDateValue(),
  description: '',
  vendor_id: '',
  vendor_bank_account_id: '',
  internal_po_number: '',
  external_document_type_id: '',
  external_document_number: '',
  payment_method_id: '',
  payment_date: '',
  destination_bank_name: '',
  destination_bank_account: '',
  destination_bank_account_name: '',
  document_type_ids: [],
  notes: '',
})

function serializeDraftValues(formValues, items) {
  return JSON.stringify({ formValues, items })
}

// Draf disimpan per RP agar isian satu RP tidak terbawa ke RP lain.
function getFrpFromRpDraftKey(rpId) {
  return `${FORM_DRAFT_KEYS.FRP_FROM_RP_CREATE}:${rpId}`
}

function normalizeDraftFormValues(values) {
  return {
    ...createInitialFormValues(),
    ...values,
    document_type_ids: Array.isArray(values?.document_type_ids)
      ? values.document_type_ids.map(String)
      : [],
  }
}

// Data item RP selalu diambil dari RP terbaru; dari draf hanya FRP Amount-nya.
function restoreDraftItems(draftItems, rpItems, budgetOptions) {
  if (!Array.isArray(draftItems)) {
    return rpItems
  }

  return draftItems.flatMap((draftItem) => {
    if (draftItem?.source === 'new') {
      const isBudgetUnavailable =
        budgetOptions.length > 0 &&
        !budgetOptions.some((option) => String(option.value) === String(draftItem.budgetId))

      return [
        {
          ...createNewFrpItem(),
          ...draftItem,
          budgetId: isBudgetUnavailable ? '' : draftItem.budgetId,
        },
      ]
    }

    const rpItem = rpItems.find((item) => String(item.rpItemId) === String(draftItem?.rpItemId))

    return rpItem ? [{ ...rpItem, frpAmount: draftItem.frpAmount ?? '' }] : []
  })
}

const createInitialAttachmentDraft = () => ({
  files: [],
  documentTypeId: '',
})

const createAttachmentFileDraft = (file) => ({
  id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2)}`,
  file,
  previewUrl: URL.createObjectURL(file),
})

const initialRequesterInfo = {
  company: '',
  division: '',
  request_by: '',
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

function getFirstValue(source, keys, fallback = '') {
  const matchedKey = keys.find((key) => source?.[key] !== undefined && source?.[key] !== null)

  if (!matchedKey) {
    return fallback
  }

  return source[matchedKey]
}

function mapVendorOptions(vendors) {
  return vendors.map((vendor) => {
    const id = getFirstValue(vendor, ['id', 'vendor_id'])
    const code = getFirstValue(vendor, ['code', 'vendor_code'])
    const name = getFirstValue(vendor, ['name', 'vendor_name'], `Vendor #${id ?? '-'}`)

    return {
      value: id,
      label: [code, name].filter(Boolean).join(' - '),
      meta: vendor,
    }
  })
}

function mapVendorBankOptions(accounts) {
  return accounts.map((account) => {
    const id = getFirstValue(account, ['id', 'vendor_bank_account_id'])
    const bankName = getFirstValue(account, ['bank_name', 'bank_name_snapshot', 'bank'])
    const bankCode = getFirstValue(account, ['bank_code', 'bank_code_snapshot'])
    const accountNumber = getFirstValue(account, ['account_number', 'bank_account_number'])
    const accountName = getFirstValue(account, ['account_name', 'bank_account_name'])
    const label =
      [bankCode || bankName, accountNumber, accountName].filter(Boolean).join(' - ') ||
      `Vendor bank #${id ?? '-'}`

    return {
      value: id,
      label,
      vendorId: getFirstValue(account, ['vendor_id']),
      meta: {
        bankName: bankName || bankCode,
        accountNumber,
        accountName,
      },
    }
  })
}

function mapCodeNameOptions(rows, fallbackName) {
  return rows.map((row) => {
    const id = getFirstValue(row, ['id'])
    const code = getFirstValue(row, ['code'])
    const name = getFirstValue(row, ['name'], `${fallbackName} #${id ?? '-'}`)

    return {
      value: id,
      label: [code, name].filter(Boolean).join(' - '),
    }
  })
}

function mapNameOptions(rows, fallbackName) {
  return rows.map((row) => {
    const id = getFirstValue(row, ['id'])
    const name = getFirstValue(row, ['name'], `${fallbackName} #${id ?? '-'}`)

    return {
      value: id,
      label: name,
    }
  })
}

const DEFAULT_FRP_DOCUMENT_TYPE_NAME = 'form request payment'

// Required Documents default: tipe dokumen "Form request payment" langsung tercentang.
function getDefaultDocumentTypeIds(options) {
  const defaultOption = options.find(
    (option) =>
      String(option.label ?? '')
        .trim()
        .toLowerCase() === DEFAULT_FRP_DOCUMENT_TYPE_NAME,
  )

  return defaultOption ? [String(defaultOption.value)] : []
}

function getAuthUser(response) {
  return response?.data?.data ?? response?.data ?? response ?? {}
}

function getPrimaryItem(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return null
  }

  return items.find((item) => Number(item?.is_primary) === 1) || items[0]
}

function getUserRequesterInfo(user = {}) {
  const primaryCompany = getPrimaryItem(user.companies)
  const primaryDepartment = getPrimaryItem(user.departments)
  const companyName = user.company ?? primaryCompany?.name ?? primaryCompany?.company_name
  const departmentCode = user.department_code ?? primaryDepartment?.code
  const departmentName =
    user.department ?? primaryDepartment?.name ?? primaryDepartment?.department_name

  return {
    company: companyName ?? '',
    division: [departmentCode, departmentName].filter(Boolean).join(' - '),
    request_by: user.name ?? user.full_name ?? user.username ?? '',
  }
}

function getRpDetailFromResponse(response) {
  const candidates = [response?.data?.data, response?.data, response]

  return (
    candidates.find(
      (candidate) => candidate && typeof candidate === 'object' && !Array.isArray(candidate),
    ) ?? null
  )
}

function toDateInputValue(value) {
  if (value === undefined || value === null || value === '') {
    return ''
  }

  const dateValue = String(value).slice(0, 10)

  return /^\d{4}-\d{2}-\d{2}$/.test(dateValue) ? dateValue : ''
}

function toAmountInputValue(value) {
  const numberValue = Number(value)

  return Number.isFinite(numberValue) ? String(numberValue) : ''
}

function ensureVendorOption(options, rpDetail) {
  const vendorId = rpDetail?.vendor_id

  if (!vendorId || options.some((option) => String(option.value) === String(vendorId))) {
    return options
  }

  return [
    ...options,
    {
      value: vendorId,
      label: rpDetail?.vendor_name_snapshot || `Vendor #${vendorId}`,
      meta: { id: vendorId, name: rpDetail?.vendor_name_snapshot },
    },
  ]
}

function getCreatedFrpId(response) {
  return response?.data?.id ?? response?.data?.data?.id ?? response?.id ?? ''
}

function getResponseData(response) {
  return response?.data?.data ?? response?.data ?? response ?? {}
}

function getResponseItems(response) {
  const data = getResponseData(response)

  if (Array.isArray(data?.items)) {
    return data.items
  }

  if (Array.isArray(response?.items)) {
    return response.items
  }

  return []
}

function hasHeader(headers, headerName) {
  return Object.keys(headers).some((key) => key.toLowerCase() === headerName.toLowerCase())
}

function getSignedUploadHeaders(uploadItem, file) {
  const headers = {
    ...(uploadItem?.headers || {}),
  }

  if (!hasHeader(headers, 'Content-Type')) {
    headers['Content-Type'] = uploadItem?.mime_type || file?.type || 'application/octet-stream'
  }

  return headers
}

function normalizeDocumentTypeId(documentTypeId) {
  if (documentTypeId === '' || documentTypeId === undefined || documentTypeId === null) {
    return null
  }

  const numericDocumentTypeId = Number(documentTypeId)

  return Number.isFinite(numericDocumentTypeId) ? numericDocumentTypeId : documentTypeId
}

async function uploadCreatedFrpAttachment(frpId, attachment, documentTypeId) {
  const file = attachment?.file
  let uploadItem = null

  if (!file) {
    throw new Error('File attachment tidak tersedia.')
  }

  try {
    const signResponse = await api.frp.attachments.signUpload(frpId, {
      document_type_id: normalizeDocumentTypeId(documentTypeId),
      original_file_name: file.name,
      mime_type: file.type || 'application/octet-stream',
      file_size: file.size,
    })
    uploadItem = getResponseItems(signResponse)[0]

    if (!uploadItem?.upload_url) {
      throw new Error('URL upload attachment tidak tersedia.')
    }

    try {
      await api.frp.attachments.uploadToStorage(uploadItem.upload_url, file, {
        method: uploadItem.method || 'PUT',
        headers: getSignedUploadHeaders(uploadItem, file),
      })
    } catch {
      await api.frp.attachments.uploadViaBackend(frpId, uploadItem.attachment_id, file)
    }

    const confirmResponse = await api.frp.attachments.confirm(frpId, {
      attachment_id: uploadItem.attachment_id,
      checksum: null,
    })
    const confirmedAttachment = getResponseItems(confirmResponse)[0]
    const uploadStatus = String(
      confirmedAttachment?.upload_status ?? confirmedAttachment?.status ?? '',
    ).toUpperCase()

    if (uploadStatus && uploadStatus !== 'UPLOADED') {
      throw new Error('Attachment belum berhasil dikonfirmasi.')
    }

    return confirmedAttachment
  } catch (error) {
    if (uploadItem?.attachment_id) {
      try {
        await api.frp.attachments.cancel(frpId, uploadItem.attachment_id)
      } catch {
        // Ignore cleanup errors so the original upload problem stays visible.
      }
    }

    throw error
  }
}

function DialogCreateFrpFromRp({
  isOpen = false,
  eyebrow = 'Form request payment',
  title = 'Convert RP To FRP',
  rp = null,
  onClose,
  onCreated,
}) {
  const [formValues, setFormValues] = useState(createInitialFormValues)
  const [items, setItems] = useState([])
  const [rpDetail, setRpDetail] = useState(null)
  const [budgetOptions, setBudgetOptions] = useState([])
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [vendorOptions, setVendorOptions] = useState([])
  const [vendorBankOptions, setVendorBankOptions] = useState([])
  const [externalDocumentTypeOptions, setExternalDocumentTypeOptions] = useState([])
  const [paymentMethodOptions, setPaymentMethodOptions] = useState([])
  const [frpDocumentTypeOptions, setFrpDocumentTypeOptions] = useState([])
  const [requesterInfo, setRequesterInfo] = useState(initialRequesterInfo)
  const [isOptionsLoading, setIsOptionsLoading] = useState(false)
  const [optionsError, setOptionsError] = useState('')
  const [attachmentDraft, setAttachmentDraft] = useState(createInitialAttachmentDraft)
  const [isCloseConfirmOpen, setIsCloseConfirmOpen] = useState(false)
  const [restoredDraft, setRestoredDraft] = useState(null)
  const attachmentFilesRef = useRef([])
  // Null selama data belum selesai dimuat, sehingga dialog bisa langsung ditutup.
  const baselineValuesRef = useRef(null)
  const draftUserIdRef = useRef('')

  const revokeAttachmentPreviewUrls = (files = attachmentFilesRef.current) => {
    files.forEach((item) => {
      if (item.previewUrl) {
        URL.revokeObjectURL(item.previewUrl)
      }
    })
  }

  const resetDialogState = () => {
    revokeAttachmentPreviewUrls()
    setFormValues(createInitialFormValues())
    setItems([])
    setRpDetail(null)
    setBudgetOptions([])
    setFieldErrors({})
    setSubmitError('')
    setIsSubmitting(false)
    setVendorOptions([])
    setVendorBankOptions([])
    setExternalDocumentTypeOptions([])
    setPaymentMethodOptions([])
    setFrpDocumentTypeOptions([])
    setRequesterInfo(initialRequesterInfo)
    setIsOptionsLoading(false)
    setOptionsError('')
    setAttachmentDraft(createInitialAttachmentDraft())
    setIsCloseConfirmOpen(false)
    setRestoredDraft(null)
    baselineValuesRef.current = null
  }

  const handleClose = () => {
    if (isSubmitting) {
      return
    }

    resetDialogState()
    onClose?.()
  }

  const hasUnsavedChanges = () =>
    baselineValuesRef.current !== null &&
    (serializeDraftValues(formValues, items) !== baselineValuesRef.current ||
      attachmentDraft.files.length > 0)

  const requestClose = () => {
    if (isSubmitting) {
      return
    }

    if (!hasUnsavedChanges()) {
      handleClose()
      return
    }

    setIsCloseConfirmOpen(true)
  }

  const handleSaveDraftAndClose = () => {
    const isSaved = saveFormDraft(getFrpFromRpDraftKey(rp.id), draftUserIdRef.current, {
      formValues,
      items,
    })

    if (!isSaved) {
      setIsCloseConfirmOpen(false)
      setSubmitError('Draf gagal disimpan di peramban ini. Silakan coba lagi atau kirim FRP.')
      return
    }

    handleClose()
  }

  const handleDiscardAndClose = () => {
    if (restoredDraft) {
      clearFormDraft(getFrpFromRpDraftKey(rp.id), draftUserIdRef.current)
    }

    handleClose()
  }

  const handleDiscardRestoredDraft = () => {
    const initialValues = {
      ...createInitialFormValues(),
      document_type_ids: getDefaultDocumentTypeIds(frpDocumentTypeOptions),
    }
    const initialItems = mapRpItemsToFormItems(rpDetail?.items)

    clearFormDraft(getFrpFromRpDraftKey(rp.id), draftUserIdRef.current)
    baselineValuesRef.current = serializeDraftValues(initialValues, initialItems)
    setFormValues(initialValues)
    setItems(initialItems)
    setFieldErrors({})
    setSubmitError('')
    setRestoredDraft(null)
    setAttachmentDraft((currentDraft) => ({
      ...currentDraft,
      documentTypeId: initialValues.document_type_ids[0] || '',
    }))
  }

  const updateValue = (fieldName, value) => {
    setFormValues((currentValues) => ({
      ...currentValues,
      [fieldName]: value,
    }))

    setFieldErrors((currentErrors) => {
      if (!currentErrors[fieldName]) {
        return currentErrors
      }

      return {
        ...currentErrors,
        [fieldName]: '',
      }
    })
  }

  const updateDocumentTypeIds = (value) => {
    const normalizedValue = value.map(String)

    updateValue('document_type_ids', normalizedValue)
    setAttachmentDraft((currentDraft) => {
      const currentDocumentTypeId = String(currentDraft.documentTypeId || '')

      if (normalizedValue.length === 0) {
        return currentDraft
      }

      if (currentDocumentTypeId && normalizedValue.includes(currentDocumentTypeId)) {
        return currentDraft
      }

      return {
        ...currentDraft,
        documentTypeId: normalizedValue[0] || '',
      }
    })
  }

  const updateAttachmentDocumentType = (value) => {
    setAttachmentDraft((currentDraft) => ({
      ...currentDraft,
      documentTypeId: value,
    }))

    setFieldErrors((currentErrors) => ({
      ...currentErrors,
      attachment_document_type_id: '',
    }))
  }

  const updateAttachmentFile = (files) => {
    const maxFileSize = 10 * 1024 * 1024
    const selectedFiles = Array.from(files ?? [])

    if (selectedFiles.length === 0) {
      return
    }

    const oversizedFiles = selectedFiles.filter((file) => file.size > maxFileSize)

    if (oversizedFiles.length > 0) {
      setFieldErrors((currentErrors) => ({
        ...currentErrors,
        attachment_file: 'Ukuran setiap attachment maksimal 10 MB.',
      }))
      return
    }

    setAttachmentDraft((currentDraft) => ({
      ...currentDraft,
      files: [...currentDraft.files, ...selectedFiles.map(createAttachmentFileDraft)],
      documentTypeId:
        currentDraft.documentTypeId || formValues.document_type_ids.map(String)[0] || '',
    }))

    setFieldErrors((currentErrors) => ({
      ...currentErrors,
      attachment_file: '',
    }))
  }

  const removeAttachmentDraft = (attachmentId) => {
    setAttachmentDraft((currentDraft) => {
      const removedFiles = currentDraft.files.filter((item) => item.id === attachmentId)
      revokeAttachmentPreviewUrls(removedFiles)

      return {
        ...currentDraft,
        files: currentDraft.files.filter((item) => item.id !== attachmentId),
      }
    })

    setFieldErrors((currentErrors) => ({
      ...currentErrors,
      attachment_file: '',
    }))
  }

  const previewAttachmentDraft = (previewUrl) => {
    if (!previewUrl) {
      return
    }

    window.open(previewUrl, '_blank', 'noopener,noreferrer')
  }

  // Error item dikunci per index, jadi semua error item dibersihkan saat susunan item berubah.
  const clearItemErrors = (predicate = () => true) => {
    setFieldErrors((currentErrors) => {
      const nextErrors = { ...currentErrors, items: '' }

      Object.keys(nextErrors).forEach((key) => {
        if (key.startsWith('items.') && predicate(key)) {
          nextErrors[key] = ''
        }
      })

      return nextErrors
    })
  }

  const updateItem = (index, patch) => {
    setItems((currentItems) =>
      currentItems.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    )

    const fieldKeyMap = {
      frpAmount: 'frp_amount',
      budgetId: 'budget_id',
      quantity: 'quantity',
      unitPrice: 'unit_price',
    }
    const errorKeys = Object.keys(patch).map((key) => `items.${index}.${fieldKeyMap[key] ?? key}`)

    clearItemErrors((key) => errorKeys.includes(key))
  }

  const addNewItem = () => {
    setItems((currentItems) => [...currentItems, createNewFrpItem()])
    clearItemErrors(() => false)
  }

  const removeItem = (index) => {
    setItems((currentItems) => currentItems.filter((_, itemIndex) => itemIndex !== index))
    clearItemErrors()
  }

  const restoreRpItem = (rpItemId) => {
    const rpItem = mapRpItemsToFormItems(rpDetail?.items).find(
      (item) => String(item.rpItemId) === String(rpItemId),
    )

    if (!rpItem) {
      return
    }

    // Kembalikan ke posisi semula di antara item RP lain; item baru tetap di bawah.
    setItems((currentItems) => {
      const insertIndex = currentItems.findIndex(
        (item) => item.source === 'new' || item.rpOrder > rpItem.rpOrder,
      )

      if (insertIndex === -1) {
        return [...currentItems, rpItem]
      }

      return [...currentItems.slice(0, insertIndex), rpItem, ...currentItems.slice(insertIndex)]
    })
    clearItemErrors()
  }

  const copyItemAmount = (index) => {
    const item = items[index]

    if (item?.source === 'rp') {
      updateItem(index, { frpAmount: toAmountInputValue(item.rpAmount) })
    }
  }

  const copyAllItemAmounts = () => {
    setItems((currentItems) =>
      currentItems.map((item) =>
        item.source === 'rp' ? { ...item, frpAmount: toAmountInputValue(item.rpAmount) } : item,
      ),
    )
    clearItemErrors((key) => key.endsWith('.frp_amount'))
  }

  // Map field preview RP -> field form FRP yang akan diisi saat tombol salin diklik.
  const getRpCopyValues = (fieldKey) => {
    switch (fieldKey) {
      case 'description': {
        const description = String(rpDetail?.description ?? '').trim()

        return description ? { description } : {}
      }
      case 'notes': {
        const notes = String(rpDetail?.notes ?? '').trim()

        return notes ? { notes } : {}
      }
      case 'vendor':
        return rpDetail?.vendor_id ? { vendor_id: rpDetail.vendor_id } : {}
      case 'date_required': {
        const paymentDate = toDateInputValue(rpDetail?.date_required)

        return paymentDate ? { payment_date: paymentDate } : {}
      }
      default:
        return {}
    }
  }

  const applyRpCopyValues = (values) => {
    const fieldNames = Object.keys(values)

    if (fieldNames.length === 0) {
      return
    }

    setFormValues((currentValues) => {
      const nextValues = { ...currentValues, ...values }
      const isVendorChanged =
        values.vendor_id !== undefined &&
        String(values.vendor_id) !== String(currentValues.vendor_id)

      if (isVendorChanged) {
        nextValues.vendor_bank_account_id = ''
      }

      return nextValues
    })

    setFieldErrors((currentErrors) => {
      const nextErrors = { ...currentErrors }

      fieldNames.forEach((fieldName) => {
        nextErrors[fieldName] = ''
      })

      return nextErrors
    })
  }

  const copyRpField = (fieldKey) => {
    applyRpCopyValues(getRpCopyValues(fieldKey))
  }

  const copyAllRpFields = () => {
    applyRpCopyValues({
      ...getRpCopyValues('description'),
      ...getRpCopyValues('notes'),
      ...getRpCopyValues('vendor'),
      ...getRpCopyValues('date_required'),
    })
    copyAllItemAmounts()
  }

  const createVendorOption = async (name) => {
    const companyId = rpDetail?.company_id

    if (!companyId) {
      throw new Error('Company dokumen tidak ditemukan. Vendor belum dapat dibuat.')
    }

    // Vendor harus terhubung ke company dokumen agar lolos validasi FRP di backend.
    const response = await api.vendors.create({ name, company_ids: [String(companyId)] })
    const vendor = response?.data?.data ?? response?.data ?? response
    const [option] = mapVendorOptions([vendor])

    if (option?.value === undefined || option?.value === null || option?.value === '') {
      throw new Error('Vendor berhasil dibuat, tetapi ID vendor tidak ditemukan.')
    }

    setVendorOptions((currentOptions) => {
      if (currentOptions.some((existing) => String(existing.value) === String(option.value))) {
        return currentOptions
      }

      return [...currentOptions, option].sort((a, b) => a.label.localeCompare(b.label))
    })

    return option
  }

  const handleVendorBankChange = (value, option) => {
    updateValue('vendor_bank_account_id', value)

    if (!option?.meta) {
      return
    }

    setFormValues((currentValues) => ({
      ...currentValues,
      destination_bank_name: currentValues.destination_bank_name || option.meta.bankName || '',
      destination_bank_account:
        currentValues.destination_bank_account || option.meta.accountNumber || '',
      destination_bank_account_name:
        currentValues.destination_bank_account_name || option.meta.accountName || '',
    }))
  }

  useEffect(() => {
    if (!isOpen || !rp?.id) {
      return undefined
    }

    const controller = new AbortController()

    async function loadOptions() {
      setIsOptionsLoading(true)
      setOptionsError('')

      try {
        const [
          authResponse,
          vendorsResponse,
          vendorBanksResponse,
          externalDocumentTypesResponse,
          paymentMethodsResponse,
          frpDocumentTypesResponse,
          rpDetailResponse,
        ] = await Promise.all([
          api.auth.me({ signal: controller.signal }),
          api.vendors.list({ page: 1, limit: 100, is_active: 1 }, { signal: controller.signal }),
          api.vendorBankAccounts.list(
            { page: 1, limit: 200, is_active: 1 },
            { signal: controller.signal },
          ),
          api.externalDocumentTypes.list(
            { page: 1, limit: 100, is_active: 1 },
            { signal: controller.signal },
          ),
          api.paymentMethods.list(
            { page: 1, limit: 100, is_active: 1 },
            { signal: controller.signal },
          ),
          api.frpDocumentTypes.list(
            { page: 1, limit: 100, is_active: 1 },
            { signal: controller.signal },
          ),
          api.rp.detail(rp.id, { signal: controller.signal }),
        ])
        const authUser = getAuthUser(authResponse)
        const rpDetail = getRpDetailFromResponse(rpDetailResponse)
        const nextFrpDocumentTypeOptions = mapNameOptions(
          getRowsFromResponse(frpDocumentTypesResponse),
          'FRP document',
        )

        setRequesterInfo(getUserRequesterInfo(authUser))
        setVendorOptions(
          ensureVendorOption(mapVendorOptions(getRowsFromResponse(vendorsResponse)), rpDetail),
        )
        setVendorBankOptions(mapVendorBankOptions(getRowsFromResponse(vendorBanksResponse)))
        setExternalDocumentTypeOptions(
          mapCodeNameOptions(getRowsFromResponse(externalDocumentTypesResponse), 'External document'),
        )
        setPaymentMethodOptions(
          mapCodeNameOptions(getRowsFromResponse(paymentMethodsResponse), 'Payment method'),
        )
        setFrpDocumentTypeOptions(nextFrpDocumentTypeOptions)
        setRpDetail(rpDetail)

        // Budget untuk item tambahan: perusahaan RP + departemen anggaran item RP
        // (sama dengan aturan validasi di backend).
        const budgetDepartmentId = rpDetail?.items?.[0]?.budget_department_id
        let nextBudgetOptions = []

        if (rpDetail?.company_id && budgetDepartmentId) {
          try {
            const budgetsResponse = await api.budgets.list(
              {
                page: 1,
                limit: 200,
                is_active: 1,
                company_id: rpDetail.company_id,
                department_id: budgetDepartmentId,
              },
              { signal: controller.signal },
            )

            nextBudgetOptions = mapBudgetOptions(getRowsFromResponse(budgetsResponse))
          } catch (budgetError) {
            if (budgetError.name === 'AbortError') {
              throw budgetError
            }
          }
        }

        const draftUserId = getFirstValue(authUser, ['id', 'user_id', 'userId'], '')
        const storedDraft = loadFormDraft(getFrpFromRpDraftKey(rp.id), draftUserId)
        const rpItems = mapRpItemsToFormItems(rpDetail?.items)
        const nextFormValues = storedDraft
          ? normalizeDraftFormValues(storedDraft.values.formValues)
          : {
              ...createInitialFormValues(),
              document_type_ids: getDefaultDocumentTypeIds(nextFrpDocumentTypeOptions),
            }
        const nextItems = storedDraft
          ? restoreDraftItems(storedDraft.values.items, rpItems, nextBudgetOptions)
          : rpItems

        draftUserIdRef.current = draftUserId
        baselineValuesRef.current = serializeDraftValues(nextFormValues, nextItems)
        setBudgetOptions(nextBudgetOptions)
        setFormValues(nextFormValues)
        setItems(nextItems)
        setRestoredDraft(storedDraft ? { savedAt: storedDraft.savedAt } : null)
      } catch (error) {
        if (error.name === 'AbortError') {
          return
        }

        setVendorOptions([])
        setVendorBankOptions([])
        setExternalDocumentTypeOptions([])
        setPaymentMethodOptions([])
        setFrpDocumentTypeOptions([])
        setItems([])
        setRpDetail(null)
        setRequesterInfo(initialRequesterInfo)
        setOptionsError(error.message || 'Gagal memuat data RP.')
      } finally {
        if (!controller.signal.aborted) {
          setIsOptionsLoading(false)
        }
      }
    }

    loadOptions()

    return () => {
      controller.abort()
    }
  }, [isOpen, rp?.id])

  useEffect(() => {
    attachmentFilesRef.current = attachmentDraft.files
  }, [attachmentDraft.files])

  useEffect(() => {
    return () => {
      revokeAttachmentPreviewUrls()
    }
  }, [])

  const handleSubmit = async (event) => {
    event.preventDefault()

    const nextFieldErrors = {}

    if (!formValues.frp_date) {
      nextFieldErrors.frp_date = 'Tanggal FRP wajib diisi.'
    }

    if (!formValues.description.trim()) {
      nextFieldErrors.description = 'Description wajib diisi.'
    }

    if (!formValues.vendor_id) {
      nextFieldErrors.vendor_id = 'Vendor wajib dipilih.'
    }

    if (!formValues.payment_method_id) {
      nextFieldErrors.payment_method_id = 'Payment method wajib dipilih.'
    }

    if (!formValues.payment_date) {
      nextFieldErrors.payment_date = 'Payment date wajib diisi.'
    }

    if (!formValues.destination_bank_name.trim()) {
      nextFieldErrors.destination_bank_name = 'Destination bank wajib diisi.'
    }

    if (!formValues.destination_bank_account.trim()) {
      nextFieldErrors.destination_bank_account = 'Destination account wajib diisi.'
    }

    if (!formValues.destination_bank_account_name.trim()) {
      nextFieldErrors.destination_bank_account_name = 'Destination account name wajib diisi.'
    }

    if (items.length === 0) {
      nextFieldErrors.items = 'Minimal satu item FRP wajib diisi.'
    }

    items.forEach((item, index) => {
      if (item.source === 'new') {
        if (!item.budgetId) {
          nextFieldErrors[`items.${index}.budget_id`] = 'Budget wajib dipilih.'
        }

        if (!(Number(item.quantity) > 0)) {
          nextFieldErrors[`items.${index}.quantity`] = 'Qty harus > 0.'
        }

        if (!(Number(item.unitPrice) > 0)) {
          nextFieldErrors[`items.${index}.unit_price`] = 'Estimasi value harus > 0.'
        }

        return
      }

      const frpAmount = Number(item.frpAmount)

      if (!Number.isFinite(frpAmount) || frpAmount <= 0) {
        nextFieldErrors[`items.${index}.frp_amount`] = 'FRP amount harus lebih dari 0.'
      }
    })

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors)
      return
    }

    setFieldErrors({})
    setSubmitError('')
    setIsSubmitting(true)

    try {
      const response = await api.rp.createFrp(rp.id, {
        frp_date: formValues.frp_date,
        description: formValues.description.trim(),
        vendor_id: formValues.vendor_id,
        vendor_bank_account_id: formValues.vendor_bank_account_id || null,
        internal_po_number: formValues.internal_po_number.trim(),
        external_document_type_id: formValues.external_document_type_id || null,
        external_document_number: formValues.external_document_number.trim(),
        payment_method_id: formValues.payment_method_id,
        payment_date: formValues.payment_date,
        destination_bank_name: formValues.destination_bank_name.trim(),
        destination_bank_account: formValues.destination_bank_account.trim(),
        destination_bank_account_name: formValues.destination_bank_account_name.trim(),
        document_type_ids: formValues.document_type_ids.map((id) => Number(id)),
        notes: formValues.notes.trim() || `Create FRP from RP ${rp?.rp_number ?? rp?.id ?? ''}`,
        items: items.map((item) =>
          item.source === 'new'
            ? {
                budget_id: item.budgetId,
                memo: item.memo.trim(),
                quantity: Number(item.quantity),
                unit_price: Number(item.unitPrice),
              }
            : {
                rp_request_item_id: item.rpItemId,
                frp_amount: Number(item.frpAmount),
              },
        ),
      })

      if (restoredDraft) {
        clearFormDraft(getFrpFromRpDraftKey(rp.id), draftUserIdRef.current)
        setRestoredDraft(null)
      }

      if (attachmentDraft.files.length > 0) {
        const createdFrpId = getCreatedFrpId(response)

        if (!createdFrpId) {
          await onCreated?.(response)
          handleClose()
          return
        }

        try {
          await Promise.all(
            attachmentDraft.files.map((attachment) =>
              uploadCreatedFrpAttachment(createdFrpId, attachment, attachmentDraft.documentTypeId),
            ),
          )
        } catch (error) {
          throw new Error(error.message || 'FRP berhasil dibuat, tetapi attachment gagal diupload.', {
            cause: error,
          })
        }
      }

      await onCreated?.(response)
      handleClose()
    } catch (error) {
      if (error?.data?.errors) {
        setFieldErrors(error.data.errors)
      }

      setSubmitError(error.message || 'Gagal membuat FRP dari RP.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const isFormDisabled = isSubmitting || isOptionsLoading
  const filteredVendorBankOptions = formValues.vendor_id
    ? vendorBankOptions.filter(
        (option) => !option.vendorId || String(option.vendorId) === String(formValues.vendor_id),
      )
    : vendorBankOptions
  const frpDocumentTypeDropdownOptions = frpDocumentTypeOptions.map((option) => ({
    ...option,
    value: String(option.value),
  }))
  const selectedFrpDocumentTypeIds = formValues.document_type_ids.map(String)
  const attachmentDocumentTypeOptions =
    selectedFrpDocumentTypeIds.length > 0
      ? frpDocumentTypeDropdownOptions.filter((option) =>
          selectedFrpDocumentTypeIds.includes(String(option.value)),
        )
      : frpDocumentTypeDropdownOptions
  const rpLabel = rp?.rp_number ?? rp?.id ?? 'RP'

  // Nilai RP yang ditampilkan tepat di bawah field FRP terkait, lengkap dengan tombol salin.
  const rpCopyValues = {
    description: getRpCopyValues('description').description,
    notes: getRpCopyValues('notes').notes,
    vendor_id: getRpCopyValues('vendor').vendor_id,
    payment_date: getRpCopyValues('date_required').payment_date,
  }
  const isSameValue = (fieldName) =>
    rpCopyValues[fieldName] !== undefined &&
    String(formValues[fieldName] ?? '').trim() === String(rpCopyValues[fieldName])
  const rpHints = rpDetail
    ? {
        description: {
          value: rpCopyValues.description,
          isApplied: isSameValue('description'),
          onCopy: () => copyRpField('description'),
        },
        notes: {
          value: rpCopyValues.notes,
          isApplied: isSameValue('notes'),
          onCopy: () => copyRpField('notes'),
        },
        vendor_id: {
          value: rpDetail.vendor_name_snapshot || rpCopyValues.vendor_id,
          isApplied: isSameValue('vendor_id'),
          onCopy: () => copyRpField('vendor'),
        },
        payment_date: {
          value: rpCopyValues.payment_date
            ? `Date Required ${formatDateValue(rpCopyValues.payment_date)}`
            : '',
          isApplied: isSameValue('payment_date'),
          onCopy: () => copyRpField('date_required'),
        },
      }
    : {}

  const totalFrpAmount = items.reduce((total, item) => total + getItemFrpAmount(item), 0)
  const activeRpItemIds = new Set(
    items.filter((item) => item.source === 'rp').map((item) => String(item.rpItemId)),
  )
  const removedRpItems = mapRpItemsToFormItems(rpDetail?.items).filter(
    (item) => !activeRpItemIds.has(String(item.rpItemId)),
  )

  return (
    <>
      <Drawer
        anchor="right"
        open={isOpen}
        onClose={requestClose}
        slotProps={{
          paper: {
            sx: {
              width: { xs: '100%', sm: 640, md: 960, lg: 1180 },
              maxWidth: '100%',
            },
          },
        }}
      >
        <Box
          component="form"
          onSubmit={handleSubmit}
          sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}
        >
          <Stack
            direction="row"
            sx={{
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 2,
              px: 3,
              py: 2,
              bgcolor: '#344968',
              color: '#fff',
              borderBottom: '1px solid rgba(255, 255, 255, 0.16)',
            }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography
                variant="overline"
                sx={{
                  display: 'block',
                  lineHeight: 1.6,
                  letterSpacing: 0.5,
                  color: 'rgba(255, 255, 255, 0.72)',
                }}
              >
                {eyebrow}
              </Typography>
              <Typography
                variant="h6"
                id="dialog-create-frp-from-rp-title"
                sx={{ fontWeight: 700, lineHeight: 1.3, color: '#fff' }}
              >
                {title} - {rpLabel}
              </Typography>
            </Box>

            <IconButton
              aria-label="Tutup dialog"
              onClick={requestClose}
              disabled={isSubmitting}
              sx={{
                flexShrink: 0,
                width: 36,
                height: 36,
                borderRadius: '5px',
                color: '#fff',
                '&:hover': { bgcolor: 'rgba(255, 255, 255, 0.08)' },
                '&.Mui-disabled': { color: 'rgba(255, 255, 255, 0.4)' },
              }}
            >
              <XClose size={20} />
            </IconButton>
          </Stack>

          <Box sx={{ flex: 1, overflowY: 'auto', px: 3, py: 3 }}>
            {restoredDraft ? (
              <DraftRestoredBanner
                savedAt={restoredDraft.savedAt}
                disabled={isFormDisabled}
                onDiscard={handleDiscardRestoredDraft}
              />
            ) : null}

            <RpReferencePreview
              rpDetail={rpDetail}
              isLoading={isOptionsLoading}
              disabled={isFormDisabled}
              onCopyAll={copyAllRpFields}
            />

            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 3 }}>
              <Typography
                variant="overline"
                sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: 0.8, lineHeight: 1 }}
              >
                Form FRP
              </Typography>
              <Box sx={{ flex: 1, height: '1px', bgcolor: 'divider' }} />
            </Box>

            <TabsInformation
              requesterInfo={requesterInfo}
              isOptionsLoading={isOptionsLoading}
              isFormDisabled={isFormDisabled}
              formValues={formValues}
              fieldErrors={fieldErrors}
              externalDocumentTypeOptions={externalDocumentTypeOptions}
              frpDocumentTypeDropdownOptions={frpDocumentTypeDropdownOptions}
              attachmentDocumentTypeOptions={attachmentDocumentTypeOptions}
              attachmentDraft={attachmentDraft}
              updateValue={updateValue}
              updateDocumentTypeIds={updateDocumentTypeIds}
              updateAttachmentDocumentType={updateAttachmentDocumentType}
              updateAttachmentFile={updateAttachmentFile}
              removeAttachmentDraft={removeAttachmentDraft}
              previewAttachmentDraft={previewAttachmentDraft}
              rpHints={rpHints}
            />

            <TabsVendor
              formValues={formValues}
              fieldErrors={fieldErrors}
              isOptionsLoading={isOptionsLoading}
              isFormDisabled={isFormDisabled}
              vendorOptions={vendorOptions}
              filteredVendorBankOptions={filteredVendorBankOptions}
              paymentMethodOptions={paymentMethodOptions}
              updateValue={updateValue}
              handleVendorBankChange={handleVendorBankChange}
              onCreateVendor={createVendorOption}
              rpHints={rpHints}
            />

            <FrpItemsFromRpSection
              items={items}
              removedRpItems={removedRpItems}
              budgetOptions={budgetOptions}
              fieldErrors={fieldErrors}
              isFormDisabled={isFormDisabled}
              isOptionsLoading={isOptionsLoading}
              updateItem={updateItem}
              removeItem={removeItem}
              restoreRpItem={restoreRpItem}
              addNewItem={addNewItem}
              copyItemAmount={copyItemAmount}
              copyAllItemAmounts={copyAllItemAmounts}
            />

            <Box component="section" sx={{ mb: 2 }}>
              <MuiTextField
                fullWidth
                label="Notes"
                multiline
                minRows={4}
                placeholder={`Create FRP from RP ${rpLabel}`}
                value={formValues.notes}
                disabled={isFormDisabled}
                error={Boolean(fieldErrors.notes)}
                helperText={fieldErrors.notes}
                onChange={(event) => updateValue('notes', event.target.value)}
              />
              <RpFieldHint hint={rpHints.notes} disabled={isFormDisabled} />
            </Box>

            {optionsError ? (
              <Alert severity="error" sx={{ mb: 2 }}>
                {optionsError}
              </Alert>
            ) : null}
            {submitError ? <Alert severity="error">{submitError}</Alert> : null}
          </Box>

          <Stack
            direction="row"
            spacing={2}
            sx={{
              alignItems: 'center',
              justifyContent: 'space-between',
              px: 3,
              py: 2,
            }}
          >
            <Box>
              <Typography variant="caption" color="text.secondary" display="block">
                Total FRP Amount (IDR)
              </Typography>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                {formatRupiah(totalFrpAmount)}
              </Typography>
            </Box>

            <Button
              type="submit"
              variant="contained"
              startIcon={<AddRoundedIcon />}
              disabled={isFormDisabled}
              sx={{
                height: 44,
                minWidth: 118,
                px: 2.25,
                borderRadius: '8px',
                textTransform: 'none',
                fontSize: '0.875rem',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                bgcolor: 'var(--accent-teal, #2a9d8f)',
                boxShadow: '0 10px 22px rgba(42, 157, 143, 0.26)',
                transition: 'transform 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease',
                '&:hover': {
                  bgcolor: 'var(--accent-teal-dark, #21867a)',
                  boxShadow: '0 14px 28px rgba(42, 157, 143, 0.32)',
                  transform: 'translateY(-1px)',
                },
                '&:active': {
                  transform: 'translateY(0)',
                },
                '&:focus-visible': {
                  boxShadow:
                    '0 0 0 4px rgba(42, 157, 143, 0.18), 0 14px 28px rgba(42, 157, 143, 0.32)',
                },
                '&.Mui-disabled': {
                  boxShadow: 'none',
                },
              }}
            >
              {isSubmitting ? 'Creating...' : isOptionsLoading ? 'Loading...' : 'Create FRP'}
            </Button>
          </Stack>
        </Box>
      </Drawer>

      <DialogConfirmDraft
        open={isCloseConfirmOpen}
        message="FRP ini belum dikirim. Draf akan dimuat kembali saat Anda membuka RP ini lagi."
        note={
          attachmentDraft.files.length > 0
            ? `${attachmentDraft.files.length} file lampiran tidak ikut tersimpan di draf dan perlu diunggah ulang.`
            : ''
        }
        onSaveDraft={handleSaveDraftAndClose}
        onDiscard={handleDiscardAndClose}
        onCancel={() => setIsCloseConfirmOpen(false)}
      />
    </>
  )
}

export default DialogCreateFrpFromRp
