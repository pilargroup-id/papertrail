const { db } = require('../../config/database.config');

function positiveId(value, name) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n <= 0) throw new Error(`${name} harus ID positif.`);
  return n;
}

async function hasCrossBudgetAccess(conn, module, departmentId) {
  const [rows] = await conn.query(
    `SELECT id FROM master_budget_access_rules
     WHERE module = ? AND access_type = 'CROSS_BUDGET'
       AND department_id = ? AND is_active = 1 LIMIT 1`,
    [module, departmentId]
  );
  return rows.length > 0;
}

function targetFields(data) {
  return {
    target_department_id: data.department_id,
    target_department_name_snapshot: data.department_name_snapshot,
    target_department_class_snapshot: data.department_class_snapshot,
    target_department_code_snapshot: data.department_code_snapshot,
    target_class_department_id: data.class_department_id,
    target_class_name_snapshot: data.class_name_snapshot,
    target_class_class_snapshot: data.class_class_snapshot,
    target_class_code_snapshot: data.class_code_snapshot,
  };
}

function savedTarget(header = {}) {
  if (!header.target_department_id || !header.target_class_department_id) return null;
  return {
    department_id: Number(header.target_department_id),
    class_department_id: Number(header.target_class_department_id),
    department_name_snapshot: header.target_department_name_snapshot,
    department_class_snapshot: header.target_department_class_snapshot,
    department_code_snapshot: header.target_department_code_snapshot,
    class_name_snapshot: header.target_class_name_snapshot,
    class_class_snapshot: header.target_class_class_snapshot,
    class_code_snapshot: header.target_class_code_snapshot,
  };
}

function ownTarget(header = {}) {
  return {
    department_id: Number(header.department_id),
    class_department_id: Number(header.class_department_id),
    department_name_snapshot: header.department_name_snapshot || null,
    department_class_snapshot: header.department_class_snapshot || null,
    department_code_snapshot: header.department_code_snapshot || null,
    class_name_snapshot: header.class_name_snapshot || null,
    class_class_snapshot: header.class_class_snapshot || null,
    class_code_snapshot: header.class_code_snapshot || null,
  };
}

// The selected requester department controls CROSS_BUDGET entitlement.
// The target controls which budget department/class may be chosen.  These are separate.
async function resolveTarget(conn, module, header, body = {}, existing = null) {
  if (!['FRP','RP'].includes(module)) throw new Error('Modul tidak valid.');
  const provided = body.target_department_id !== undefined || body.target_class_department_id !== undefined;
  const previous = savedTarget(existing || {});
  const chosen = provided ? {
    department_id: positiveId(body.target_department_id, 'target_department_id'),
    class_department_id: positiveId(body.target_class_department_id, 'target_class_department_id'),
  } : (previous || ownTarget(header));
  const own = Number(chosen.department_id) === Number(header.department_id) &&
    Number(chosen.class_department_id) === Number(header.class_department_id);
  if (!own && !(await hasCrossBudgetAccess(conn, module, header.department_id))) {
    throw new Error('Departemen aktif tidak mempunyai akses CROSS_BUDGET untuk modul ini.');
  }
  if (own) return ownTarget(header);

  const [rows] = await conn.query(
    `SELECT company_id, department_id, department_name_snapshot, department_class_snapshot,
            department_code_snapshot, class_department_id, class_name_snapshot,
            class_class_snapshot, class_code_snapshot
     FROM master_budgets
     WHERE company_id = ? AND department_id = ? AND class_department_id = ? AND is_active = 1
     ORDER BY id ASC LIMIT 1`,
    [header.company_id, chosen.department_id, chosen.class_department_id]
  );
  if (!rows.length) throw new Error('Target department/class tidak memiliki budget aktif di company terpilih.');
  return rows[0];
}

function assertBudgetMatchesTarget(budget, target) {
  if (String(budget.company_id) !== String(target.company_id)) {
    throw new Error('Perusahaan budget tidak sesuai company aktif.');
  }
  if (Number(budget.department_id) !== Number(target.department_id) ||
      Number(budget.class_department_id) !== Number(target.class_department_id)) {
    throw new Error('Budget harus sesuai Target Department dan class yang dipilih.');
  }
}

function userHasCompany(user, companyId) {
  return String(user.company_id || '') === String(companyId) ||
    (Array.isArray(user.companies) && user.companies.some(c => String(c.id) === String(companyId)));
}
function userHasContext(user, departmentId, classId) {
  const contexts = [];
  if (user.context_department_id || user.department_id) contexts.push({
    department_id: user.context_department_id || user.department_id,
    class_department_id: user.class_department_id || user.context_department_id || user.department_id,
  });
  if (Array.isArray(user.departments)) for (const d of user.departments) contexts.push({
    department_id: d.department_id || d.id,
    class_department_id: d.class_department_id || d.id || d.department_id,
  });
  return contexts.some(c => Number(c.department_id) === Number(departmentId) &&
    Number(c.class_department_id) === Number(classId));
}

function validateSelection(user, query) {
  const module = String(query.module || '').trim().toUpperCase();
  if (!['FRP','RP'].includes(module)) throw new Error('module wajib FRP atau RP.');
  const companyId = String(query.company_id || '');
  const departmentId = positiveId(query.department_id, 'department_id');
  const classId = positiveId(query.class_department_id, 'class_department_id');
  if (!userHasCompany(user, companyId)) throw new Error('Company tidak ada pada auth user.');
  if (!userHasContext(user, departmentId, classId)) throw new Error('Department/class tidak ada pada auth user.');
  return {module, companyId, departmentId, classId};
}

async function getTargetOptions(query, user) {
  const {module, companyId, departmentId, classId} = validateSelection(user, query);
  const conn = await db.getConnection();
  try {
    const canSwitch = await hasCrossBudgetAccess(conn, module, departmentId);
    const params = [companyId];
    let extra = '';
    if (!canSwitch) {
      extra = 'AND department_id = ? AND class_department_id = ?';
      params.push(departmentId, classId);
    }
    const [rows] = await conn.query(
      `SELECT department_id, department_name_snapshot, department_class_snapshot,
              department_code_snapshot, class_department_id, class_name_snapshot,
              class_class_snapshot, class_code_snapshot, COUNT(*) AS total_budgets
       FROM master_budgets WHERE company_id = ? AND is_active = 1 ${extra}
       GROUP BY department_id, department_name_snapshot, department_class_snapshot,
                department_code_snapshot, class_department_id, class_name_snapshot,
                class_class_snapshot, class_code_snapshot
       ORDER BY department_name_snapshot, class_name_snapshot`, params
    );
    return {
      module, company_id: companyId, department_id: departmentId,
      class_department_id: classId, can_switch_target: canSwitch,
      selected_target: { department_id: departmentId, class_department_id: classId },
      targets: rows,
    };
  } finally { conn.release(); }
}

async function getEligibleBudgets(query, user) {
  const {module, companyId, departmentId, classId} = validateSelection(user, query);
  const conn = await db.getConnection();
  try {
    const target = await resolveTarget(conn, module,
      {company_id: companyId, department_id: departmentId, class_department_id: classId}, query);
    const {rows,meta} = await require('../../models/master/budget.model').findAll({
      ...query, company_id: companyId, department_id: target.department_id,
      class_department_id: target.class_department_id, is_active: 1,
    });
    return {rows,meta};
  } finally {conn.release();}
}

module.exports = {resolveTarget, targetFields, savedTarget, assertBudgetMatchesTarget,
  getTargetOptions, getEligibleBudgets};
