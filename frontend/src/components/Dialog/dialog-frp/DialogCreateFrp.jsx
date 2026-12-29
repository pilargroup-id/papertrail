import { useEffect, useRef, useState } from 'react'
import { useOutletContext } from 'react-router-dom'

import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Drawer from '@mui/material/Drawer'
import IconButton from '@mui/material/IconButton'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import AddRoundedIcon from '@mui/icons-material/AddRounded'

import api from '../../../services/api.js'
import {
  getBudgetPeriod,
  getBudgetPeriods,
  getItemsBudgetPeriodError,
} from '../../../services/budgetPeriod.js'
import {
  BUDGET_TARGET_MODULES,
  createFallbackTargetResult,
  getEligibleBudgetParams,
  getFormTargetKey,
  getOwnTargetKey,
  getTargetKey,
  loadEligibleBudgetRows,
  loadTargetDepartmentOptions,
  resolveInitialTarget,
} from '../../../services/budgetTarget.js'
import {
  FORM_DRAFT_KEYS,
  clearFormDraft,
  loadFormDraft,
  saveFormDraft,
} from '../../../services/formDraftStorage.js'
import {
  createRequesterOrganization,
  initialRequesterOrganization,
  loadDepartmentCompanyMap,
  selectCompany,
  selectDepartment,
} from '../../../services/organizationContext.js'
import { XClose } from '../../layoute/TemplateIcons.jsx'
import DialogConfirmDraft from '../DialogConfirmDraft.jsx'
import DraftRestoredBanner from '../DraftRestoredBanner.jsx'
import TabsInformation from './tabs-create-frp/TabsInformation.jsx'
import TabsItems from './tabs-create-frp/TabsItems.jsx'
import TabsVendor from './tabs-create-frp/TabsVendor.jsx'

const getTodayDateValue = () => {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const date = String(today.getDate()).padStart(2, '0')

  return `${year}-${month}-${date}`
}

const createInitialItem = () => ({
  budget_id: '',
  memo: '',
  quantity: '1',
  unit_price: '',
})

function isPositiveIntegerInput(value) {
  const normalizedValue = String(value ?? '').trim()
  const numberValue = Number(normalizedValue)

  return /^\d+$/.test(normalizedValue) && Number.isSafeInteger(numberValue) && numberValue > 0
}

function toNumber(value) {
  const normalizedValue = Number(value)

  return Number.isFinite(normalizedValue) ? normalizedValue : 0
}

function formatRupiah(value) {
  const numberValue = Number(value)

  if (!Number.isFinite(numberValue)) {
    return ''
  }

  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(numberValue)
}

const createInitialFormValues = () => ({
  frp_date: getTodayDateValue(),
  description: '',
  currency_code: 'IDR',
  exchange_rate: '1',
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
  target_department_id: '',
  target_class_department_id: '',
  document_type_ids: [],
  items: [createInitialItem()],
  notes: '',
})

function serializeFormValues(values) {
  return JSON.stringify(values)
}

function normalizeDraftFormValues(values) {
  const initialValues = createInitialFormValues()
  const draftItems = Array.isArray(values?.items) && values.items.length > 0 ? values.items : null

  return {
    ...initialValues,
    ...values,
    document_type_ids: Array.isArray(values?.document_type_ids)
      ? values.document_type_ids.map(String)
      : [],
    items: draftItems
      ? draftItems.map((item) => ({ ...createInitialItem(), ...item }))
      : initialValues.items,
  }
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
  company_id: '',
  division: '',
  request_by: '',
  department_id: '',
  class_department_id: '',
}

const FRP_BUDGET_MODULE = BUDGET_TARGET_MODULES.FRP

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

function mapBudgetOptions(budgets) {
  return budgets.map((budget) => {
    const id = getFirstValue(budget, ['id', 'budget_id'])
    const code = getFirstValue(budget, ['budget_code', 'code'])
    const projectName = getFirstValue(budget, ['project_name', 'name'], `Budget #${id ?? '-'}`)
    const budgetAmount = getFirstValue(budget, ['budget_amount', 'amount'])
    const remaining = getFirstValue(budget, ['budget_remaining', 'remaining_amount'])
    const departmentCode = getFirstValue(
      budget,
      ['department_code_snapshot', 'department_code'],
    )
    const departmentName = getFirstValue(
      budget,
      ['department_name_snapshot', 'department_name'],
    )
    const departmentId = getFirstValue(budget, ['department_id', 'departmentId'], '')
    const departmentLabel =
      [departmentCode, departmentName].filter(Boolean).join(' - ') ||
      (departmentId ? `Divisi #${departmentId}` : 'Tanpa divisi')

    return {
      value: id,
      label: [code, projectName].filter(Boolean).join(' - '),
      // Budget dikelompokkan per divisi (departemen anggaran). Backend mewajibkan semua
      // item FRP memakai anggaran dari departemen yang sama.
      group: departmentLabel,
      departmentId: departmentId === '' ? '' : String(departmentId),
      period: getBudgetPeriod(budget),
      // Periode master + periode adjustment: budget muncul di setiap periode ini.
      periods: getBudgetPeriods(budget),
      meta: {
        budgetAmount,
        budgetRemaining: remaining,
      },
    }
  })
}

function sortBudgetOptionsByDivision(options) {
  return [...options].sort(
    (a, b) =>
      String(a.group ?? '').localeCompare(String(b.group ?? '')) ||
      String(a.label ?? '').localeCompare(String(b.label ?? '')),
  )
}

function getItemsBudgetDepartmentIds(items, budgetOptions) {
  const departmentIds = (Array.isArray(items) ? items : [])
    .map((item) => {
      if (!item?.budget_id) {
        return ''
      }

      const option = budgetOptions.find(
        (budgetOption) => String(budgetOption.value) === String(item.budget_id),
      )

      return option?.departmentId ? String(option.departmentId) : ''
    })
    .filter(Boolean)

  return [...new Set(departmentIds)]
}

function formatDateInputValue(value) {
  if (!value) {
    return ''
  }

  return String(value).slice(0, 10)
}

function formatDuplicateQuantity(value) {
  const numberValue = Number(value)

  return Number.isFinite(numberValue) ? String(numberValue) : '1'
}

function mapDuplicateItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return [createInitialItem()]
  }

  return items.map((item) => ({
    budget_id: getFirstValue(item, ['budget_id', 'budgetId'], ''),
    memo: getFirstValue(item, ['memo', 'description'], ''),
    quantity: formatDuplicateQuantity(getFirstValue(item, ['quantity'], '1')),
    unit_price: String(getFirstValue(item, ['unit_price', 'unitPrice'], '')),
  }))
}

function getDocumentTypeIds(frp) {
  if (Array.isArray(frp?.document_type_ids)) {
    return frp.document_type_ids.map(String)
  }

  if (Array.isArray(frp?.document_types)) {
    return frp.document_types
      .map((documentType) =>
        getFirstValue(documentType, ['document_type_id', 'frp_document_type_id', 'id'], ''),
      )
      .filter((documentTypeId) => documentTypeId !== '')
      .map(String)
  }

  if (Array.isArray(frp?.documents)) {
    return frp.documents
      .map((document) =>
        getFirstValue(document, ['document_type_id', 'frp_document_type_id', 'id'], ''),
      )
      .filter((documentTypeId) => documentTypeId !== '')
      .map(String)
  }

  return []
}

function getDocumentTypesFromFrp(frp) {
  if (Array.isArray(frp?.document_types)) {
    return frp.document_types
  }

  if (Array.isArray(frp?.documents)) {
    return frp.documents
  }

  return []
}

const DEFAULT_FRP_DOCUMENT_TYPE_NAME = 'form request payment'

// Required Documents default: tipe dokumen "Form request payment" langsung tercentang.
function getDefaultDocumentTypeIds(options) {
  const defaultOption = options.find(
    (option) =>
      String(option.label ?? '').trim().toLowerCase() === DEFAULT_FRP_DOCUMENT_TYPE_NAME,
  )

  return defaultOption ? [String(defaultOption.value)] : []
}

function hasOptionValue(options, value) {
  if (value === undefined || value === null || value === '') {
    return true
  }

  return options.some((option) => String(option.value) === String(value))
}

function ensureOption(options, value, label, extra = {}) {
  if (hasOptionValue(options, value)) {
    return options
  }

  return [
    {
      value,
      label: label || `Selected #${value}`,
      ...extra,
    },
    ...options,
  ]
}

function ensureOptions(options, values, getLabel) {
  return values.reduce((currentOptions, value, index) => {
    const optionValue = typeof value === 'object' ? value?.value : value
    const optionLabel = typeof getLabel === 'function' ? getLabel(value, index) : ''

    return ensureOption(currentOptions, optionValue, optionLabel)
  }, options)
}

function stringifyOptionValues(options) {
  return options.map((option) => ({
    ...option,
    value: String(option.value),
  }))
}

function ensureBudgetOptionsForItems(options, items) {
  if (!Array.isArray(items)) {
    return options
  }

  return items.reduce((currentOptions, item) => {
    const code = getFirstValue(item, ['budget_code_snapshot', 'budget_code'], '')
    const name = getFirstValue(
      item,
      ['budget_project_name_snapshot', 'budget_name_snapshot', 'project_name', 'name'],
      '',
    )
    const departmentId = getFirstValue(item, ['budget_department_id'], '')
    const departmentLabel = [
      getFirstValue(item, ['budget_department_code_snapshot'], ''),
      getFirstValue(item, ['budget_department_name_snapshot'], ''),
    ]
      .filter(Boolean)
      .join(' - ')

    return ensureOption(
      currentOptions,
      getFirstValue(item, ['budget_id', 'budgetId'], ''),
      [code, name].filter(Boolean).join(' - '),
      {
        group: departmentLabel || (departmentId ? `Divisi #${departmentId}` : 'Tanpa divisi'),
        departmentId: departmentId === '' ? '' : String(departmentId),
      },
    )
  }, options)
}

function ensureDocumentTypeOptions(options, frp) {
  const documentTypes = getDocumentTypesFromFrp(frp).map((documentType) => ({
    value: getFirstValue(documentType, ['document_type_id', 'frp_document_type_id', 'id'], ''),
    label: getFirstValue(
      documentType,
      ['document_name_snapshot', 'document_name', 'document_type_name_snapshot', 'name'],
      '',
    ),
  }))

  return ensureOptions(options, documentTypes, (documentType) => documentType.label)
}

function mapFrpToDuplicateFormValues(frp) {
  return {
    frp_date: getTodayDateValue(),
    description: getFirstValue(frp, ['description'], ''),
    currency_code: getFirstValue(frp, ['currency_code'], 'IDR'),
    exchange_rate: String(getFirstValue(frp, ['exchange_rate'], '1')),
    vendor_id: getFirstValue(frp, ['vendor_id', 'vendorId'], ''),
    vendor_bank_account_id: getFirstValue(
      frp,
      ['vendor_bank_account_id', 'vendorBankAccountId'],
      '',
    ),
    internal_po_number: getFirstValue(frp, ['internal_po_number'], ''),
    external_document_type_id: String(
      getFirstValue(frp, ['external_document_type_id', 'externalDocumentTypeId'], ''),
    ),
    external_document_number: getFirstValue(frp, ['external_document_number'], ''),
    payment_method_id: getFirstValue(frp, ['payment_method_id', 'paymentMethodId'], ''),
    payment_date: formatDateInputValue(getFirstValue(frp, ['payment_date'], '')),
    destination_bank_name: getFirstValue(
      frp,
      ['destination_bank_name', 'destination_bank_name_snapshot', 'bank_name_snapshot'],
      '',
    ),
    destination_bank_account: getFirstValue(
      frp,
      ['destination_bank_account', 'destination_bank_account_snapshot', 'account_number_snapshot'],
      '',
    ),
    destination_bank_account_name: getFirstValue(
      frp,
      [
        'destination_bank_account_name',
        'destination_bank_account_name_snapshot',
        'account_name_snapshot',
      ],
      '',
    ),
    target_department_id: String(getFirstValue(frp, ['target_department_id'], '')),
    target_class_department_id: String(getFirstValue(frp, ['target_class_department_id'], '')),
    document_type_ids: getDocumentTypeIds(frp),
    items: mapDuplicateItems(frp?.items),
    notes: '',
  }
}

function getAuthUser(response) {
  return response?.data?.data ?? response?.data ?? response ?? {}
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
    throw new Error('File lampiran tidak tersedia.')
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
      throw new Error('URL unggah lampiran tidak tersedia.')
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
      throw new Error('Lampiran belum berhasil dikonfirmasi.')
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

function getPrimaryItem(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return null
  }

  return items.find((item) => Number(item?.is_primary) === 1) || items[0]
}

// Backend membatasi 100 baris per halaman, jadi semua halaman dimuat agar tidak ada opsi hilang.
async function loadAllActiveRows(resource, params, signal) {
  const rows = []
  let totalPages = 1

  for (let page = 1; page <= totalPages; page += 1) {
    const response = await resource.list({ ...params, is_active: 1, page, limit: 100 }, { signal })

    rows.push(...getRowsFromResponse(response))
    totalPages = Number(response?.meta?.totalPages) || 1
  }

  return rows
}

function getUserRequesterInfo(user = {}) {
  const primaryCompany = getPrimaryItem(user.companies)
  const primaryDepartment = getPrimaryItem(user.departments)
  const companyName = user.company ?? primaryCompany?.name ?? primaryCompany?.company_name
  // Sama dengan resolveSelectedCompany di backend: company_id user, lalu perusahaan utama.
  const companyId = user.company_id ?? primaryCompany?.id ?? primaryCompany?.company_id ?? ''
  const departmentId =
    user.context_department_id ??
    user.department_id ??
    primaryDepartment?.department_id ??
    primaryDepartment?.id ??
    ''
  // Sama dengan userHasContext di backend: class context user, lalu department context user.
  const classDepartmentId =
    user.class_department_id ||
    user.context_department_id ||
    user.department_id ||
    primaryDepartment?.class_department_id ||
    primaryDepartment?.id ||
    departmentId
  const departmentCode = user.department_code ?? primaryDepartment?.code
  const departmentName =
    user.department ?? primaryDepartment?.name ?? primaryDepartment?.department_name

  return {
    company: companyName ?? '',
    company_id: companyId,
    division: [departmentCode, departmentName].filter(Boolean).join(' - '),
    request_by: user.name ?? user.full_name ?? user.username ?? '',
    department_id: departmentId,
    class_department_id: classDepartmentId,
  }
}

function DialogCreateFrp({
  isOpen = false,
  eyebrow = 'Form request payment',
  title = 'Create FRP',
  duplicateFrom = null,
  onClose,
  onCreated,
}) {
  const [formValues, setFormValues] = useState(createInitialFormValues)
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [vendorOptions, setVendorOptions] = useState([])
  const [vendorBankOptions, setVendorBankOptions] = useState([])
  const [externalDocumentTypeOptions, setExternalDocumentTypeOptions] = useState([])
  const [paymentMethodOptions, setPaymentMethodOptions] = useState([])
  const [frpDocumentTypeOptions, setFrpDocumentTypeOptions] = useState([])
  const [budgetOptions, setBudgetOptions] = useState([])
  const [requesterInfo, setRequesterInfo] = useState(initialRequesterInfo)
  const [isOptionsLoading, setIsOptionsLoading] = useState(false)
  const [optionsError, setOptionsError] = useState('')
  const [attachmentDraft, setAttachmentDraft] = useState(createInitialAttachmentDraft)
  const [isCloseConfirmOpen, setIsCloseConfirmOpen] = useState(false)
  const [restoredDraft, setRestoredDraft] = useState(null)
  const [targetDepartmentOptions, setTargetDepartmentOptions] = useState([])
  const [canSwitchTarget, setCanSwitchTarget] = useState(false)
  const [isBudgetLoading, setIsBudgetLoading] = useState(false)
  const [budgetScopeError, setBudgetScopeError] = useState('')
  const attachmentFilesRef = useRef([])
  const baselineFormValuesRef = useRef(null)
  const draftUserIdRef = useRef('')
  const budgetRequestRef = useRef(null)
  const [requesterOrganization, setRequesterOrganization] = useState(initialRequesterOrganization)
  const [isSwitchingOrganization, setIsSwitchingOrganization] = useState(false)
  const [organizationError, setOrganizationError] = useState('')
  // Naik setiap divisi/company diganti dari dialog agar semua opsi dimuat ulang.
  const [organizationReloadKey, setOrganizationReloadKey] = useState(0)
  // Isian form yang dibawa ke context baru saat divisi/company diganti.
  const carryOverFormValuesRef = useRef(null)
  const outletContext = useOutletContext()
  const switchOrganization = outletContext?.switchOrganization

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
    setFieldErrors({})
    setSubmitError('')
    setIsSubmitting(false)
    setVendorOptions([])
    setVendorBankOptions([])
    setExternalDocumentTypeOptions([])
    setPaymentMethodOptions([])
    setFrpDocumentTypeOptions([])
    setBudgetOptions([])
    setRequesterInfo(initialRequesterInfo)
    setIsOptionsLoading(false)
    setOptionsError('')
    setAttachmentDraft(createInitialAttachmentDraft())
    setIsCloseConfirmOpen(false)
    setRestoredDraft(null)
    budgetRequestRef.current?.abort()
    budgetRequestRef.current = null
    setTargetDepartmentOptions([])
    setCanSwitchTarget(false)
    setIsBudgetLoading(false)
    setBudgetScopeError('')
    setRequesterOrganization(initialRequesterOrganization)
    setIsSwitchingOrganization(false)
    setOrganizationError('')
    baselineFormValuesRef.current = null
    carryOverFormValuesRef.current = null
  }

  // Ganti divisi/company dari dialog = ganti context aktif (sama dengan switcher di header),
  // karena backend memvalidasi FRP terhadap context auth. Isian form dibawa ke context baru.
  const handleOrganizationChange = async ({ departmentId, companyId }) => {
    if (!switchOrganization || isSwitchingOrganization) {
      return
    }

    if (!departmentId) {
      setOrganizationError('Tidak ada divisi Anda yang terdaftar di company ini.')
      return
    }

    setIsSwitchingOrganization(true)
    setOrganizationError('')

    try {
      await switchOrganization({ departmentId, companyId })
      // Request budget target lama dibatalkan; semua opsi dimuat ulang dari context baru.
      budgetRequestRef.current?.abort()
      budgetRequestRef.current = null
      setIsBudgetLoading(false)
      carryOverFormValuesRef.current = formValues
      setOrganizationReloadKey((currentKey) => currentKey + 1)
    } catch (error) {
      setOrganizationError(error.message || 'Gagal mengganti divisi atau company.')
    } finally {
      setIsSwitchingOrganization(false)
    }
  }

  const reloadBudgetsForTarget = async (targetOption) => {
    budgetRequestRef.current?.abort()

    const controller = new AbortController()
    budgetRequestRef.current = controller

    setBudgetOptions([])
    setBudgetScopeError('')
    setIsBudgetLoading(true)

    try {
      const rows = await loadEligibleBudgetRows(
        getEligibleBudgetParams(FRP_BUDGET_MODULE, requesterInfo, targetOption, canSwitchTarget),
        controller.signal,
      )

      setBudgetOptions(sortBudgetOptionsByDivision(mapBudgetOptions(rows)))
    } catch (error) {
      if (error.name === 'AbortError') {
        return
      }

      setBudgetScopeError(error.message || 'Gagal memuat budget untuk divisi terpilih.')
    } finally {
      if (!controller.signal.aborted) {
        setIsBudgetLoading(false)
      }
    }
  }

  const getTargetOptionByKey = (targetKey) =>
    targetDepartmentOptions.find((option) => option.value === targetKey) ?? null

  const handleTargetDepartmentChange = (option) => {
    const currentTargetKey = getTargetKey(
      formValues.target_department_id,
      formValues.target_class_department_id,
    )

    if (!option || option.value === currentTargetKey) {
      return
    }

    // Budget item dari target sebelumnya tidak boleh ikut terkirim.
    setFormValues((currentValues) => ({
      ...currentValues,
      target_department_id: option.departmentId,
      target_class_department_id: option.classDepartmentId,
      items: currentValues.items.map((item) => ({ ...item, budget_id: '' })),
    }))
    setFieldErrors((currentErrors) =>
      Object.fromEntries(
        Object.entries(currentErrors).filter(
          ([key]) =>
            key !== 'target_department_id' &&
            key !== 'target_class_department_id' &&
            key !== 'items' &&
            !/^items\.\d+\.budget_id$/.test(key),
        ),
      ),
    )
    reloadBudgetsForTarget(option)
  }

  const handleClose = () => {
    resetDialogState()
    onClose?.()
  }

  const hasUnsavedChanges = () => {
    const baseline =
      baselineFormValuesRef.current ?? serializeFormValues(createInitialFormValues())

    return serializeFormValues(formValues) !== baseline || attachmentDraft.files.length > 0
  }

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
    const isSaved = saveFormDraft(FORM_DRAFT_KEYS.FRP_CREATE, draftUserIdRef.current, formValues)

    if (!isSaved) {
      setIsCloseConfirmOpen(false)
      setSubmitError('Draf gagal disimpan di peramban ini. Silakan coba lagi atau kirim FRP.')
      return
    }

    handleClose()
  }

  const handleDiscardAndClose = () => {
    if (restoredDraft) {
      clearFormDraft(FORM_DRAFT_KEYS.FRP_CREATE, draftUserIdRef.current)
    }

    handleClose()
  }

  const handleDiscardRestoredDraft = () => {
    const ownTargetOption = getTargetOptionByKey(getOwnTargetKey(requesterInfo))
    const currentTargetKey = getTargetKey(
      formValues.target_department_id,
      formValues.target_class_department_id,
    )
    const initialValues = {
      ...createInitialFormValues(),
      target_department_id: ownTargetOption?.departmentId ?? '',
      target_class_department_id: ownTargetOption?.classDepartmentId ?? '',
      document_type_ids: getDefaultDocumentTypeIds(frpDocumentTypeOptions),
    }

    if (ownTargetOption && ownTargetOption.value !== currentTargetKey) {
      reloadBudgetsForTarget(ownTargetOption)
    }

    clearFormDraft(FORM_DRAFT_KEYS.FRP_CREATE, draftUserIdRef.current)
    baselineFormValuesRef.current = serializeFormValues(initialValues)
    setFormValues(initialValues)
    setFieldErrors({})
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
        attachment_file: 'Ukuran setiap lampiran maksimal 10 MB.',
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

  const updateItemValue = (index, fieldName, value) => {
    setFormValues((currentValues) => ({
      ...currentValues,
      items: currentValues.items.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              [fieldName]: value,
            }
          : item,
      ),
    }))

    setFieldErrors((currentErrors) => {
      const errorKey = `items.${index}.${fieldName}`

      if (!currentErrors[errorKey] && !currentErrors.items) {
        return currentErrors
      }

      return {
        ...currentErrors,
        [errorKey]: '',
        items: '',
      }
    })
  }

  const addItem = () => {
    setFormValues((currentValues) => ({
      ...currentValues,
      items: [...currentValues.items, createInitialItem()],
    }))
  }

  const removeItem = (index) => {
    setFormValues((currentValues) => {
      if (currentValues.items.length === 1) {
        return currentValues
      }

      return {
        ...currentValues,
        items: currentValues.items.filter((_, itemIndex) => itemIndex !== index),
      }
    })
  }

  const duplicateLastItem = () => {
    setFormValues((currentValues) => {
      const lastItem = currentValues.items[currentValues.items.length - 1]

      if (!lastItem) {
        return currentValues
      }

      return {
        ...currentValues,
        items: [...currentValues.items, { ...lastItem }],
      }
    })
  }

  const createVendorOption = async (name) => {
    const companyId = requesterInfo.company_id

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
    if (!isOpen) {
      return undefined
    }

    const controller = new AbortController()

    async function loadOptions() {
      setIsOptionsLoading(true)
      setOptionsError('')

      try {
        const authPromise = api.auth.me({ signal: controller.signal })
        // Vendor dan rekeningnya hanya yang terdaftar di company dokumen (company terpilih).
        const loadCompanyRows = async (resource) => {
          const { company_id: companyId } = getUserRequesterInfo(getAuthUser(await authPromise))

          return companyId
            ? loadAllActiveRows(resource, { company_id: companyId }, controller.signal)
            : []
        }
        const [
          authResponse,
          vendorRows,
          vendorBankRows,
          externalDocumentTypesResponse,
          paymentMethodsResponse,
          frpDocumentTypesResponse,
          departmentCompanyMap,
        ] = await Promise.all([
          authPromise,
          loadCompanyRows(api.vendors),
          loadCompanyRows(api.vendorBankAccounts),
          api.externalDocumentTypes.list(
            {
              page: 1,
              limit: 100,
              is_active: 1,
            },
            {
              signal: controller.signal,
            },
          ),
          api.paymentMethods.list(
            {
              page: 1,
              limit: 100,
              is_active: 1,
            },
            {
              signal: controller.signal,
            },
          ),
          api.frpDocumentTypes.list(
            {
              page: 1,
              limit: 100,
              is_active: 1,
            },
            {
              signal: controller.signal,
            },
          ),
          loadDepartmentCompanyMap(),
        ])
        const authUser = getAuthUser(authResponse)
        const nextRequesterInfo = getUserRequesterInfo(authUser)
        const duplicateFormValues = duplicateFrom ? mapFrpToDuplicateFormValues(duplicateFrom) : null
        const carryOverFormValues = carryOverFormValuesRef.current
        const isOrganizationReload = Boolean(carryOverFormValues)
        const draftUserId = getFirstValue(authUser, ['id', 'user_id', 'userId'], '')
        const storedDraft =
          duplicateFormValues || isOrganizationReload
            ? null
            : loadFormDraft(FORM_DRAFT_KEYS.FRP_CREATE, draftUserId)
        const draftFormValues = storedDraft ? normalizeDraftFormValues(storedDraft.values) : null
        const prefilledFormValues = carryOverFormValues ?? duplicateFormValues ?? draftFormValues

        // Target Department + budget eligible selalu dimuat ulang dari context auth saat ini
        // (company/department/class), jadi tidak ada cache option dari context lain.
        // Jika target-options gagal, target dikunci ke department auth (lihat catch di bawah).
        const fallbackTargetResult = createFallbackTargetResult(nextRequesterInfo)
        let nextCanSwitchTarget = false
        let nextTargetOptions = fallbackTargetResult.options
        let selectedTargetOption = fallbackTargetResult.ownTarget
        let budgetRows = []
        let nextBudgetScopeError = ''

        try {
          const targetResult = await loadTargetDepartmentOptions(
            FRP_BUDGET_MODULE,
            nextRequesterInfo,
            controller.signal,
          )

          nextCanSwitchTarget = targetResult.canSwitchTarget
          nextTargetOptions = targetResult.options
          selectedTargetOption = resolveInitialTarget(
            targetResult,
            getFormTargetKey(prefilledFormValues ?? {}),
          )
          budgetRows = await loadEligibleBudgetRows(
            getEligibleBudgetParams(
              FRP_BUDGET_MODULE,
              nextRequesterInfo,
              selectedTargetOption,
              nextCanSwitchTarget,
            ),
            controller.signal,
          )
        } catch (error) {
          if (error.name === 'AbortError') {
            throw error
          }

          nextBudgetScopeError = error.message || 'Gagal memuat pilihan divisi dan budget.'
        }

        const nextVendorOptions = mapVendorOptions(vendorRows)
        let nextVendorBankOptions = mapVendorBankOptions(vendorBankRows)
        // Vendor dari draft/duplikat/company sebelumnya dikosongkan jika tidak ada di company ini.
        const isPrefilledVendorKept = hasOptionValue(
          nextVendorOptions,
          prefilledFormValues?.vendor_id,
        )
        let nextExternalDocumentTypeOptions = stringifyOptionValues(
          mapCodeNameOptions(getRowsFromResponse(externalDocumentTypesResponse), 'External document'),
        )
        let nextPaymentMethodOptions = mapCodeNameOptions(
          getRowsFromResponse(paymentMethodsResponse),
          'Payment method',
        )
        let nextFrpDocumentTypeOptions = mapNameOptions(
          getRowsFromResponse(frpDocumentTypesResponse),
          'FRP document',
        )
        let nextBudgetOptions = mapBudgetOptions(budgetRows)
        const isPrefilledTargetKept =
          Boolean(selectedTargetOption) &&
          getTargetKey(
            prefilledFormValues?.target_department_id,
            prefilledFormValues?.target_class_department_id,
          ) === selectedTargetOption.value

        if (duplicateFormValues) {
          if (isPrefilledVendorKept) {
            nextVendorBankOptions = ensureOption(
              nextVendorBankOptions,
              duplicateFormValues.vendor_bank_account_id,
              [
                duplicateFormValues.destination_bank_name,
                duplicateFormValues.destination_bank_account,
                duplicateFormValues.destination_bank_account_name,
              ]
                .filter(Boolean)
                .join(' - '),
              {
                vendorId: duplicateFormValues.vendor_id,
                meta: {
                  bankName: duplicateFormValues.destination_bank_name,
                  accountNumber: duplicateFormValues.destination_bank_account,
                  accountName: duplicateFormValues.destination_bank_account_name,
                },
              },
            )
          }
          nextExternalDocumentTypeOptions = ensureOption(
            nextExternalDocumentTypeOptions,
            duplicateFormValues.external_document_type_id,
            [
              getFirstValue(duplicateFrom, ['external_document_type_code_snapshot'], ''),
              getFirstValue(duplicateFrom, ['external_document_type_name_snapshot'], ''),
            ]
              .filter(Boolean)
              .join(' - '),
          )
          nextPaymentMethodOptions = ensureOption(
            nextPaymentMethodOptions,
            duplicateFormValues.payment_method_id,
            [
              getFirstValue(duplicateFrom, ['payment_method_code_snapshot'], ''),
              getFirstValue(duplicateFrom, ['payment_method_name_snapshot'], ''),
            ]
              .filter(Boolean)
              .join(' - '),
          )
          nextFrpDocumentTypeOptions = ensureDocumentTypeOptions(nextFrpDocumentTypeOptions, duplicateFrom)

          // Budget lama hanya dipertahankan jika target FRP sumber masih bisa dipakai.
          if (isPrefilledTargetKept) {
            nextBudgetOptions = ensureBudgetOptionsForItems(nextBudgetOptions, duplicateFrom?.items)
          }
        }

        nextBudgetOptions = sortBudgetOptionsByDivision(nextBudgetOptions)

        const targetFormValues = {
          target_department_id: selectedTargetOption?.departmentId ?? '',
          target_class_department_id: selectedTargetOption?.classDepartmentId ?? '',
        }
        const nextFormValues = prefilledFormValues
          ? {
              ...prefilledFormValues,
              ...targetFormValues,
              // Rekening tujuan milik vendor lama tidak boleh terbawa ke vendor lain.
              ...(isPrefilledVendorKept
                ? {}
                : {
                    vendor_id: '',
                    vendor_bank_account_id: '',
                    destination_bank_name: '',
                    destination_bank_account: '',
                    destination_bank_account_name: '',
                  }),
              // Kosongkan budget item yang tidak termasuk scope target terpilih.
              items: prefilledFormValues.items.map((item) =>
                item.budget_id && hasOptionValue(nextBudgetOptions, item.budget_id)
                  ? item
                  : { ...item, budget_id: '' },
              ),
            }
          : {
              ...createInitialFormValues(),
              ...targetFormValues,
              document_type_ids: getDefaultDocumentTypeIds(nextFrpDocumentTypeOptions),
            }

        setRequesterInfo(nextRequesterInfo)
        setRequesterOrganization(
          createRequesterOrganization(authUser, nextRequesterInfo, departmentCompanyMap),
        )
        setCanSwitchTarget(nextCanSwitchTarget)
        setTargetDepartmentOptions(nextTargetOptions)
        setBudgetScopeError(nextBudgetScopeError)
        setVendorOptions(nextVendorOptions)
        setVendorBankOptions(nextVendorBankOptions)
        setExternalDocumentTypeOptions(nextExternalDocumentTypeOptions)
        setPaymentMethodOptions(nextPaymentMethodOptions)
        setFrpDocumentTypeOptions(nextFrpDocumentTypeOptions)
        setBudgetOptions(nextBudgetOptions)

        draftUserIdRef.current = draftUserId
        carryOverFormValuesRef.current = null

        // Ganti context tidak mengubah baseline/draf: isian user tetap dianggap belum tersimpan.
        if (!isOrganizationReload) {
          baselineFormValuesRef.current = serializeFormValues(nextFormValues)
          setRestoredDraft(storedDraft ? { savedAt: storedDraft.savedAt } : null)
        }

        setFormValues(nextFormValues)
        setFieldErrors((currentErrors) => ({
          ...currentErrors,
          vendor_id: isPrefilledVendorKept
            ? ''
            : 'Vendor sebelumnya tidak tersedia di company ini. Pilih vendor lain.',
        }))

        // Lampiran yang sudah dipilih tetap dipertahankan saat context diganti.
        if (prefilledFormValues && !isOrganizationReload) {
          setAttachmentDraft({
            files: [],
            documentTypeId: prefilledFormValues.document_type_ids[0] || '',
          })
        }
      } catch (error) {
        if (error.name === 'AbortError') {
          return
        }

        setVendorOptions([])
        setVendorBankOptions([])
        setExternalDocumentTypeOptions([])
        setPaymentMethodOptions([])
        setFrpDocumentTypeOptions([])
        setBudgetOptions([])
        setTargetDepartmentOptions([])
        setCanSwitchTarget(false)
        setRequesterInfo(initialRequesterInfo)
        setRequesterOrganization(initialRequesterOrganization)
        setOptionsError(error.message || 'Gagal memuat pilihan FRP.')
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
  }, [isOpen, duplicateFrom, organizationReloadKey])

  useEffect(() => {
    attachmentFilesRef.current = attachmentDraft.files
  }, [attachmentDraft.files])

  useEffect(() => {
    return () => {
      revokeAttachmentPreviewUrls()
      budgetRequestRef.current?.abort()
    }
  }, [])

  const itemsBudgetPeriodError = getItemsBudgetPeriodError(
    formValues.items,
    budgetOptions,
    formValues.frp_date,
  )

  const selectedDocumentTypeIdValues = formValues.document_type_ids.map(String)
  const attachmentDocumentTypeId =
    (attachmentDraft.documentTypeId &&
    selectedDocumentTypeIdValues.includes(String(attachmentDraft.documentTypeId))
      ? attachmentDraft.documentTypeId
      : '') ||
    selectedDocumentTypeIdValues[0] ||
    String(frpDocumentTypeOptions[0]?.value ?? '')

  const handleSubmit = async (event) => {
    event.preventDefault()

    const nextFieldErrors = {}
    // IDR (default) tidak wajib diisi: kurs selalu 1, sama seperti di backend.
    const currencyCode = String(formValues.currency_code || 'IDR').trim().toUpperCase()
    const exchangeRate = currencyCode === 'IDR' ? 1 : Number(formValues.exchange_rate)
    const normalizedItems = formValues.items.map((item) => {
      const quantity = Number(item.quantity)
      const unitPrice = Number(item.unit_price)

      return {
        budget_id: item.budget_id,
        memo: item.memo.trim(),
        quantity,
        unit_price: unitPrice,
        // Estimasi value = nominal item; tidak dikalikan jumlah.
        amount: unitPrice,
      }
    })

    if (!formValues.frp_date) {
      nextFieldErrors.frp_date = 'Tanggal FRP wajib diisi.'
    }

    if (!formValues.description.trim()) {
      nextFieldErrors.description = 'Deskripsi wajib diisi.'
    }

    if (!Number.isFinite(exchangeRate) || exchangeRate <= 0) {
      nextFieldErrors.exchange_rate = 'Kurs harus lebih dari 0.'
    }

    if (!formValues.vendor_id) {
      nextFieldErrors.vendor_id = 'Vendor wajib dipilih.'
    }

    if (!formValues.payment_method_id) {
      nextFieldErrors.payment_method_id = 'Metode pembayaran wajib dipilih.'
    }

    if (!formValues.payment_date) {
      nextFieldErrors.payment_date = 'Tanggal pembayaran wajib diisi.'
    }

    if (!formValues.destination_bank_name.trim()) {
      nextFieldErrors.destination_bank_name = 'Bank tujuan wajib diisi.'
    }

    if (!formValues.destination_bank_account.trim()) {
      nextFieldErrors.destination_bank_account = 'Nomor rekening tujuan wajib diisi.'
    }

    if (!formValues.destination_bank_account_name.trim()) {
      nextFieldErrors.destination_bank_account_name = 'Nama pemilik rekening tujuan wajib diisi.'
    }

    if (!formValues.target_department_id || !formValues.target_class_department_id) {
      nextFieldErrors.target_department_id = 'Untuk divisi wajib dipilih.'
    }

    const itemBudgetDepartmentIds = getItemsBudgetDepartmentIds(formValues.items, budgetOptions)

    if (itemBudgetDepartmentIds.length > 1) {
      nextFieldErrors.items = 'Semua item FRP harus menggunakan budget dari divisi yang sama.'
      formValues.items.forEach((item, index) => {
        if (item.budget_id) {
          nextFieldErrors[`items.${index}.budget_id`] =
            'Budget harus dari divisi yang sama dengan item lain.'
        }
      })
    }

    normalizedItems.forEach((item, index) => {
      if (!item.budget_id) {
        nextFieldErrors[`items.${index}.budget_id`] = 'Anggaran wajib dipilih.'
      }

      if (!item.memo) {
        nextFieldErrors[`items.${index}.memo`] = 'Memo item wajib diisi.'
      }

      if (!isPositiveIntegerInput(formValues.items[index]?.quantity)) {
        nextFieldErrors[`items.${index}.quantity`] = 'Jumlah harus berupa bilangan bulat lebih dari 0.'
      }

      if (!Number.isFinite(item.unit_price) || item.unit_price < 0) {
        nextFieldErrors[`items.${index}.unit_price`] = 'Estimasi value harus berupa angka yang valid.'
      }
    })

    // Field "Attachment Document Type" tidak ditampilkan: lampiran memakai Required Documents
    // pertama, atau tipe dokumen FRP pertama bila Required Documents kosong.
    if (attachmentDraft.files.length > 0 && !attachmentDocumentTypeId) {
      nextFieldErrors.attachment_file = 'Tipe dokumen FRP belum tersedia untuk lampiran.'
    }

    // Error periode dihitung langsung dari FRP Date + budget terpilih, jadi tidak disimpan di state.
    if (Object.keys(nextFieldErrors).length > 0 || itemsBudgetPeriodError) {
      setFieldErrors(nextFieldErrors)
      return
    }

    setFieldErrors({})
    setSubmitError('')
    setIsSubmitting(true)

    try {
      const response = await api.frp.create({
        // Context pembuat tetap dari auth/me; target hanya menentukan pemilik budget item.
        company_id: requesterInfo.company_id || undefined,
        department_id: requesterInfo.department_id ? Number(requesterInfo.department_id) : undefined,
        class_department_id: requesterInfo.class_department_id
          ? Number(requesterInfo.class_department_id)
          : undefined,
        target_department_id: Number(formValues.target_department_id),
        target_class_department_id: Number(formValues.target_class_department_id),
        frp_date: formValues.frp_date,
        description: formValues.description.trim(),
        currency_code: currencyCode,
        exchange_rate: exchangeRate,
        vendor_id: formValues.vendor_id,
        vendor_bank_account_id: formValues.vendor_bank_account_id || null,
        internal_po_number: formValues.internal_po_number.trim(),
        external_document_type_id: formValues.external_document_type_id,
        external_document_number: formValues.external_document_number.trim(),
        payment_method_id: formValues.payment_method_id,
        payment_date: formValues.payment_date,
        destination_bank_name: formValues.destination_bank_name.trim(),
        destination_bank_account: formValues.destination_bank_account.trim(),
        destination_bank_account_name: formValues.destination_bank_account_name.trim(),
        document_type_ids: formValues.document_type_ids.map((id) => Number(id)),
        items: normalizedItems,
        notes: formValues.notes.trim(),
      })

      if (restoredDraft) {
        clearFormDraft(FORM_DRAFT_KEYS.FRP_CREATE, draftUserIdRef.current)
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
              uploadCreatedFrpAttachment(createdFrpId, attachment, attachmentDocumentTypeId),
            ),
          )
        } catch (error) {
          throw new Error('FRP berhasil dibuat, tetapi lampiran gagal diunggah.', {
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

      setSubmitError(error.message || 'Gagal membuat FRP.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const isFormDisabled = isSubmitting || isOptionsLoading || isSwitchingOrganization
  const exchangeRate = toNumber(formValues.exchange_rate || 1)
  const totalAmountIdr = formValues.items.reduce((total, item) => {
    const unitPrice = toNumber(item.unit_price)

    return total + unitPrice * exchangeRate
  }, 0)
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
              // Tanda "*" field mandatory selalu merah.
              '& .MuiFormLabel-asterisk, & .form-control__required': { color: 'error.main' },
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
                id="dialog-create-frp-title"
                sx={{ fontWeight: 700, lineHeight: 1.3, color: '#fff' }}
              >
                {title}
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

            <TabsInformation
              isOptionsLoading={isOptionsLoading}
              isFormDisabled={isFormDisabled}
              formValues={formValues}
              fieldErrors={{
                ...fieldErrors,
                frp_date: fieldErrors.frp_date || itemsBudgetPeriodError,
              }}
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
              showAttachmentDocumentType={false}
              // "Untuk Divisi" (pemilik budget item) di samping FRP Date; default divisi sendiri.
              // Tanpa aturan CROSS_BUDGET field dikunci ke divisi auth.
              targetDepartment={{
                options: targetDepartmentOptions,
                value: getTargetKey(
                  formValues.target_department_id,
                  formValues.target_class_department_id,
                ),
                isLocked: !canSwitchTarget,
                isLoading: isBudgetLoading,
                error: fieldErrors.target_department_id || budgetScopeError,
                onChange: handleTargetDepartmentChange,
                label: 'Untuk Divisi',
                placeholder:
                  isOptionsLoading || isBudgetLoading ? 'Memuat divisi...' : 'Pilih divisi',
                helperText: canSwitchTarget
                  ? 'Mengganti divisi mengosongkan budget item.'
                  : 'Mengikuti divisi aktif Anda.',
              }}
              requesterOrganization={{
                ...requesterOrganization,
                isSwitching: isSwitchingOrganization,
                error: organizationError,
                // Ganti divisi -> company ikut pemilik divisi; ganti company -> divisi pindah
                // ke divisi milik company tsb. Pasangan company/divisi selalu konsisten.
                onDepartmentChange: switchOrganization
                  ? (departmentId) =>
                      handleOrganizationChange(
                        selectDepartment(
                          requesterOrganization.allDepartmentOptions,
                          requesterOrganization.rawCompanyOptions,
                          departmentId,
                          requesterOrganization.companyValue,
                        ),
                      )
                  : undefined,
                onCompanyChange: switchOrganization
                  ? (companyId) =>
                      handleOrganizationChange(
                        selectCompany(
                          requesterOrganization.allDepartmentOptions,
                          companyId,
                          requesterOrganization.departmentValue,
                        ),
                      )
                  : undefined,
              }}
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
            />

            <TabsItems
              formValues={formValues}
              fieldErrors={fieldErrors}
              isOptionsLoading={isOptionsLoading}
              isFormDisabled={isFormDisabled}
              budgetOptions={budgetOptions}
              isBudgetLoading={isBudgetLoading}
              updateValue={updateValue}
              updateItemValue={updateItemValue}
              removeItem={removeItem}
              addItem={addItem}
              duplicateLastItem={duplicateLastItem}
            />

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
                Total Amount (IDR)
              </Typography>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                {formatRupiah(totalAmountIdr)}
              </Typography>
            </Box>

            <Button
              type="submit"
              variant="contained"
              startIcon={<AddRoundedIcon />}
              disabled={isFormDisabled || isBudgetLoading}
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
              {isSubmitting ? 'Creating...' : isOptionsLoading ? 'Loading...' : 'Create'}
            </Button>
          </Stack>
        </Box>
      </Drawer>

      <DialogConfirmDraft
        open={isCloseConfirmOpen}
        message="FRP ini belum dikirim. Draf akan dimuat kembali saat Anda membuat FRP berikutnya."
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

export default DialogCreateFrp
