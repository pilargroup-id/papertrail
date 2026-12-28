import { canDirectorApproveDepartment, DIRECTOR_ROLE, getDirectorRole } from './director-approval.js'

const IT_DEPARTMENT_ID = 8

function getFirstValue(source, keys, fallback = '') {
  const matchedKey = keys.find((key) => source?.[key] !== undefined && source?.[key] !== null)

  if (!matchedKey) {
    return fallback
  }

  return source[matchedKey]
}

function normalizeText(value) {
  return String(value ?? '').trim().toLowerCase()
}

function normalizeAction(action) {
  const normalizedAction = normalizeText(action)

  if (normalizedAction === 'approval') {
    return 'approve'
  }

  if (normalizedAction === 'detail') {
    return 'details'
  }

  return normalizedAction
}

function isTruthyFlag(value) {
  return ['1', 'true', 'yes'].includes(normalizeText(value))
}

function getCurrentUserId(user) {
  return getFirstValue(user, ['id', 'user_id', 'userId'], '')
}

function getFrpRequesterId(frp) {
  return getFirstValue(
    frp,
    ['requested_by_user_id', 'requested_by_id', 'created_by_user_id', 'created_by'],
    '',
  )
}

function getUserDepartmentIds(user) {
  const departments = Array.isArray(user?.departments) ? user.departments : []
  const departmentIds = departments
    .map((department) => getFirstValue(department, ['id', 'department_id', 'departmentId'], ''))
    .filter((departmentId) => departmentId !== '')

  const primaryDepartmentId = getFirstValue(user, ['department_id', 'departmentId'], '')

  return primaryDepartmentId === '' ? departmentIds : [primaryDepartmentId, ...departmentIds]
}

function getUserCompanyIds(user) {
  const companies = Array.isArray(user?.companies) ? user.companies : []
  const companyIds = companies
    .map((company) => getFirstValue(company, ['id', 'company_id', 'companyId'], ''))
    .filter((companyId) => companyId !== '')

  const primaryCompanyId = getFirstValue(user, ['company_id', 'companyId'], '')

  return primaryCompanyId === '' ? companyIds : [primaryCompanyId, ...companyIds]
}

function hasScopedValue(scopeValues, value) {
  if (value === '' || scopeValues.length === 0) {
    return true
  }

  return scopeValues.some((scopeValue) => String(scopeValue) === String(value))
}

function getUserDepartmentContexts(user) {
  const contexts = []
  const primaryDepartmentId = getFirstValue(user, ['context_department_id', 'department_id', 'departmentId'], '')
  const primaryClassDepartmentId = getFirstValue(user, ['class_department_id', 'classDepartmentId'], primaryDepartmentId)

  if (primaryDepartmentId !== '') {
    contexts.push({
      departmentId: primaryDepartmentId,
      classDepartmentId: primaryClassDepartmentId,
    })
  }

  const departments = Array.isArray(user?.departments) ? user.departments : []

  departments.forEach((department) => {
    const departmentId = getFirstValue(department, ['department_id', 'departmentId', 'id'], '')
    const classDepartmentId = getFirstValue(
      department,
      ['class_department_id', 'classDepartmentId', 'id'],
      departmentId,
    )

    if (departmentId !== '') {
      contexts.push({ departmentId, classDepartmentId })
    }
  })

  return contexts
}

export function hasDepartmentClassScope(user, departmentId, classDepartmentId = '') {
  if (departmentId === '') {
    return true
  }

  const contexts = getUserDepartmentContexts(user)

  if (!contexts.length) {
    return true
  }

  return contexts.some((context) => {
    if (String(context.departmentId) !== String(departmentId)) {
      return false
    }

    return classDepartmentId === '' || String(context.classDepartmentId) === String(classDepartmentId)
  })
}

// Dipakai approval RP. Approval FRP tidak bergantung pada department budget.
export function isCrossDepartmentDocument(document) {
  const budgetDepartmentId = getFirstValue(
    document,
    ['approval_budget_department_id', 'approvalBudgetDepartmentId'],
    '',
  )
  const departmentId = getFirstValue(document, ['department_id', 'departmentId'], '')

  return budgetDepartmentId !== '' && String(budgetDepartmentId) !== String(departmentId)
}

function getFrpStatusValue(frp) {
  return String(frp?.status ?? '').trim().toUpperCase()
}

function isFrpPendingStatus(frp) {
  return getFrpStatusValue(frp).startsWith('PENDING')
}

const PRODUCT_DEPARTMENT_ID = 13

// Sama dengan isRpDirectToFrpDestination di backend/src/utils/productApprover.util.js:
// RP dengan divisi pemroses Product langsung APPROVED setelah manager divisi pemohon approve.
export function isRpDirectToFrpDestination(rp) {
  return Number(rp?.destination_department_id ?? rp?.destinationDepartmentId) === PRODUCT_DEPARTMENT_ID
}

// FRP hasil konversi RP oleh General Procurement.
export function isRpSourcedFrp(frp) {
  return String(getFirstValue(frp, ['source_module', 'sourceModule'], '')).trim().toUpperCase() === 'RP'
}

// Cocok untuk "Ass. Manager", "Assistant Manager", dan "Manager" (bukan "General Manager").
const PRODUCT_APPROVER_LEVEL_PATTERN = /^((ASSISTANT|ASST|ASS)\.?\s*)?MANAGER\b/

// Harus sama dengan backend/src/utils/productApprover.util.js.
// Approver: job_level "Ass. Manager" (3) atau "Manager" (4) di departemen Product.
export function isProductAssistantManagerUser(user) {
  if (!user) {
    return false
  }

  const isApproverLevel = [
    getFirstValue(user, ['job_level', 'jobLevel'], ''),
    getFirstValue(user, ['job_position', 'jobPosition'], ''),
  ].some((value) => PRODUCT_APPROVER_LEVEL_PATTERN.test(String(value).trim().toUpperCase()))

  if (!isApproverLevel) {
    return false
  }

  const departments = Array.isArray(user.departments) ? user.departments : []
  const departmentIds = [
    user.department_id,
    user.context_department_id,
    ...departments.flatMap((department) => [department?.id, department?.department_id]),
  ]
  const departmentNames = [
    user.department,
    user.context_department_name,
    ...departments.flatMap((department) => [
      department?.name,
      department?.department_name,
      department?.class_name,
    ]),
  ]

  return (
    departmentIds.some((id) => Number(id) === PRODUCT_DEPARTMENT_ID) ||
    departmentNames.some((name) => String(name ?? '').trim().toUpperCase() === 'PRODUCT')
  )
}

export function isManagerUser(user) {
  const explicitManagerFlag = getFirstValue(user, ['is_manager', 'isManager'], null)

  if (explicitManagerFlag !== null) {
    return isTruthyFlag(explicitManagerFlag)
  }

  const jobLevelValue = Number(getFirstValue(user, ['job_level_value', 'jobLevelValue'], 0))

  if (Number.isFinite(jobLevelValue) && jobLevelValue >= 4) {
    return true
  }

  const roleText = [
    user?.job_position,
    user?.jobPosition,
    user?.job_level,
    user?.jobLevel,
    user?.role,
    user?.userRole,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  return roleText.includes('manager')
}

export function isItStaffUser(user) {
  const primaryDepartmentId = getFirstValue(user, ['department_id', 'departmentId'], '')

  if (String(primaryDepartmentId) === String(IT_DEPARTMENT_ID)) {
    return true
  }

  const directDepartmentTexts = [
    user?.department,
    user?.department_name,
    user?.departmentName,
    user?.department_class,
    user?.departmentClass,
    user?.department_code,
    user?.departmentCode,
  ].map(normalizeText)

  if (directDepartmentTexts.some((value) => value === 'it' || value === 'sit')) {
    return true
  }

  const departments = Array.isArray(user?.departments) ? user.departments : []

  return departments.some((department) => {
    const departmentId = getFirstValue(department, ['id', 'department_id', 'departmentId'], '')
    const departmentTexts = [
      department?.name,
      department?.department,
      department?.department_name,
      department?.class,
      department?.department_class,
      department?.code,
      department?.department_code,
    ].map(normalizeText)

    return (
      String(departmentId) === String(IT_DEPARTMENT_ID) ||
      departmentTexts.some((value) => value === 'it' || value === 'sit')
    )
  })
}

export function getFrpButtonAccessRole(user) {
  if (!user) {
    return null
  }

  if (isManagerUser(user)) {
    return 'manager'
  }

  if (isItStaffUser(user)) {
    return 'staff_it'
  }

  return 'staff'
}

export function canAccessFrpButton(user, action) {
  const accessRole = getFrpButtonAccessRole(user)
  const normalizedAction = normalizeAction(action)

  if (accessRole === 'manager') {
    return ['approve', 'reject', 'revert', 'details'].includes(normalizedAction)
  }

  if (accessRole === 'staff_it') {
    return ['revert', 'edit', 'details'].includes(normalizedAction)
  }

  if (accessRole === 'staff') {
    return ['edit', 'details'].includes(normalizedAction)
  }

  return false
}

function isFrpCreatedByCurrentUser(frp, currentUser) {
  const currentUserId = getCurrentUserId(currentUser)
  const requesterId = getFrpRequesterId(frp)

  return currentUserId !== '' && requesterId !== '' && String(currentUserId) === String(requesterId)
}

// Harus sama dengan isFrpRequestedByManager di backend/src/services/frp/frp.service.js.
// Berdasarkan snapshot jabatan pembuat saat FRP dibuat.
export function isFrpRequestedByManager(frp) {
  const jobLevelValue = Number(getFirstValue(frp, ['requested_by_job_level_value'], 0))

  if (Number.isFinite(jobLevelValue) && jobLevelValue >= 4) {
    return true
  }

  return [frp?.requested_by_job_position, frp?.requested_by_job_level_name]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .includes('manager')
}

// FRP buatan manager tidak perlu di-approve orang lain: manager pembuat meng-approve sendiri.
export function isManagerSelfApprovalFrp(frp, currentUser) {
  return (
    Boolean(currentUser) &&
    !isRpSourcedFrp(frp) &&
    isFrpCreatedByCurrentUser(frp, currentUser) &&
    (isManagerUser(currentUser) || isFrpRequestedByManager(frp))
  )
}

export function canCurrentUserApproveFrp(frp, currentUser) {
  if (!currentUser || !isFrpPendingStatus(frp)) {
    return false
  }

  if (isFrpCreatedByCurrentUser(frp, currentUser)) {
    return isManagerSelfApprovalFrp(frp, currentUser)
  }

  // FRP dari konversi RP (General Procurement) di-approve oleh Ass. Manager / Manager Product,
  // atau President Director sebagai alternatif.
  if (isRpSourcedFrp(frp)) {
    return (
      isProductAssistantManagerUser(currentUser) ||
      getDirectorRole(currentUser) === DIRECTOR_ROLE.PRESIDENT
    )
  }

  // FRP buatan manager hanya di-approve oleh manager pembuatnya sendiri.
  if (isFrpRequestedByManager(frp)) {
    return false
  }

  // Director tidak wajib terdaftar di department/company pembuat FRP.
  if (canDirectorApproveDepartment(currentUser, getFirstValue(frp, ['department_id', 'departmentId'], ''))) {
    return true
  }

  if (!canAccessFrpButton(currentUser, 'approve')) {
    return false
  }

  const frpCompanyId = getFirstValue(frp, ['company_id', 'companyId'], '')

  // Approver selalu manager divisi pembuat, walaupun budget dan nomor FRP milik divisi lain.
  return (
    hasScopedValue(getUserCompanyIds(currentUser), frpCompanyId) &&
    hasDepartmentClassScope(
      currentUser,
      getFirstValue(frp, ['department_id', 'departmentId'], ''),
      getFirstValue(frp, ['class_department_id', 'classDepartmentId'], ''),
    )
  )
}

export function canCurrentUserRejectFrp(frp, currentUser) {
  // Pembuat tidak menolak FRP miliknya sendiri (cukup edit / approve sendiri).
  if (isFrpCreatedByCurrentUser(frp, currentUser)) {
    return false
  }

  return canCurrentUserApproveFrp(frp, currentUser)
}

// FRP PENDING yang menunggu approval user, atau FRP milik user sendiri yang masih dalam proses.
// Baris ini tampil di halaman FRP; sisanya (menunggu orang lain, approved, rejected) di History FRP.
export function isFrpAwaitingCurrentUser(frp, currentUser) {
  if (!currentUser || !isFrpPendingStatus(frp)) {
    return false
  }

  return canCurrentUserApproveFrp(frp, currentUser) || isFrpCreatedByCurrentUser(frp, currentUser)
}

export function canCurrentUserEditFrp(frp, currentUser) {
  // FRP dari RP hanya ditinjau lewat approve/reject, tidak bisa diedit langsung.
  if (isRpSourcedFrp(frp)) {
    return false
  }

  // Manager dan Director boleh mengedit FRP buatannya sendiri selama masih PENDING.
  if (getFrpButtonAccessRole(currentUser) === 'manager' || getDirectorRole(currentUser)) {
    return isFrpPendingStatus(frp) && isFrpCreatedByCurrentUser(frp, currentUser)
  }

  if (!canAccessFrpButton(currentUser, 'edit')) {
    return false
  }

  if (isItStaffUser(currentUser) && getFrpStatusValue(frp) === 'APPROVED') {
    return false
  }

  return true
}

export function canCurrentUserRevertFrp(frp, currentUser) {
  // Backend selalu menolak revert FRP dari RP (perlu alur pemulihan anggaran RP tersendiri).
  if (isRpSourcedFrp(frp) || getFrpStatusValue(frp) !== 'APPROVED') {
    return false
  }

  if (canDirectorApproveDepartment(currentUser, getFirstValue(frp, ['department_id', 'departmentId'], ''))) {
    return true
  }

  if (!canAccessFrpButton(currentUser, 'revert')) {
    return false
  }

  if (isItStaffUser(currentUser)) {
    return true
  }

  const frpCompanyId = getFirstValue(frp, ['company_id', 'companyId'], '')
  const frpDepartmentId = getFirstValue(frp, ['department_id', 'departmentId'], '')

  return (
    hasScopedValue(getUserCompanyIds(currentUser), frpCompanyId) &&
    hasScopedValue(getUserDepartmentIds(currentUser), frpDepartmentId)
  )
}
