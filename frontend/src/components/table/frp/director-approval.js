// Harus sama dengan backend/src/utils/directorApproval.util.js.
// Director adalah alternatif approver pada tahap manager (bukan tahap tambahan). Pemetaannya
// memakai department yang sedang diminta approval, bukan department Director.
const FINANCE_DIRECTOR_DEPARTMENTS = [1, 7, 8] // HCGA, Finance, IT

export const DIRECTOR_ROLE = {
  FINANCE: 'FINANCE_DIRECTOR',
  PRESIDENT: 'PRESIDENT_DIRECTOR',
}

export function getDirectorRole(user) {
  const position = String(user?.job_position ?? user?.jobPosition ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase()

  if (position === 'FINANCE DIRECTOR') return DIRECTOR_ROLE.FINANCE
  if (position === 'PRESIDENT DIRECTOR') return DIRECTOR_ROLE.PRESIDENT

  return null
}

export function canDirectorApproveDepartment(user, departmentId) {
  const role = getDirectorRole(user)
  const id = Number(departmentId)

  if (!role || !Number.isInteger(id) || id <= 0) return false

  const isFinanceScope = FINANCE_DIRECTOR_DEPARTMENTS.includes(id)

  return role === DIRECTOR_ROLE.FINANCE ? isFinanceScope : !isFinanceScope
}
