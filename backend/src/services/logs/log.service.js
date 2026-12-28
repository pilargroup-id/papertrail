const logModel = require('../../models/logs/log.model');
const { isItDepartmentUser } = require('../../utils/itUser.util');

function isUserInItDepartment(user = {}) {
  const directClass = String(user.department_class || user.context_department_class || '').toUpperCase();
  const directName = String(user.department || user.context_department_name || '').toUpperCase();
  const directCode = String(user.department_code || user.context_department_code || '').toUpperCase();

  if (directClass === 'IT' || directName === 'IT' || directCode === 'SIT') {
    return true;
  }

  const departments = Array.isArray(user.departments) ? user.departments : [];

  return departments.some((department) => {
    const departmentClass = String(department.class || department.department_class || department.class_class || '').toUpperCase();
    const departmentName = String(department.name || department.department_name || department.class_name || '').toUpperCase();
    const departmentCode = String(department.code || department.department_code || department.class_code || '').toUpperCase();

    return departmentClass === 'IT' || departmentName === 'IT' || departmentCode === 'SIT';
  });
}

function assertCanViewLogs(user = {}) {
  if (!isUserInItDepartment(user)) {
    throw new Error('Hanya pengguna IT yang dapat melihat log.');
  }
}

// Scope is derived exclusively from authenticated /auth/me, never from query params.
// Multiple assigned contexts are supported; no context -> no access.
function getBudgetLogScope(user = {}) {
  if (isItDepartmentUser(user)) return { all: true };

  const companies = new Set();
  if (user.company_id) companies.add(String(user.company_id));
  for (const company of (Array.isArray(user.companies) ? user.companies : [])) {
    if (company.id) companies.add(String(company.id));
  }

  const contexts = new Map();
  function add(departmentId, classDepartmentId) {
    const department = Number(departmentId);
    const departmentClass = Number(classDepartmentId);
    if (!Number.isSafeInteger(department) || department <= 0 ||
        !Number.isSafeInteger(departmentClass) || departmentClass <= 0) return;
    contexts.set(`${department}:${departmentClass}`, {
      department_id: department,
      class_department_id: departmentClass,
    });
  }

  add(user.context_department_id || user.department_id,
      user.class_department_id || user.context_department_id || user.department_id);
  for (const department of (Array.isArray(user.departments) ? user.departments : [])) {
    add(department.department_id || department.id,
        department.class_department_id || department.id || department.department_id);
  }

  return {
    all: false,
    companyIds: [...companies],
    contexts: [...contexts.values()],
  };
}

async function listActivityLogs(query = {}, user = {}) {
  assertCanViewLogs(user);

  const conn = await logModel.db.getConnection();

  try {
    const result = await logModel.listActivityLogs(conn, query);

    return {
      data: result.rows,
      meta: result.meta,
    };
  } finally {
    conn.release();
  }
}

async function listBudgetUsageLogs(query = {}, user = {}) {
  const scope = getBudgetLogScope(user);
  const conn = await logModel.db.getConnection();

  try {
    const result = await logModel.listBudgetUsageLogs(conn, { ...query, __scope: scope });

    return {
      data: result.rows,
      meta: result.meta,
    };
  } finally {
    conn.release();
  }
}

async function getActivityLogFilterOptions(user = {}) {
  assertCanViewLogs(user);

  const conn = await logModel.db.getConnection();

  try {
    return await logModel.getActivityLogFilterOptions(conn);
  } finally {
    conn.release();
  }
}

async function getBudgetUsageLogFilterOptions(user = {}) {
  const scope = getBudgetLogScope(user);
  const conn = await logModel.db.getConnection();

  try {
    return await logModel.getBudgetUsageLogFilterOptions(conn, scope);
  } finally {
    conn.release();
  }
}

module.exports = {
  getActivityLogFilterOptions,
  getBudgetUsageLogFilterOptions,
  listActivityLogs,
  listBudgetUsageLogs,
};
