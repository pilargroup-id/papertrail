import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'

import api from '../../../../services/api.js'
import { ChevronLeft } from '../../../../components/layoute/TemplateIcons.jsx'
import MobileTabsInformation from './tabs-create-mobile/TabsInformation.jsx'
import MobileTabsItems from './tabs-create-mobile/TabsItems.jsx'
import MobileTabsVendor from './tabs-create-mobile/TabsVendor.jsx'
import MobileTabsAttachment from './tabs-create-mobile/TabsAttachment.jsx'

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
  document_type_ids: [],
  items: [createInitialItem()],
  notes: '',
})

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

const FRP_BUDGET_ACCESS_MODULE = 'FRP'
const CROSS_BUDGET_ACCESS_TYPE = 'CROSS_BUDGET'

const frpTabs = [
  {
    id: 'information',
    label: 'Information',
  },
  {
    id: 'vendor',
    label: 'Vendor',
  },
  {
    id: 'items',
    label: 'Items',
  },
  {
    id: 'attachment',
    label: 'Attachment',
  },
]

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
    const departmentId = getFirstValue(budget, ['department_id', 'departmentId'], '')
    const departmentLabel =
      [
        getFirstValue(budget, ['department_code_snapshot', 'department_code'], ''),
        getFirstValue(budget, ['department_name_snapshot', 'department_name'], ''),
      ]
        .filter(Boolean)
        .join(' - ') || (departmentId ? `Divisi #${departmentId}` : 'Tanpa divisi')

    return {
      value: id,
      label: [code, projectName].filter(Boolean).join(' - '),
      // Budget dikelompokkan per divisi (departemen anggaran). Backend mewajibkan semua
      // item FRP memakai anggaran dari departemen yang sama.
      group: departmentLabel,
      departmentId: departmentId === '' ? '' : String(departmentId),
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

function normalizeText(value) {
  return String(value ?? '').trim().toUpperCase()
}

function isActiveRecord(record) {
  const isActive = getFirstValue(record, ['is_active', 'isActive'], 1)

  return Number(isActive) !== 0
}

function hasCrossBudgetAccess(requesterInfo = {}, budgetAccessRules = []) {
  // Backend (buildFrpItems) mengecek aturan CROSS_BUDGET berdasarkan departemen pemohon FRP.
  const requesterDepartmentId = requesterInfo.department_id

  return budgetAccessRules.some((rule) => {
    const ruleDepartmentId = getFirstValue(rule, ['department_id', 'departmentId'])
    const moduleName = normalizeText(getFirstValue(rule, ['module'], FRP_BUDGET_ACCESS_MODULE))
    const accessType = normalizeText(
      getFirstValue(rule, ['access_type', 'accessType'], CROSS_BUDGET_ACCESS_TYPE),
    )

    return (
      isActiveRecord(rule) &&
      moduleName === FRP_BUDGET_ACCESS_MODULE &&
      accessType === CROSS_BUDGET_ACCESS_TYPE &&
      requesterDepartmentId !== '' &&
      requesterDepartmentId !== undefined &&
      requesterDepartmentId !== null &&
      String(requesterDepartmentId) === String(ruleDepartmentId)
    )
  })
}

function filterBudgetsByRequesterScope(budgets, requesterInfo, canUseCrossBudget) {
  const requesterCompanyId = requesterInfo.company_id
  const requesterDepartmentId = requesterInfo.department_id
  const requesterClassDepartmentId = requesterInfo.class_department_id

  return budgets.filter((budget) => {
    const budgetCompanyId = getFirstValue(budget, ['company_id', 'companyId'], '')

    // Anggaran harus berada di perusahaan yang sama dengan pemohon.
    if (requesterCompanyId && budgetCompanyId && String(budgetCompanyId) !== String(requesterCompanyId)) {
      return false
    }

    if (canUseCrossBudget) {
      return true
    }

    // Tanpa CROSS_BUDGET, anggaran wajib sama departemen DAN kelas dengan pemohon.
    const budgetDepartmentId = getFirstValue(budget, ['department_id', 'departmentId'], '')
    const budgetClassDepartmentId = getFirstValue(
      budget,
      ['class_department_id', 'classDepartmentId'],
      '',
    )

    return (
      Boolean(requesterDepartmentId) &&
      Boolean(requesterClassDepartmentId) &&
      String(budgetDepartmentId) === String(requesterDepartmentId) &&
      String(budgetClassDepartmentId) === String(requesterClassDepartmentId)
    )
  })
}

function getBudgetListParams(requesterInfo, canUseCrossBudget) {
  const params = {
    page: 1,
    limit: 200,
    is_active: 1,
  }

  if (requesterInfo.company_id) {
    params.company_id = requesterInfo.company_id
  }

  if (!canUseCrossBudget) {
    params.department_id = requesterInfo.department_id || undefined
    params.class_department_id = requesterInfo.class_department_id || undefined
  }

  return params
}

function getAuthUser(response) {
  return response?.data?.data ?? response?.data ?? response ?? {}
}

function getCreatedFrpId(response) {
  return response?.data?.id ?? response?.data?.data?.id ?? response?.id ?? ''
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
  const companyCode = user.company_code ?? primaryCompany?.code
  const companyName = user.company ?? primaryCompany?.name ?? primaryCompany?.company_name
  // Sama dengan resolveSelectedCompany di backend: company_id user, lalu perusahaan utama.
  const companyId = user.company_id ?? primaryCompany?.id ?? primaryCompany?.company_id ?? ''
  const departmentId =
    user.context_department_id ??
    user.department_id ??
    primaryDepartment?.department_id ??
    primaryDepartment?.id ??
    ''
  const classDepartmentId =
    user.class_department_id ??
    primaryDepartment?.class_department_id ??
    primaryDepartment?.id ??
    departmentId
  const departmentCode = user.department_code ?? primaryDepartment?.code
  const departmentName =
    user.department ?? primaryDepartment?.name ?? primaryDepartment?.department_name

  return {
    company: [companyCode, companyName].filter(Boolean).join(' - '),
    company_id: companyId,
    division: [departmentCode, departmentName].filter(Boolean).join(' - '),
    request_by: user.name ?? user.full_name ?? user.username ?? '',
    department_id: departmentId,
    class_department_id: classDepartmentId,
  }
}

function MobileScreenCreateFrp({
  isOpen = false,
  mode = 'dialog',
  eyebrow = 'Form request payment',
  title = 'Create FRP',
  onClose,
  onCreated,
}) {
  const [formValues, setFormValues] = useState(createInitialFormValues)
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [activeTab, setActiveTab] = useState(frpTabs[0].id)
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
  const attachmentFilesRef = useRef([])

  const resetDialogState = () => {
    revokeAttachmentPreviewUrls()
    setFormValues(createInitialFormValues())
    setFieldErrors({})
    setSubmitError('')
    setIsSubmitting(false)
    setActiveTab(frpTabs[0].id)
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
  }

  const handleClose = () => {
    resetDialogState()
    onClose?.()
  }
  const handleCloseEvent = useEffectEvent(handleClose)

  const handleTabChange = (_, nextValue) => {
    setActiveTab(nextValue)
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

  const revokeAttachmentPreviewUrls = (files = attachmentFilesRef.current) => {
    files.forEach((item) => {
      if (item.previewUrl) {
        URL.revokeObjectURL(item.previewUrl)
      }
    })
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
        const [
          authResponse,
          budgetAccessRulesResponse,
          vendorsResponse,
          vendorBanksResponse,
          externalDocumentTypesResponse,
          paymentMethodsResponse,
          frpDocumentTypesResponse,
        ] = await Promise.all([
          api.auth.me({
            signal: controller.signal,
          }),
          api.budgetAccessRules.list(
            {
              page: 1,
              limit: 200,
              module: FRP_BUDGET_ACCESS_MODULE,
              access_type: CROSS_BUDGET_ACCESS_TYPE,
              is_active: 1,
            },
            {
              signal: controller.signal,
            },
          ),
          api.vendors.list(
            {
              page: 1,
              limit: 100,
              is_active: 1,
            },
            {
              signal: controller.signal,
            },
          ),
          api.vendorBankAccounts.list(
            {
              page: 1,
              limit: 200,
              is_active: 1,
            },
            {
              signal: controller.signal,
            },
          ),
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
        ])
        const authUser = getAuthUser(authResponse)
        const nextRequesterInfo = getUserRequesterInfo(authUser)
        const canUseCrossBudget = hasCrossBudgetAccess(
          nextRequesterInfo,
          getRowsFromResponse(budgetAccessRulesResponse),
        )
        const budgetsResponse = await api.budgets.list(
          getBudgetListParams(nextRequesterInfo, canUseCrossBudget),
          {
            signal: controller.signal,
          },
        )
        const visibleBudgetRows = filterBudgetsByRequesterScope(
          getRowsFromResponse(budgetsResponse),
          nextRequesterInfo,
          canUseCrossBudget,
        )

        setRequesterInfo(nextRequesterInfo)
        setVendorOptions(mapVendorOptions(getRowsFromResponse(vendorsResponse)))
        setVendorBankOptions(mapVendorBankOptions(getRowsFromResponse(vendorBanksResponse)))
        setExternalDocumentTypeOptions(
          mapCodeNameOptions(getRowsFromResponse(externalDocumentTypesResponse), 'External document'),
        )
        setPaymentMethodOptions(
          mapCodeNameOptions(getRowsFromResponse(paymentMethodsResponse), 'Payment method'),
        )
        setFrpDocumentTypeOptions(
          mapNameOptions(getRowsFromResponse(frpDocumentTypesResponse), 'FRP document'),
        )
        setBudgetOptions(sortBudgetOptionsByDivision(mapBudgetOptions(visibleBudgetRows)))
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
        setRequesterInfo(initialRequesterInfo)
        setOptionsError(error.message || 'Gagal memuat pilihan FRP.')
      } finally {
        if (!controller.signal.aborted) {
          setIsOptionsLoading(false)
        }
      }
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        handleCloseEvent()
      }
    }

    loadOptions()
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      controller.abort()
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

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
    const exchangeRate = Number(formValues.exchange_rate)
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
      nextFieldErrors.description = 'Description wajib diisi.'
    }

    if (!formValues.currency_code) {
      nextFieldErrors.currency_code = 'Currency wajib dipilih.'
    }

    if (!Number.isFinite(exchangeRate) || exchangeRate <= 0) {
      nextFieldErrors.exchange_rate = 'Exchange rate harus lebih dari 0.'
    }

    if (!formValues.vendor_id) {
      nextFieldErrors.vendor_id = 'Vendor wajib dipilih.'
    }

    if (!formValues.external_document_type_id) {
      nextFieldErrors.external_document_type_id = 'External document type wajib dipilih.'
    }

    if (!formValues.external_document_number.trim()) {
      nextFieldErrors.external_document_number = 'External document number wajib diisi.'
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

    if (attachmentDraft.files.length > 0 && !attachmentDraft.documentTypeId) {
      nextFieldErrors.attachment_document_type_id = 'Attachment document type wajib dipilih.'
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
        nextFieldErrors[`items.${index}.budget_id`] = 'Budget wajib dipilih.'
      }

      if (!item.memo) {
        nextFieldErrors[`items.${index}.memo`] = 'Memo item wajib diisi.'
      }

      if (!isPositiveIntegerInput(formValues.items[index]?.quantity)) {
        nextFieldErrors[`items.${index}.quantity`] = 'Quantity harus berupa angka bulat lebih dari 0.'
      }

      if (!Number.isFinite(item.unit_price) || item.unit_price < 0) {
        nextFieldErrors[`items.${index}.unit_price`] = 'Estimasi value harus berupa angka valid.'
      }
    })

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors)

      if (
        nextFieldErrors.frp_date ||
        nextFieldErrors.description ||
        nextFieldErrors.external_document_type_id ||
        nextFieldErrors.external_document_number
      ) {
        setActiveTab('information')
      } else if (
        nextFieldErrors.vendor_id ||
        nextFieldErrors.payment_method_id ||
        nextFieldErrors.payment_date ||
        nextFieldErrors.currency_code ||
        nextFieldErrors.exchange_rate ||
        nextFieldErrors.destination_bank_name ||
        nextFieldErrors.destination_bank_account ||
        nextFieldErrors.destination_bank_account_name
      ) {
        setActiveTab('vendor')
      } else if (
        nextFieldErrors.document_type_ids ||
        nextFieldErrors.attachment_document_type_id ||
        nextFieldErrors.attachment_file
      ) {
        setActiveTab('attachment')
      } else {
        setActiveTab('items')
      }

      return
    }

    setFieldErrors({})
    setSubmitError('')
    setIsSubmitting(true)

    try {
      const response = await api.frp.create({
        frp_date: formValues.frp_date,
        description: formValues.description.trim(),
        currency_code: formValues.currency_code,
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
              api.frp.attachments.upload(createdFrpId, {
                file: attachment.file,
                documentTypeId: attachmentDraft.documentTypeId,
              }),
            ),
          )
        } catch (error) {
          setActiveTab('attachment')
          throw new Error(error.message || 'FRP berhasil dibuat, tetapi attachment gagal diupload.')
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

  if (!isOpen) {
    return null
  }

  const isScreenMode = mode === 'screen'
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
  const activeStepIndex = frpTabs.findIndex((tab) => tab.id === activeTab)
  const activeStepLabel = `Step ${activeStepIndex + 1} of ${frpTabs.length}`

  const renderActivePanel = () => {
    if (activeTab === 'information') {
      return (
        <MobileTabsInformation
          requesterInfo={requesterInfo}
          isOptionsLoading={isOptionsLoading}
          isFormDisabled={isFormDisabled}
          formValues={formValues}
          fieldErrors={fieldErrors}
          externalDocumentTypeOptions={externalDocumentTypeOptions}
          updateValue={updateValue}
        />
      )
    }

    if (activeTab === 'vendor') {
      return (
        <MobileTabsVendor
          formValues={formValues}
          fieldErrors={fieldErrors}
          isOptionsLoading={isOptionsLoading}
          isFormDisabled={isFormDisabled}
          vendorOptions={vendorOptions}
          filteredVendorBankOptions={filteredVendorBankOptions}
          paymentMethodOptions={paymentMethodOptions}
          updateValue={updateValue}
          handleVendorBankChange={handleVendorBankChange}
        />
      )
    }

    if (activeTab === 'attachment') {
      return (
        <MobileTabsAttachment
          formValues={formValues}
          fieldErrors={fieldErrors}
          isOptionsLoading={isOptionsLoading}
          isFormDisabled={isFormDisabled}
          frpDocumentTypeDropdownOptions={frpDocumentTypeDropdownOptions}
          attachmentDocumentTypeOptions={attachmentDocumentTypeOptions}
          attachmentDraft={attachmentDraft}
          updateDocumentTypeIds={updateDocumentTypeIds}
          updateAttachmentDocumentType={updateAttachmentDocumentType}
          updateAttachmentFile={updateAttachmentFile}
          removeAttachmentDraft={removeAttachmentDraft}
          previewAttachmentDraft={previewAttachmentDraft}
        />
      )
    }

    return (
      <MobileTabsItems
        formValues={formValues}
        fieldErrors={fieldErrors}
        isOptionsLoading={isOptionsLoading}
        isFormDisabled={isFormDisabled}
        budgetOptions={budgetOptions}
        updateItemValue={updateItemValue}
        removeItem={removeItem}
        addItem={addItem}
      />
    )
  }

  const formNode = (
    <form
      className={isScreenMode ? 'frp-mobile-create-page__form-node' : undefined}
      onSubmit={handleSubmit}
    >
          {!isScreenMode ? (
          <div className="dashboard-popup__header">
            <div>
              <p className="dashboard-popup__eyebrow">
                {eyebrow} · {activeStepLabel}
              </p>
              <h2 className="dashboard-popup__title" id="dialog-create-frp-title">
                {title}
              </h2>
            </div>
          </div>
          ) : null}

          <div className={isScreenMode ? 'frp-mobile-create-page__body' : 'dashboard-popup__body'}>
            <div className="register-user-popup__layout">
              <div className="register-user-popup__main">
                <div className="register-user-popup__form">
                  <div
                    className={
                      isScreenMode
                        ? 'frp-dialog__tabbed-container frp-dialog__tabbed-container--mobile-create'
                        : 'frp-dialog__tabbed-container'
                    }
                  >
                    <div className="frp-dialog__tabs-shell">
                      <Tabs
                        value={activeTab}
                        onChange={handleTabChange}
                        textColor="primary"
                        indicatorColor="primary"
                        aria-label="FRP tabs"
                        variant={isScreenMode ? 'scrollable' : 'fullWidth'}
                        scrollButtons={false}
                        allowScrollButtonsMobile
                        className="frp-dialog__tabs"
                        sx={{
                          minHeight: isScreenMode ? 38 : 44,
                          '& .MuiTabs-flexContainer': {
                            gap: isScreenMode ? '0.35rem' : '0.4rem',
                            justifyContent: isScreenMode ? 'flex-start' : 'initial',
                          },
                          '& .MuiTabs-indicator': {
                            display: isScreenMode ? 'none' : 'block',
                            height: 2,
                            borderRadius: 999,
                            backgroundColor: 'var(--primary-blue)',
                          },
                        }}
                      >
                        {frpTabs.map((tab) => (
                          <Tab
                            key={tab.id}
                            id={`frp-tab-${tab.id}`}
                            aria-controls={`frp-panel-${tab.id}`}
                            value={tab.id}
                            label={tab.label}
                            disableRipple
                            className="frp-dialog__mui-tab"
                            sx={{
                              minHeight: isScreenMode ? 36 : 44,
                              minWidth: isScreenMode ? 'auto' : undefined,
                              flex: isScreenMode ? '0 0 auto' : undefined,
                              borderRadius: isScreenMode ? '999px' : '10px 10px 0 0',
                              padding: isScreenMode ? '0.45rem 0.78rem' : undefined,
                              color: '#607089',
                              fontSize: isScreenMode ? '0.78rem' : '0.86rem',
                              fontWeight: 700,
                              letterSpacing: 0,
                              textTransform: 'none',
                              transition: 'background-color 0.2s ease, color 0.2s ease',
                              '&.Mui-selected': {
                                color: 'var(--primary-blue)',
                                backgroundColor: isScreenMode
                                  ? '#ffffff'
                                  : 'rgba(26, 42, 87, 0.08)',
                                boxShadow: isScreenMode
                                  ? '0 6px 14px rgba(16, 28, 54, 0.1)'
                                  : 'none',
                              },
                            }}
                          />
                        ))}
                      </Tabs>
                    </div>

                    <div
                      className="frp-dialog__panel"
                      id={`frp-panel-${activeTab}`}
                      role="tabpanel"
                      aria-labelledby={`frp-tab-${activeTab}`}
                    >
                      {renderActivePanel()}
                    </div>
                  </div>

                  {optionsError ? <p className="form-control__message">{optionsError}</p> : null}
                  {submitError ? <p className="form-control__message">{submitError}</p> : null}
                </div>
              </div>
            </div>
          </div>

          <div
            className={
              isScreenMode
                ? 'frp-mobile-create-page__actions'
                : 'dashboard-popup__actions'
            }
          >
            <button
              type="button"
              className={
                isScreenMode
                  ? 'frp-mobile-create-page__button frp-mobile-create-page__button--secondary'
                  : 'dashboard-popup__button dashboard-popup__button--secondary'
              }
              onClick={handleClose}
              disabled={isSubmitting}
            >
              Batal
            </button>
            <button
              type="submit"
              className={
                isScreenMode
                  ? 'frp-mobile-create-page__button frp-mobile-create-page__button--primary'
                  : 'dashboard-popup__button dashboard-popup__button--primary'
              }
              disabled={isFormDisabled}
            >
              {isSubmitting ? 'Creating...' : isOptionsLoading ? 'Loading...' : 'Create'}
            </button>
          </div>
    </form>
  )

  if (isScreenMode) {
    return (
      <section className="frp-mobile-detail-page frp-mobile-create-page" aria-label={title}>
        <header className="frp-mobile-create-page__header">
          <button
            className="frp-mobile-create-page__back"
            type="button"
            onClick={handleClose}
            aria-label="Kembali ke daftar FRP"
            disabled={isSubmitting}
          >
            <ChevronLeft size={20} />
          </button>
          <div className="frp-mobile-create-page__heading">
            <p className="frp-mobile-create-page__eyebrow">
              {eyebrow} - {activeStepLabel}
            </p>
            <h2 className="frp-mobile-create-page__title">{title}</h2>
          </div>
        </header>

        <div className="register-user-popup entity-form-popup entity-form-popup--budget-type entity-form-popup--frp frp-mobile-create-page__form">
          {formNode}
        </div>
      </section>
    )
  }

  if (typeof document === 'undefined') {
    return null
  }

  const dialogNode = (
    <div className="dashboard-popup-overlay" role="presentation" onClick={handleClose}>
      <div
        className="dashboard-popup register-user-popup entity-form-popup entity-form-popup--budget-type entity-form-popup--frp"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-create-frp-title"
        onClick={(event) => event.stopPropagation()}
      >
        {formNode}
      </div>
    </div>
  )

  return createPortal(dialogNode, document.body)
}

export default MobileScreenCreateFrp
