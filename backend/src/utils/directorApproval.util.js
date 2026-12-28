// Director dapat menjadi alternatif approver pada tahap manager (bukan tahap tambahan).
// Pemetaan menggunakan department yang sedang diminta approval, bukan department Director.
const FINANCE_DIRECTOR_DEPARTMENTS = [1, 7, 8]; // HCGA, Finance, IT

function directorRole(user = {}) {
  const position = String(user.job_position || '').trim().replace(/\s+/g, ' ').toUpperCase();
  if (position === 'FINANCE DIRECTOR') return 'FINANCE_DIRECTOR';
  if (position === 'PRESIDENT DIRECTOR') return 'PRESIDENT_DIRECTOR';
  return null;
}

function canDirectorApproveDepartment(user = {}, departmentId) {
  const role = directorRole(user);
  const id = Number(departmentId);
  if (!role || !Number.isInteger(id) || id <= 0) return false;
  const financeScope = FINANCE_DIRECTOR_DEPARTMENTS.includes(id);
  return role === 'FINANCE_DIRECTOR' ? financeScope : !financeScope;
}

module.exports = {
  FINANCE_DIRECTOR_DEPARTMENTS,
  directorRole,
  canDirectorApproveDepartment,
};
