import api from './api.js'

// Target Department (pemilik budget item) untuk form FRP/RP.
// Lihat .docs/2026-12-03T14_44_00-papertrail-target-budget-department-fe-guide.md
// Context pembuat (company/department/class) tetap dari auth/me; target hanya menentukan
// budget mana yang boleh dipakai item, bukan requester/approval department.

export const BUDGET_TARGET_MODULES = {
  FRP: 'FRP',
  RP: 'RP',
}

// Backend membatasi limit list budget maksimal 100 per halaman.
const ELIGIBLE_BUDGET_PAGE_LIMIT = 100
const MAX_ELIGIBLE_BUDGET_PAGES = 20

function getFirstValue(source, keys, fallback = '') {
  const matchedKey = keys.find((key) => source?.[key] !== undefined && source?.[key] !== null)

  return matchedKey ? source[matchedKey] : fallback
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

  return []
}

function getResponseData(response) {
  return response?.data?.data ?? response?.data ?? response ?? {}
}

function getTotalPages(response) {
  const meta = response?.meta ?? response?.data?.meta ?? {}
  const totalPages = Number(meta.totalPages ?? meta.total_pages ?? meta.last_page)

  return Number.isFinite(totalPages) && totalPages > 0 ? totalPages : null
}

export function getTargetKey(departmentId, classDepartmentId) {
  if (!departmentId || !classDepartmentId) {
    return ''
  }

  return `${departmentId}:${classDepartmentId}`
}

export function getOwnTargetKey(requesterInfo = {}) {
  return getTargetKey(requesterInfo.department_id, requesterInfo.class_department_id)
}

export function getFormTargetKey(values = {}) {
  return getTargetKey(values.target_department_id, values.target_class_department_id)
}

export function getTargetFormValues(targetOption) {
  return {
    target_department_id: targetOption?.departmentId ?? '',
    target_class_department_id: targetOption?.classDepartmentId ?? '',
  }
}

function mapTargetDepartmentOptions(targets) {
  return targets
    .map((target) => {
      const departmentId = String(getFirstValue(target, ['department_id'], ''))
      const classDepartmentId = String(getFirstValue(target, ['class_department_id'], ''))
      const departmentName = getFirstValue(target, ['department_name_snapshot'], '')
      const departmentCode = getFirstValue(target, ['department_code_snapshot'], '')
      const departmentLabel =
        [departmentCode, departmentName]
          .filter(Boolean)
          .join(' - ') || `Divisi #${departmentId}`
      const className = getFirstValue(target, ['class_name_snapshot', 'class_code_snapshot'], '')
      const shouldShowClass =
        classDepartmentId !== departmentId && className && className !== departmentName

      return {
        value: getTargetKey(departmentId, classDepartmentId),
        label: shouldShowClass ? `${departmentLabel} (${className})` : departmentLabel,
        departmentId,
        classDepartmentId,
        departmentCode,
        departmentName,
      }
    })
    .filter((option) => option.value)
}

function createOwnTargetOption(requesterInfo = {}) {
  const value = getOwnTargetKey(requesterInfo)

  if (!value) {
    return null
  }

  return {
    value,
    label: requesterInfo.division || `Divisi #${requesterInfo.department_id}`,
    departmentId: String(requesterInfo.department_id),
    classDepartmentId: String(requesterInfo.class_department_id),
    departmentCode: requesterInfo.department_code ?? '',
    departmentName: requesterInfo.department_name ?? '',
  }
}

/**
 * GET /master/budgets/target-options untuk context auth saat ini.
 * Mengembalikan { canSwitchTarget, options, ownTarget }.
 * - can_switch_target=false: hanya department/class auth (dropdown dikunci).
 * - Department auth selalu tersedia walau belum punya budget aktif (targets kosong).
 */
export async function loadTargetDepartmentOptions(module, requesterInfo, signal) {
  const response = await api.budgets.targetOptions(
    {
      module,
      company_id: requesterInfo.company_id,
      department_id: requesterInfo.department_id,
      class_department_id: requesterInfo.class_department_id,
    },
    { signal },
  )
  const targetData = getResponseData(response)
  const canSwitchTarget = Boolean(targetData?.can_switch_target)
  const ownTargetKey = getOwnTargetKey(requesterInfo)
  const ownTargetOption = createOwnTargetOption(requesterInfo)
  let options = mapTargetDepartmentOptions(
    Array.isArray(targetData?.targets) ? targetData.targets : [],
  )

  if (ownTargetOption && !options.some((option) => option.value === ownTargetKey)) {
    options = [ownTargetOption, ...options]
  }

  if (!canSwitchTarget) {
    options = options.filter((option) => option.value === ownTargetKey)
  }

  return {
    canSwitchTarget,
    options,
    ownTarget: options.find((option) => option.value === ownTargetKey) ?? null,
  }
}

/**
 * Dipakai saat target-options gagal dimuat: target dikunci ke department auth, sehingga
 * budget eligible tetap bisa dimuat (tanpa target_*, backend memakai context auth).
 */
export function createFallbackTargetResult(requesterInfo) {
  const ownTarget = createOwnTargetOption(requesterInfo)

  return {
    canSwitchTarget: false,
    options: ownTarget ? [ownTarget] : [],
    ownTarget,
  }
}

/**
 * Target awal: target tersimpan (draf/duplikat) jika masih diizinkan, selain itu milik auth.
 */
export function resolveInitialTarget(targetResult, preferredTargetKey) {
  if (targetResult.canSwitchTarget && preferredTargetKey) {
    const preferredOption = targetResult.options.find(
      (option) => option.value === preferredTargetKey,
    )

    if (preferredOption) {
      return preferredOption
    }
  }

  return targetResult.ownTarget
}

export function getEligibleBudgetParams(module, requesterInfo, targetOption, canSwitchTarget) {
  const params = {
    module,
    company_id: requesterInfo.company_id,
    department_id: requesterInfo.department_id,
    class_department_id: requesterInfo.class_department_id,
  }

  // Tanpa CROSS_BUDGET, target_* dihilangkan; backend memakai department/class context auth.
  if (canSwitchTarget && targetOption?.departmentId && targetOption?.classDepartmentId) {
    params.target_department_id = targetOption.departmentId
    params.target_class_department_id = targetOption.classDepartmentId
  }

  return params
}

async function loadAllBudgetPages(fetchPage, params, signal) {
  const rows = []

  for (let page = 1; page <= MAX_ELIGIBLE_BUDGET_PAGES; page += 1) {
    const response = await fetchPage(
      { ...params, page, limit: ELIGIBLE_BUDGET_PAGE_LIMIT },
      { signal },
    )
    const pageRows = getRowsFromResponse(response)
    const totalPages = getTotalPages(response)

    rows.push(...pageRows)

    if (pageRows.length < ELIGIBLE_BUDGET_PAGE_LIMIT || (totalPages !== null && page >= totalPages)) {
      break
    }
  }

  return rows
}

/**
 * GET /master/budgets/eligible (semua halaman). Mengembalikan baris budget mentah.
 */
export function loadEligibleBudgetRows(params, signal) {
  return loadAllBudgetPages(api.budgets.eligible, params, signal)
}

/**
 * GET /master/budgets (semua halaman). Mengembalikan baris budget mentah.
 */
export function loadBudgetRows(params, signal) {
  return loadAllBudgetPages(api.budgets.list, params, signal)
}

/**
 * "Untuk Divisi" (target budget) yang tersimpan di header RP/FRP, untuk form edit.
 * Saat edit target tidak bisa diganti (backend menolak perubahan divisi anggaran), jadi
 * field hanya ditampilkan terkunci. Dokumen lama tanpa target_* memakai divisi pembuat.
 * Mengembalikan option { value, label, departmentId, classDepartmentId, departmentCode,
 * departmentName } atau null.
 */
export function createSavedTargetOption(header = {}) {
  const hasSavedTarget = Boolean(header?.target_department_id && header?.target_class_department_id)
  const pick = (targetKeys, ownKeys) =>
    getFirstValue(header, hasSavedTarget ? targetKeys : ownKeys, '')
  const departmentId = String(pick(['target_department_id'], ['department_id']))
  const classDepartmentId = String(
    pick(['target_class_department_id'], ['class_department_id']) || departmentId,
  )
  const value = getTargetKey(departmentId, classDepartmentId)

  if (!value) {
    return null
  }

  const departmentCode = pick(['target_department_code_snapshot'], ['department_code_snapshot'])
  const departmentName = pick(['target_department_name_snapshot'], ['department_name_snapshot'])
  const className = pick(['target_class_name_snapshot'], ['class_name_snapshot'])
  const departmentLabel =
    [departmentCode, departmentName].filter(Boolean).join(' - ') || `Divisi #${departmentId}`
  const shouldShowClass =
    classDepartmentId !== departmentId && className && className !== departmentName

  return {
    value,
    label: shouldShowClass ? `${departmentLabel} (${className})` : departmentLabel,
    departmentId,
    classDepartmentId,
    departmentCode,
    departmentName,
  }
}
