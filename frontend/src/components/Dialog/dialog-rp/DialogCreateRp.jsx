import { useCallback, useEffect, useRef, useState } from 'react'
import { useOutletContext } from 'react-router-dom'

import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Drawer from '@mui/material/Drawer'
import IconButton from '@mui/material/IconButton'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'

import api from '../../../services/api.js'
import {
  BUDGET_TARGET_MODULES,
  createFallbackTargetResult,
  getEligibleBudgetParams,
  getFormTargetKey,
  getOwnTargetKey,
  getTargetFormValues,
  loadEligibleBudgetRows,
  loadTargetDepartmentOptions,
  resolveInitialTarget,
} from '../../../services/budgetTarget.js'
import {
  formatPeriod,
  getBudgetPeriod,
  getBudgetPeriods,
  getPeriodFromDate,
  isBudgetInPeriod,
} from '../../../services/budgetPeriod.js'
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
import {
  applyProcessRestriction,
  getDestinationOptionsForProcess,
  getRequiredProcess,
} from '../../../services/rpProcessRule.js'
import { XClose } from '../../layoute/TemplateIcons.jsx'
import DialogConfirmDraft from '../DialogConfirmDraft.jsx'
import DraftRestoredBanner from '../DraftRestoredBanner.jsx'
import TabsItemsCreate from './tabs-create-rp/TabsItemsCreate.jsx'
import TabsVendorCreate from './tabs-create-rp/TabsVendorCreate.jsx'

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
  purchase_link: '',
  quantity: '1',
  unit_price: '',
})

const createInitialFormValues = () => ({
  department_id: '',
  class_department_id: '',
  for_department_id: '',
  for_class_department_id: '',
  date_required: getTodayDateValue(),
  description: '',
  vendor_name: '',
  payment_category_id: '',
  destination_department_id: '',
  target_department_id: '',
  target_class_department_id: '',
  pic_name: '',
  items: [createInitialItem()],
  notes: 'Submit RP',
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
    items: draftItems
      ? draftItems.map((item) => ({ ...createInitialItem(), ...item }))
      : initialValues.items,
  }
}

function withRequesterDepartment(values, requesterInfo) {
  // Department/class pembuat selalu dari context auth saat ini, bukan dari draf. Draf bisa
  // disimpan di context lain (switch department/company), dan target-options + budget
  // eligible dimuat untuk context auth — header RP harus sama agar validasi target cocok.
  // "Divisi" (for_department_id/for_class_department_id) juga selalu divisi auth pembuat.
  const departmentId = requesterInfo.department_id || values.department_id || ''
  const classDepartmentId =
    requesterInfo.class_department_id || values.class_department_id || departmentId

  return {
    ...values,
    department_id: departmentId,
    class_department_id: classDepartmentId,
    for_department_id: departmentId,
    for_class_department_id: classDepartmentId,
  }
}

const initialRequesterInfo = {
  company_id: '',
  company: '',
  division: '',
  request_by: '',
  department_id: '',
  class_department_id: '',
  department_code: '',
  department_name: '',
  // Dari target-options (aturan CROSS_BUDGET): boleh memilih "Untuk Divisi" selain divisi auth.
  can_switch_target: false,
}

const RP_BUDGET_MODULE = BUDGET_TARGET_MODULES.RP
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

function mapPaymentCategoryOptions(categories) {
  return categories.map((category) => {
    const id = getFirstValue(category, ['id', 'payment_category_id'])
    const name = getFirstValue(category, ['name'], `Category #${id ?? '-'}`)

    return {
      value: id,
      label: name,
    }
  })
}

function mapDestinationDepartmentOptions(departments) {
  return departments.map((department) => {
    const id = getFirstValue(department, ['department_id', 'id'])
    const code = getFirstValue(department, ['department_code_snapshot', 'code'])
    const name = getFirstValue(
      department,
      ['department_name_snapshot', 'name'],
      `Department #${id ?? '-'}`,
    )
    const className = getFirstValue(department, ['department_class_snapshot', 'class'])
    const label = [code, name, className].filter(Boolean).join(' - ')

    return {
      value: id,
      label,
      code,
      name,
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
    const departmentLabel = [departmentCode, departmentName].filter(Boolean).join(' - ')

    return {
      value: id,
      label: [code, projectName, departmentLabel].filter(Boolean).join(' - '),
      // Tahun budget (period_year master + tahun adjustment): budget hanya muncul bila
      // tahunnya sama dengan tahun Tanggal Dibutuhkan RP.
      period: getBudgetPeriod(budget),
      periods: getBudgetPeriods(budget),
      meta: {
        budgetAmount,
        budgetRemaining: remaining,
      },
    }
  })
}

// Budget RP mengikuti Target Department (department + class pemilik budget), terpisah dari
// "Untuk Divisi" (jalur approval) dan divisi pemroses. Scope dihitung dari context auth +
// target, lalu dimuat dari endpoint eligible (backend yang menegakkan aturan CROSS_BUDGET).
function getBudgetScopeKey(requesterInfo, formValues) {
  if (
    !requesterInfo?.company_id ||
    !requesterInfo?.department_id ||
    !requesterInfo?.class_department_id ||
    !getFormTargetKey(formValues)
  ) {
    return ''
  }

  return JSON.stringify(
    getEligibleBudgetParams(
      RP_BUDGET_MODULE,
      requesterInfo,
      {
        departmentId: formValues.target_department_id,
        classDepartmentId: formValues.target_class_department_id,
      },
      requesterInfo.can_switch_target,
    ),
  )
}

async function fetchRpBudgetOptions(budgetScopeKey, signal) {
  if (!budgetScopeKey) {
    return []
  }

  return mapBudgetOptions(await loadEligibleBudgetRows(JSON.parse(budgetScopeKey), signal))
}

function createEmptyBudgetState() {
  return { key: '', options: [], error: '' }
}

// Budget yang tampil hanya yang tahunnya sama dengan tahun Tanggal Dibutuhkan RP.
function getBudgetOptionsForDate(budgetOptions, dateValue) {
  const period = getPeriodFromDate(dateValue)

  return budgetOptions.filter((option) => isBudgetInPeriod(option, period))
}

function keepValidBudgetSelections(values, budgetOptions) {
  const yearBudgetOptions = getBudgetOptionsForDate(budgetOptions, values.date_required)

  return {
    ...values,
    items: values.items.map((item) =>
      hasOptionValue(yearBudgetOptions, item.budget_id) ? item : { ...item, budget_id: '' },
    ),
  }
}

// Divisi Pemroses yang diwajibkan saat "Untuk Divisi" beda dari divisi auth (lihat
// services/rpProcessRule.js): hanya divisi auth pembuat.
function getFormRequiredProcess(requesterInfo, values, targetOptions) {
  const targetKey = getFormTargetKey(values)

  if (!targetKey) {
    return null
  }

  const targetOption = targetOptions.find((option) => option.value === targetKey)

  return getRequiredProcess(
    {
      id: requesterInfo?.department_id,
      code: requesterInfo?.department_code,
      name: requesterInfo?.department_name,
    },
    {
      id: targetOption?.departmentId ?? values.target_department_id,
      code: targetOption?.departmentCode,
      name: targetOption?.departmentName,
    },
  )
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
  const companyCode = user.company_code ?? primaryCompany?.code
  const companyName = user.company ?? primaryCompany?.name ?? primaryCompany?.company_name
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
  const departmentCode =
    user.context_department_code ?? user.department_code ?? primaryDepartment?.code
  const departmentName =
    user.context_department_name ??
    user.department ??
    primaryDepartment?.name ??
    primaryDepartment?.department_name

  return {
    company_id: user.company_id ?? primaryCompany?.id ?? primaryCompany?.company_id ?? '',
    company: [companyCode, companyName].filter(Boolean).join(' - '),
    division: [departmentCode, departmentName].filter(Boolean).join(' - '),
    request_by: user.name ?? user.full_name ?? user.username ?? '',
    department_id: departmentId,
    class_department_id: classDepartmentId,
    department_code: departmentCode ?? '',
    department_name: departmentName ?? '',
  }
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

function isPositiveIntegerInput(value) {
  const normalizedValue = String(value ?? '').trim()
  const numberValue = Number(normalizedValue)

  return /^\d+$/.test(normalizedValue) && Number.isSafeInteger(numberValue) && numberValue > 0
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

function normalizeQuantityInputValue(value) {
  const numberValue = Number(value)

  return String(Number.isFinite(numberValue) ? Math.trunc(numberValue) : 1)
}

function mapDuplicateItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return [createInitialItem()]
  }

  return items.map((item) => ({
    budget_id: getFirstValue(item, ['budget_id', 'budgetId'], ''),
    memo: getFirstValue(item, ['memo'], ''),
    purchase_link: getFirstValue(item, ['purchase_link', 'purchaseLink'], ''),
    quantity: normalizeQuantityInputValue(getFirstValue(item, ['quantity'], '1')),
    unit_price: String(getFirstValue(item, ['unit_price', 'unitPrice'], '')),
  }))
}

function mapRpToDuplicateFormValues(rp) {
  return {
    department_id: '',
    class_department_id: '',
    for_department_id: getFirstValue(rp, ['for_department_id', 'forDepartmentId'], ''),
    for_class_department_id: getFirstValue(
      rp,
      ['for_class_department_id', 'forClassDepartmentId'],
      '',
    ),
    date_required: getTodayDateValue(),
    description: getFirstValue(rp, ['description'], ''),
    vendor_name: getFirstValue(rp, ['vendor_name_snapshot', 'vendor_name'], ''),
    payment_category_id: getFirstValue(rp, ['payment_category_id', 'paymentCategoryId'], ''),
    destination_department_id: getFirstValue(
      rp,
      ['destination_department_id', 'destinationDepartmentId'],
      '',
    ),
    target_department_id: String(getFirstValue(rp, ['target_department_id'], '')),
    target_class_department_id: String(getFirstValue(rp, ['target_class_department_id'], '')),
    pic_name: getFirstValue(rp, ['pic_name', 'picName'], ''),
    items: mapDuplicateItems(rp?.items),
    notes: 'Submit RP',
  }
}

function DialogCreateRp({
  isOpen = false,
  eyebrow = 'Formulir permintaan pembelian',
  title = 'Buat RP',
  duplicateFrom = null,
  onClose,
  onCreated,
}) {
  const [formValues, setFormValues] = useState(createInitialFormValues)
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [paymentCategoryOptions, setPaymentCategoryOptions] = useState([])
  const [destinationDepartmentOptions, setDestinationDepartmentOptions] = useState([])
  const [budgetState, setBudgetState] = useState(createEmptyBudgetState)
  const [requesterInfo, setRequesterInfo] = useState(initialRequesterInfo)
  const [isOptionsLoading, setIsOptionsLoading] = useState(false)
  const [optionsError, setOptionsError] = useState('')
  const [isCloseConfirmOpen, setIsCloseConfirmOpen] = useState(false)
  const [restoredDraft, setRestoredDraft] = useState(null)
  const [targetDepartmentOptions, setTargetDepartmentOptions] = useState([])
  const [targetOptionsError, setTargetOptionsError] = useState('')
  const [requesterOrganization, setRequesterOrganization] = useState(initialRequesterOrganization)
  const [isSwitchingOrganization, setIsSwitchingOrganization] = useState(false)
  const [organizationError, setOrganizationError] = useState('')
  // Naik setiap divisi/company diganti dari dialog agar semua opsi dimuat ulang.
  const [organizationReloadKey, setOrganizationReloadKey] = useState(0)
  const baselineFormValuesRef = useRef(null)
  const draftUserIdRef = useRef('')
  // Isian form yang dibawa ke context baru saat divisi/company diganti.
  const carryOverFormValuesRef = useRef(null)
  const outletContext = useOutletContext()
  const switchOrganization = outletContext?.switchOrganization

  const resetDialogState = useCallback(() => {
    setFormValues(createInitialFormValues())
    setFieldErrors({})
    setSubmitError('')
    setIsSubmitting(false)
    setPaymentCategoryOptions([])
    setDestinationDepartmentOptions([])
    setBudgetState(createEmptyBudgetState())
    setRequesterInfo(initialRequesterInfo)
    setRequesterOrganization(initialRequesterOrganization)
    setIsSwitchingOrganization(false)
    setOrganizationError('')
    setIsOptionsLoading(false)
    setOptionsError('')
    setIsCloseConfirmOpen(false)
    setRestoredDraft(null)
    setTargetDepartmentOptions([])
    setTargetOptionsError('')
    baselineFormValuesRef.current = null
    carryOverFormValuesRef.current = null
  }, [])

  const handleClose = useCallback(() => {
    resetDialogState()
    onClose?.()
  }, [onClose, resetDialogState])

  const hasUnsavedChanges = () => {
    const baseline =
      baselineFormValuesRef.current ?? serializeFormValues(createInitialFormValues())

    return serializeFormValues(formValues) !== baseline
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
    const isSaved = saveFormDraft(FORM_DRAFT_KEYS.RP_CREATE, draftUserIdRef.current, formValues)

    if (!isSaved) {
      setIsCloseConfirmOpen(false)
      setSubmitError('Draf gagal disimpan di peramban ini. Silakan coba lagi atau kirim RP.')
      return
    }

    handleClose()
  }

  const handleDiscardAndClose = () => {
    if (restoredDraft) {
      clearFormDraft(FORM_DRAFT_KEYS.RP_CREATE, draftUserIdRef.current)
    }

    handleClose()
  }

  const handleDiscardRestoredDraft = () => {
    const ownTargetOption =
      targetDepartmentOptions.find((option) => option.value === getOwnTargetKey(requesterInfo)) ??
      null
    const initialValues = {
      ...withRequesterDepartment(createInitialFormValues(), requesterInfo),
      ...getTargetFormValues(ownTargetOption),
    }

    clearFormDraft(FORM_DRAFT_KEYS.RP_CREATE, draftUserIdRef.current)
    baselineFormValuesRef.current = serializeFormValues(initialValues)
    setFormValues(initialValues)
    setFieldErrors({})
    setRestoredDraft(null)
  }

  const updateValue = (fieldName, value) => {
    // "Divisi" (for_department_id/for_class_department_id) selalu dari context auth.
    if (fieldName === 'for_department_id' || fieldName === 'for_class_department_id') {
      return
    }

    if (fieldName === 'date_required') {
      // Ganti tahun Tanggal Dibutuhkan: budget item di luar tahun baru dikosongkan.
      setFormValues((currentValues) =>
        keepValidBudgetSelections({ ...currentValues, date_required: value }, budgetOptions),
      )
    } else {
      setFormValues((currentValues) => ({
        ...currentValues,
        [fieldName]: value,
      }))
    }

    setFieldErrors((currentErrors) =>
      currentErrors[fieldName] ? { ...currentErrors, [fieldName]: '' } : currentErrors,
    )
  }

  // Ganti divisi/company dari dialog = ganti context aktif (sama dengan switcher di header),
  // karena backend memvalidasi RP terhadap context auth. Isian form dibawa ke context baru.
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
      carryOverFormValuesRef.current = formValues
      setOrganizationReloadKey((currentKey) => currentKey + 1)
    } catch (error) {
      setOrganizationError(error.message || 'Gagal mengganti divisi atau company.')
    } finally {
      setIsSwitchingOrganization(false)
    }
  }

  // Ganti Target Department: kosongkan budget item agar tidak mengirim budget ID dari scope
  // sebelumnya. Budget eligible dimuat ulang otomatis karena budgetScopeKey berubah.
  const handleTargetDepartmentChange = (option) => {
    if (!option || option.value === getFormTargetKey(formValues)) {
      return
    }

    setFormValues((currentValues) => {
      const nextValues = {
        ...currentValues,
        ...getTargetFormValues(option),
        items: currentValues.items.map((item) => ({ ...item, budget_id: '' })),
      }

      return applyProcessRestriction(
        nextValues,
        getFormRequiredProcess(requesterInfo, nextValues, targetDepartmentOptions),
        destinationDepartmentOptions,
      )
    })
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
          paymentCategoriesResponse,
          destinationDepartmentsResponse,
          departmentCompanyMap,
        ] = await Promise.all([
          api.auth.me({
            signal: controller.signal,
          }),
          api.rpPaymentCategories.list(
            {
              page: 1,
              limit: 100,
              is_active: 1,
            },
            {
              signal: controller.signal,
            },
          ),
          api.rpDestinationDepartments.list(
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
        const userRequesterInfo = getUserRequesterInfo(authUser)
        const carryOverFormValues = carryOverFormValuesRef.current
        const isOrganizationReload = Boolean(carryOverFormValues)
        const duplicateFormValues = duplicateFrom ? mapRpToDuplicateFormValues(duplicateFrom) : null
        const draftUserId = getFirstValue(authUser, ['id', 'user_id', 'userId'], '')
        const storedDraft =
          duplicateFormValues || isOrganizationReload
            ? null
            : loadFormDraft(FORM_DRAFT_KEYS.RP_CREATE, draftUserId)
        const draftFormValues = storedDraft ? normalizeDraftFormValues(storedDraft.values) : null
        const prefilledFormValues = carryOverFormValues ?? duplicateFormValues ?? draftFormValues

        // Target Department + budget eligible selalu dimuat ulang dari context auth saat ini
        // (company/department/class), jadi tidak ada cache option dari context lain.
        let targetResult = createFallbackTargetResult(userRequesterInfo)
        let nextTargetOptionsError = ''

        try {
          targetResult = await loadTargetDepartmentOptions(
            RP_BUDGET_MODULE,
            userRequesterInfo,
            controller.signal,
          )
        } catch (error) {
          if (error.name === 'AbortError') {
            throw error
          }

          nextTargetOptionsError = error.message || 'Gagal memuat target department.'
        }

        const selectedTargetOption = resolveInitialTarget(
          targetResult,
          getFormTargetKey(prefilledFormValues ?? {}),
        )
        const nextRequesterInfo = {
          ...userRequesterInfo,
          can_switch_target: targetResult.canSwitchTarget,
        }
        const initialFormValues = {
          ...withRequesterDepartment(
            prefilledFormValues ?? createInitialFormValues(),
            nextRequesterInfo,
          ),
          ...getTargetFormValues(selectedTargetOption),
        }
        const nextBudgetScopeKey = getBudgetScopeKey(nextRequesterInfo, initialFormValues)
        let nextBudgetOptions = []
        let nextBudgetError = ''

        try {
          nextBudgetOptions = await fetchRpBudgetOptions(nextBudgetScopeKey, controller.signal)
        } catch (error) {
          if (error.name === 'AbortError') {
            throw error
          }

          nextBudgetError = error.message || 'Gagal memuat anggaran RP.'
        }

        // Budget dari draf/duplikat yang tidak sesuai target RP saat ini dikosongkan.
        let nextFormValues = keepValidBudgetSelections(initialFormValues, nextBudgetOptions)

        let nextPaymentCategoryOptions = mapPaymentCategoryOptions(
          getRowsFromResponse(paymentCategoriesResponse),
        )
        let nextDestinationDepartmentOptions = mapDestinationDepartmentOptions(
          getRowsFromResponse(destinationDepartmentsResponse),
        )

        if (duplicateFormValues) {
          nextPaymentCategoryOptions = ensureOption(
            nextPaymentCategoryOptions,
            duplicateFormValues.payment_category_id,
            getFirstValue(
              duplicateFrom,
              ['payment_category_name_snapshot', 'payment_category_name'],
              '',
            ),
          )
          nextDestinationDepartmentOptions = ensureOption(
            nextDestinationDepartmentOptions,
            duplicateFormValues.destination_department_id,
            [
              getFirstValue(duplicateFrom, ['destination_department_code_snapshot'], ''),
              getFirstValue(duplicateFrom, ['destination_department_name_snapshot'], ''),
              getFirstValue(duplicateFrom, ['destination_department_class_snapshot'], ''),
            ]
              .filter(Boolean)
              .join(' - '),
          )
        }

        // Aturan divisi pemroses: Divisi Pemroses dari draf/duplikat ikut dikoreksi.
        nextFormValues = applyProcessRestriction(
          nextFormValues,
          getFormRequiredProcess(nextRequesterInfo, nextFormValues, targetResult.options),
          nextDestinationDepartmentOptions,
        )

        draftUserIdRef.current = draftUserId
        carryOverFormValuesRef.current = null

        // Ganti context tidak mengubah baseline/draf: isian user tetap dianggap belum tersimpan.
        if (!isOrganizationReload) {
          baselineFormValuesRef.current = serializeFormValues(nextFormValues)
          setRestoredDraft(storedDraft ? { savedAt: storedDraft.savedAt } : null)
        }

        setRequesterInfo(nextRequesterInfo)
        setRequesterOrganization(
          createRequesterOrganization(authUser, userRequesterInfo, departmentCompanyMap),
        )
        setFormValues(nextFormValues)
        setPaymentCategoryOptions(nextPaymentCategoryOptions)
        setDestinationDepartmentOptions(nextDestinationDepartmentOptions)
        setTargetDepartmentOptions(targetResult.options)
        setTargetOptionsError(nextTargetOptionsError)
        setBudgetState({
          key: nextBudgetScopeKey,
          options: nextBudgetOptions,
          error: nextBudgetError,
        })
      } catch (error) {
        if (error.name === 'AbortError') {
          return
        }

        setPaymentCategoryOptions([])
        setDestinationDepartmentOptions([])
        setBudgetState(createEmptyBudgetState())
        setTargetDepartmentOptions([])
        setRequesterInfo(initialRequesterInfo)
        setRequesterOrganization(initialRequesterOrganization)
        setOptionsError(error.message || 'Gagal memuat pilihan RP.')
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

  const budgetScopeKey = isOpen ? getBudgetScopeKey(requesterInfo, formValues) : ''
  const loadedBudgetScopeKey = budgetState.key
  const isBudgetScopeLoaded = loadedBudgetScopeKey === budgetScopeKey
  const budgetOptions = isBudgetScopeLoaded ? budgetState.options : []
  const rpPeriod = getPeriodFromDate(formValues.date_required)
  const yearBudgetOptions = getBudgetOptionsForDate(budgetOptions, formValues.date_required)
  const budgetOptionsError = isBudgetScopeLoaded ? budgetState.error : ''
  const isBudgetOptionsLoading = Boolean(budgetScopeKey) && !isBudgetScopeLoaded
  const requiredProcess = getFormRequiredProcess(
    requesterInfo,
    formValues,
    targetDepartmentOptions,
  )
  const visibleDestinationDepartmentOptions = getDestinationOptionsForProcess(
    destinationDepartmentOptions,
    requiredProcess,
  )

  // Muat ulang dropdown budget saat scope berubah (mis. user mengganti Target Department).
  useEffect(() => {
    if (!budgetScopeKey || budgetScopeKey === loadedBudgetScopeKey) {
      return undefined
    }

    const controller = new AbortController()

    fetchRpBudgetOptions(budgetScopeKey, controller.signal)
      .then((nextBudgetOptions) => {
        setBudgetState({ key: budgetScopeKey, options: nextBudgetOptions, error: '' })
      })
      .catch((error) => {
        if (error.name === 'AbortError') {
          return
        }

        setBudgetState({
          key: budgetScopeKey,
          options: [],
          error: error.message || 'Gagal memuat anggaran RP.',
        })
      })

    return () => {
      controller.abort()
    }
  }, [budgetScopeKey, loadedBudgetScopeKey])

  const handleSubmit = async (event) => {
    event.preventDefault()

    const nextFieldErrors = {}
    const normalizedItems = formValues.items.map((item) => {
      const quantity = Number(item.quantity)
      const unitPrice = Number(item.unit_price)

      return {
        budget_id: item.budget_id,
        memo: item.memo.trim(),
        purchase_link: item.purchase_link.trim(),
        quantity,
        unit_price: unitPrice,
        // Estimasi value = nominal item; tidak dikalikan jumlah.
        amount: unitPrice,
      }
    })

    if (!formValues.date_required) {
      nextFieldErrors.date_required = 'Tanggal dibutuhkan wajib diisi.'
    }

    if (!formValues.description.trim()) {
      nextFieldErrors.description = 'Deskripsi wajib diisi.'
    }

    if (!formValues.vendor_name.trim()) {
      nextFieldErrors.vendor_name = 'Vendor wajib diisi.'
    }

    if (!formValues.payment_category_id) {
      nextFieldErrors.payment_category_id = 'Kategori pembayaran wajib dipilih.'
    }

    if (!formValues.for_department_id || !formValues.for_class_department_id) {
      nextFieldErrors.for_department_id = 'Divisi tidak ditemukan pada context login Anda.'
    }

    if (!formValues.destination_department_id) {
      nextFieldErrors.destination_department_id = 'Divisi pemroses wajib dipilih.'
    } else if (
      requiredProcess &&
      !hasOptionValue(visibleDestinationDepartmentOptions, formValues.destination_department_id)
    ) {
      nextFieldErrors.destination_department_id = `Divisi pemroses hanya boleh ${requiredProcess.label}.`
    }

    if (!getFormTargetKey(formValues)) {
      nextFieldErrors.target_department_id = 'Untuk divisi wajib dipilih.'
    }

    if (!formValues.pic_name.trim()) {
      nextFieldErrors.pic_name = 'PIC wajib diisi.'
    }

    normalizedItems.forEach((item, index) => {
      if (!item.budget_id) {
        nextFieldErrors[`items.${index}.budget_id`] = 'Anggaran wajib dipilih.'
      } else if (!hasOptionValue(yearBudgetOptions, item.budget_id)) {
        nextFieldErrors[`items.${index}.budget_id`] =
          `Anggaran tidak tersedia untuk ${formatPeriod(rpPeriod)} (Tanggal Dibutuhkan).`
      }

      if (!item.memo) {
        nextFieldErrors[`items.${index}.memo`] = 'Memo wajib diisi.'
      }

      if (!isPositiveIntegerInput(formValues.items[index]?.quantity)) {
        nextFieldErrors[`items.${index}.quantity`] = 'Jumlah harus berupa bilangan bulat lebih dari 0.'
      }

      if (!Number.isFinite(item.unit_price) || item.unit_price <= 0) {
        nextFieldErrors[`items.${index}.unit_price`] = 'Nominal item harus lebih dari 0.'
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
      const response = await api.rp.create({
        company_id: requesterInfo.company_id || undefined,
        department_id: formValues.department_id || undefined,
        class_department_id: formValues.class_department_id || undefined,
        for_department_id: formValues.for_department_id,
        for_class_department_id: formValues.for_class_department_id,
        destination_department_id: formValues.destination_department_id,
        // Target = pemilik budget item; independen dari for_department & destination.
        target_department_id: Number(formValues.target_department_id),
        target_class_department_id: Number(formValues.target_class_department_id),
        date_required: formValues.date_required,
        vendor_source: 'MANUAL',
        vendor_name: formValues.vendor_name.trim(),
        payment_category_id: formValues.payment_category_id,
        pic_name: formValues.pic_name.trim(),
        description: formValues.description.trim(),
        items: normalizedItems,
        notes: formValues.notes.trim() || 'Submit RP',
      })

      if (restoredDraft) {
        clearFormDraft(FORM_DRAFT_KEYS.RP_CREATE, draftUserIdRef.current)
        setRestoredDraft(null)
      }

      await onCreated?.(response)
      handleClose()
    } catch (error) {
      if (error?.data?.errors) {
        setFieldErrors(error.data.errors)
      }

      setSubmitError(error.message || 'Gagal membuat RP.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const isFormDisabled = isSubmitting || isOptionsLoading || isSwitchingOrganization
  const isWaitingForTarget = !getFormTargetKey(formValues)
  const budgetNoOptionsText = isWaitingForTarget
    ? 'Pilih "Untuk Divisi" terlebih dahulu untuk memuat anggaran.'
    : rpPeriod
      ? `Anggaran aktif ${formatPeriod(rpPeriod)} tidak ditemukan untuk divisi ini.`
      : 'Anggaran aktif tidak ditemukan untuk divisi ini.'
  const totalAmount = formValues.items.reduce((total, item) => {
    const unitPrice = Number(item.unit_price)

    return total + (Number.isFinite(unitPrice) ? unitPrice : 0)
  }, 0)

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
                id="dialog-create-rp-title"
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

            <TabsVendorCreate
              formValues={formValues}
              fieldErrors={fieldErrors}
              isOptionsLoading={isOptionsLoading}
              isFormDisabled={isFormDisabled}
              paymentCategoryOptions={paymentCategoryOptions}
              destinationDepartmentOptions={visibleDestinationDepartmentOptions}
              destinationHelperText={
                requiredProcess
                  ? `Hanya ${requiredProcess.label} (divisi Anda) untuk RP divisi lain.`
                  : ''
              }
              requesterOrganization={{
                ...requesterOrganization,
                isSwitching: isSwitchingOrganization,
                error: organizationError || fieldErrors.for_department_id,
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
              // "Untuk Divisi" (pemilik budget) selalu tampil; default divisi sendiri.
              // Tanpa aturan CROSS_BUDGET field dikunci (disabled) ke divisi auth.
              targetDepartment={{
                options: targetDepartmentOptions,
                value: getFormTargetKey(formValues),
                isLocked: !requesterInfo.can_switch_target,
                isLoading: isOptionsLoading,
                error: fieldErrors.target_department_id || targetOptionsError,
                onChange: handleTargetDepartmentChange,
                label: 'Untuk Divisi',
                placeholder: isOptionsLoading ? 'Memuat divisi...' : 'Pilih divisi',
                helperText: requesterInfo.can_switch_target
                  ? 'Mengganti divisi mengosongkan anggaran item.'
                  : 'Mengikuti divisi aktif Anda.',
              }}
              updateValue={updateValue}
            />

            <TabsItemsCreate
              formValues={formValues}
              fieldErrors={fieldErrors}
              isOptionsLoading={isOptionsLoading || isBudgetOptionsLoading}
              isFormDisabled={isFormDisabled}
              budgetOptions={yearBudgetOptions}
              budgetNoOptionsText={budgetNoOptionsText}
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
            {budgetOptionsError ? (
              <Alert severity="error" sx={{ mb: 2 }}>
                {budgetOptionsError}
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
                Total RP (IDR)
              </Typography>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                {formatRupiah(totalAmount)}
              </Typography>
            </Box>

            <Button
              type="submit"
              variant="contained"
              disabled={isFormDisabled || isBudgetOptionsLoading}
              sx={{
                height: 44,
                minWidth: 140,
                px: 2.25,
                borderRadius: '8px',
                textTransform: 'none',
                fontSize: '0.875rem',
                fontWeight: 600,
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
              {isSubmitting ? 'Menyimpan...' : isOptionsLoading ? 'Memuat...' : 'Buat RP'}
            </Button>
          </Stack>
        </Box>
      </Drawer>

      <DialogConfirmDraft
        open={isCloseConfirmOpen}
        message="RP ini belum dikirim. Draf akan dimuat kembali saat Anda membuat RP berikutnya."
        onSaveDraft={handleSaveDraftAndClose}
        onDiscard={handleDiscardAndClose}
        onCancel={() => setIsCloseConfirmOpen(false)}
      />
    </>
  )
}

export default DialogCreateRp
