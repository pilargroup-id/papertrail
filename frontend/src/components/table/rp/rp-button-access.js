import {
  canAccessFrpButton,
  getFrpButtonAccessRole,
  isCrossDepartmentDocument,
  isItStaffUser,
  isManagerUser,
} from '../frp/frp-button-access.js'

function getFirstValue(source, keys, fallback = '') {
  const matchedKey = keys.find((key) => source?.[key] !== undefined && source?.[key] !== null)

  if (!matchedKey) {
    return fallback
  }

  return source[matchedKey]
}

function getRpStatusValue(rp) {
  return String(rp?.status ?? '')
    .trim()
    .replace(/[\s-]+/g, '_')
    .replace(/_+/g, '_')
    .toUpperCase()
}

function getCurrentUserId(user) {
  return getFirstValue(user, ['id', 'user_id', 'userId'], '')
}

function getRpRequesterId(rp) {
  return getFirstValue(
    rp,
    ['requested_by_user_id', 'requested_by_id', 'created_by_user_id', 'created_by'],
    '',
  )
}

function getUserCompanyIds(user) {
  const companies = Array.isArray(user?.companies) ? user.companies : []
  const companyIds = companies
    .map((company) => getFirstValue(company, ['id', 'company_id', 'companyId'], ''))
    .filter((companyId) => companyId !== '')

  const primaryCompanyId = getFirstValue(user, ['company_id', 'companyId'], '')

  return primaryCompanyId === '' ? companyIds : [primaryCompanyId, ...companyIds]
}

function getUserDepartmentIds(user) {
  const departments = Array.isArray(user?.departments) ? user.departments : []
  const departmentIds = departments
    .flatMap((department) => [
      getFirstValue(department, ['id'], ''),
      getFirstValue(department, ['department_id', 'departmentId'], ''),
      getFirstValue(department, ['class_department_id', 'classDepartmentId'], ''),
    ])
    .filter((departmentId) => departmentId !== '')

  return [
    getFirstValue(user, ['context_department_id'], ''),
    getFirstValue(user, ['department_id', 'departmentId'], ''),
    getFirstValue(user, ['class_department_id', 'classDepartmentId'], ''),
    ...departmentIds,
  ].filter((departmentId) => departmentId !== '')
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

function hasScopedValue(scopeValues, value) {
  if (value === '' || scopeValues.length === 0) {
    return true
  }

  return scopeValues.some((scopeValue) => String(scopeValue) === String(value))
}

function hasDepartmentClassScope(user, departmentId, classDepartmentId = '') {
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

function isRpCreator(user, rp) {
  const currentUserId = getCurrentUserId(user)
  const requesterId = getRpRequesterId(rp)

  return currentUserId !== '' && requesterId !== '' && String(currentUserId) === String(requesterId)
}

function userHasCompanyScope(user, rp) {
  return hasScopedValue(getUserCompanyIds(user), getFirstValue(rp, ['company_id', 'companyId'], ''))
}

function canRequesterManagerApprove(rp, currentUser) {
  // RP dengan "Untuk Divisi": approval tahap pertama oleh manager divisi yang dipilih.
  const forDepartmentId = getFirstValue(rp, ['for_department_id', 'forDepartmentId'], '')

  if (forDepartmentId !== '') {
    return (
      userHasCompanyScope(currentUser, rp) &&
      getUserDepartmentIds(currentUser).some((id) => String(id) === String(forDepartmentId))
    )
  }

  if (isCrossDepartmentDocument(rp)) {
    return (
      userHasCompanyScope(currentUser, rp) &&
      hasScopedValue(
        getUserDepartmentIds(currentUser),
        getFirstValue(rp, ['approval_budget_department_id', 'approvalBudgetDepartmentId'], ''),
      )
    )
  }

  return (
    userHasCompanyScope(currentUser, rp) &&
    hasDepartmentClassScope(
      currentUser,
      getFirstValue(rp, ['department_id', 'departmentId'], ''),
      getFirstValue(rp, ['class_department_id', 'classDepartmentId'], ''),
    )
  )
}

export function isGeneralProcurementUser(user) {
  const jobPosition = String(getFirstValue(user, ['job_position', 'jobPosition'], ''))
    .trim()
    .toUpperCase()
  const jobLevelValue = Number(getFirstValue(user, ['job_level_value', 'jobLevelValue'], 0))

  return jobPosition === 'GENERAL PROCUREMENT' && jobLevelValue < 4
}

export function getRpFrpConversionStatus(rp) {
  return String(getFirstValue(rp, ['frp_conversion_status', 'frpConversionStatus'], 'NOT_CREATED'))
    .trim()
    .toUpperCase()
}

function canDestinationManagerApprove(rp, currentUser) {
  const companyId = getFirstValue(rp, ['company_id', 'companyId'], '')
  const destinationDepartmentId = getFirstValue(rp, ['destination_department_id', 'destinationDepartmentId'], '')

  return (
    companyId !== '' &&
    getUserCompanyIds(currentUser).some((id) => String(id) === String(companyId)) &&
    destinationDepartmentId !== '' &&
    getUserDepartmentIds(currentUser).some(
      (id) => String(id) === String(destinationDepartmentId),
    )
  )
}

export { canAccessFrpButton, getFrpButtonAccessRole, isItStaffUser, isManagerUser }

// Harus sama dengan canEditRp di backend/src/services/rp/rp.service.js: pembuat RP (termasuk
// manager) atau user IT, selama RP belum disetujui manager pemohon.
export function canCurrentUserEditRp(rp, currentUser) {
  if (getRpStatusValue(rp) !== 'PENDING_REQUESTER_MANAGER') {
    return false
  }

  return isRpCreator(currentUser, rp) || isItStaffUser(currentUser)
}

export function canCurrentUserApproveRp(rp, currentUser) {
  if (!canAccessFrpButton(currentUser, 'approve') || isRpCreator(currentUser, rp)) {
    return false
  }

  const status = getRpStatusValue(rp)

  if (status === 'PENDING_REQUESTER_MANAGER') {
    return canRequesterManagerApprove(rp, currentUser)
  }

  if (status === 'PENDING_DESTINATION_CHECKER' || status === 'PENDING_DESTINATION_MANAGER') {
    return canDestinationManagerApprove(rp, currentUser)
  }

  return false
}

function isTruthyFlag(value) {
  return ['1', 'true', 'yes'].includes(String(value).trim().toLowerCase())
}

// Destination checker: staff (non-manager) di destination department yang job position-nya
// terdaftar di master RP checker rules. Backend mengirim flag `can_destination_check`
// per baris; fallback ke cek department bila flag tidak tersedia.
export function canCurrentUserDestinationCheckRp(rp, currentUser) {
  if (!currentUser || getRpStatusValue(rp) !== 'PENDING_DESTINATION_CHECKER') {
    return false
  }

  const serverFlag = getFirstValue(rp, ['can_destination_check', 'canDestinationCheck'], null)

  if (serverFlag !== null) {
    return serverFlag === true || isTruthyFlag(serverFlag)
  }

  if (isManagerUser(currentUser) || isRpCreator(currentUser, rp)) {
    return false
  }

  const destinationDepartmentId = getFirstValue(
    rp,
    ['destination_department_id', 'destinationDepartmentId'],
    '',
  )

  return (
    destinationDepartmentId !== '' &&
    getUserDepartmentIds(currentUser).some(
      (departmentId) => String(departmentId) === String(destinationDepartmentId),
    )
  )
}

export function canCurrentUserRejectRp(rp, currentUser) {
  if (getRpStatusValue(rp) === 'PENDING_DESTINATION_CHECKER') {
    return canCurrentUserDestinationCheckRp(rp, currentUser)
  }

  return canCurrentUserApproveRp(rp, currentUser)
}

// RP yang sudah dibuat menjadi FRP (atau sudah punya nomor FRP) tidak bisa di-revert; sama dengan
// validasi revertRp di backend/src/services/rp/rp.service.js.
export function canCurrentUserRevertRp(rp, currentUser) {
  if (
    getRpFrpConversionStatus(rp) !== 'NOT_CREATED' ||
    getFirstValue(rp, ['converted_frp_number', 'convertedFrpNumber'], '') !== ''
  ) {
    return false
  }

  if (!canAccessFrpButton(currentUser, 'revert') || isRpCreator(currentUser, rp)) {
    return false
  }

  const status = getRpStatusValue(rp)

  if (status === 'PENDING_DESTINATION_CHECKER') {
    return canRequesterManagerApprove(rp, currentUser)
  }

  if (status === 'PENDING_DESTINATION_MANAGER' || status === 'APPROVED') {
    return canDestinationManagerApprove(rp, currentUser)
  }

  return false
}

export const canCurrentUserApproveFrp = canCurrentUserApproveRp
export const canCurrentUserRejectFrp = canCurrentUserRejectRp
export const canCurrentUserRevertFrp = canCurrentUserRevertRp

export function canCurrentUserCreateFrpFromRp(rp, currentUser) {
  return (
    getRpStatusValue(rp) === 'APPROVED' &&
    getRpFrpConversionStatus(rp) === 'NOT_CREATED' &&
    isGeneralProcurementUser(currentUser)
  )
}

export function canCurrentUserVoidRpFromRp(rp, currentUser) {
  return (
    getRpStatusValue(rp) === 'APPROVED' &&
    getRpFrpConversionStatus(rp) === 'NOT_CREATED' &&
    isGeneralProcurementUser(currentUser)
  )
}
