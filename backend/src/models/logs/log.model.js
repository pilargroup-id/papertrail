const { db } = require('../../config/database.config');

function buildLimitOffset(page = 1, limit = 10) {
  const safePage = Math.max(Number(page) || 1, 1);
  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 100);
  const offset = (safePage - 1) * safeLimit;

  return {
    page: safePage,
    limit: safeLimit,
    offset,
  };
}

function normalizeDateTimeEnd(value) {
  const text = String(value || '').trim();

  if (!text) {
    return null;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return `${text} 23:59:59`;
  }

  return text;
}

function normalizeDateTimeStart(value) {
  const text = String(value || '').trim();

  if (!text) {
    return null;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return `${text} 00:00:00`;
  }

  return text;
}

function buildActivityFilters(query = {}) {
  const where = [];
  const params = [];

  if (query.module) {
    where.push('module = ?');
    params.push(String(query.module).toUpperCase());
  }

  if (query.entity_type) {
    where.push('entity_type = ?');
    params.push(query.entity_type);
  }

  if (query.entity_id) {
    where.push('entity_id = ?');
    params.push(query.entity_id);
  }

  if (query.action) {
    where.push('action = ?');
    params.push(String(query.action).toUpperCase());
  }

  if (query.actor_user_id) {
    where.push('actor_user_id = ?');
    params.push(query.actor_user_id);
  }

  if (query.actor_department_id) {
    where.push('actor_department_id = ?');
    params.push(Number(query.actor_department_id));
  }

  const dateFrom = normalizeDateTimeStart(query.date_from);
  const dateTo = normalizeDateTimeEnd(query.date_to);

  if (dateFrom) {
    where.push('created_at >= ?');
    params.push(dateFrom);
  }

  if (dateTo) {
    where.push('created_at <= ?');
    params.push(dateTo);
  }

  if (query.search) {
    where.push(`
      (
        module LIKE ?
        OR entity_type LIKE ?
        OR entity_id LIKE ?
        OR action LIKE ?
        OR description LIKE ?
        OR actor_username LIKE ?
        OR actor_name LIKE ?
      )
    `);

    const keyword = `%${query.search}%`;
    params.push(keyword, keyword, keyword, keyword, keyword, keyword, keyword);
  }

  return { where, params };
}

// A mandatory SQL scope for budget logs. Never take __scope from the client:
// the service constructs it from authenticated user claims.
function buildBudgetOwnerScope(scope) {
  if (scope && scope.all === true) return { where: [], params: [] };
  const companyIds = Array.isArray(scope?.companyIds) ? scope.companyIds : [];
  const contexts = Array.isArray(scope?.contexts) ? scope.contexts : [];
  if (!companyIds.length || !contexts.length) return { where: ['1 = 0'], params: [] };

  const companyHolders = companyIds.map(() => '?').join(', ');
  const contextSql = contexts.map(() => '(mb.department_id = ? AND mb.class_department_id = ?)').join(' OR ');
  return {
    where: [`mb.company_id IN (${companyHolders}) AND (${contextSql})`],
    params: [...companyIds, ...contexts.flatMap(c => [c.department_id, c.class_department_id])],
  };
}

function buildBudgetUsageFilters(query = {}) {
  const scope = buildBudgetOwnerScope(query.__scope);
  const where = [...scope.where];
  const params = [...scope.params];

  if (query.budget_id) {
    where.push('bul.budget_id = ?');
    params.push(Number(query.budget_id));
  }

  if (query.source_module) {
    where.push('bul.source_module = ?');
    params.push(String(query.source_module).toUpperCase());
  }

  if (query.source_header_id) {
    where.push('bul.source_header_id = ?');
    params.push(query.source_header_id);
  }

  if (query.source_item_id) {
    where.push('bul.source_item_id = ?');
    params.push(query.source_item_id);
  }

  if (query.transaction_type) {
    where.push('bul.transaction_type = ?');
    params.push(String(query.transaction_type).toUpperCase());
  }

  if (query.created_by_user_id) {
    where.push('bul.created_by_user_id = ?');
    params.push(query.created_by_user_id);
  }

  if (query.budget_type_id) {
    where.push('mb.budget_type_id = ?');
    params.push(Number(query.budget_type_id));
  }

  if (query.company_id) {
    where.push('mb.company_id = ?');
    params.push(String(query.company_id).trim());
  }

  if (query.department_id) {
    where.push('mb.department_id = ?');
    params.push(Number(query.department_id));
  }

  if (query.period_year) {
    where.push('mb.period_year = ?');
    params.push(Number(query.period_year));
  }

  if (query.period_month) {
    where.push('mb.period_month = ?');
    params.push(Number(query.period_month));
  }

  const dateFrom = normalizeDateTimeStart(query.date_from);
  const dateTo = normalizeDateTimeEnd(query.date_to);

  if (dateFrom) {
    where.push('bul.created_at >= ?');
    params.push(dateFrom);
  }

  if (dateTo) {
    where.push('bul.created_at <= ?');
    params.push(dateTo);
  }

  if (query.search) {
    where.push(`
      (
        bul.source_module LIKE ?
        OR bul.source_header_id LIKE ?
        OR bul.source_item_id LIKE ?
        OR bul.transaction_type LIKE ?
        OR bul.notes LIKE ?
        OR bul.created_by_user_name LIKE ?
        OR mb.budget_code LIKE ?
        OR mb.project_name LIKE ?
      )
    `);

    const keyword = `%${query.search}%`;
    params.push(keyword, keyword, keyword, keyword, keyword, keyword, keyword, keyword);
  }

  return { where, params };
}

async function countActivityLogs(conn, query = {}) {
  const { where, params } = buildActivityFilters(query);
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const [rows] = await conn.query(
    `
      SELECT COUNT(*) AS total
      FROM activity_logs
      ${whereSql}
    `,
    params
  );

  return Number(rows[0]?.total || 0);
}

async function listActivityLogs(conn, query = {}) {
  const { page, limit, offset } = buildLimitOffset(query.page, query.limit);
  const { where, params } = buildActivityFilters(query);
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const [rows] = await conn.query(
    `
      SELECT
        id,
        module,
        entity_type,
        entity_id,
        action,
        description,
        old_values,
        new_values,
        metadata,
        actor_user_id,
        actor_username,
        actor_name,
        actor_job_position,
        actor_job_level_name,
        actor_job_level_value,
        actor_company_id,
        actor_company_name_snapshot,
        actor_department_id,
        actor_department_name_snapshot,
        ip_address,
        user_agent,
        created_at
      FROM activity_logs
      ${whereSql}
      ORDER BY created_at DESC, id DESC
      LIMIT ? OFFSET ?
    `,
    [...params, limit, offset]
  );

  const total = await countActivityLogs(conn, query);

  return {
    rows,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    },
  };
}

async function countBudgetUsageLogs(conn, query = {}) {
  const { where, params } = buildBudgetUsageFilters(query);
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const [rows] = await conn.query(
    `
      SELECT COUNT(*) AS total
      FROM budget_usage_logs bul
      INNER JOIN master_budgets mb
        ON mb.id = bul.budget_id
      ${whereSql}
    `,
    params
  );

  return Number(rows[0]?.total || 0);
}

async function listBudgetUsageLogs(conn, query = {}) {
  const { page, limit, offset } = buildLimitOffset(query.page, query.limit);
  const { where, params } = buildBudgetUsageFilters(query);
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const [rows] = await conn.query(
    `
      SELECT
        bul.id,
        bul.budget_id,
        mb.budget_code,
        mb.project_name AS budget_project_name,
        mb.department_id AS budget_department_id,
        mb.department_name_snapshot AS budget_department_name_snapshot,
        mb.class_department_id AS budget_class_department_id,
        mb.class_name_snapshot AS budget_class_name_snapshot,
        bul.source_module,
        bul.source_header_id,
        bul.source_item_id,
        bul.transaction_type,
        bul.amount,
        bul.balance_before,
        bul.balance_after,
        bul.notes,
        bul.created_by_user_id,
        bul.created_by_user_name,
        bul.created_at
      FROM budget_usage_logs bul
      INNER JOIN master_budgets mb
        ON mb.id = bul.budget_id
      ${whereSql}
      ORDER BY bul.created_at DESC, bul.id DESC
      LIMIT ? OFFSET ?
    `,
    [...params, limit, offset]
  );

  const total = await countBudgetUsageLogs(conn, query);

  return {
    rows,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    },
  };
}

// table dan column hanya boleh diisi konstanta dari file ini, bukan input user.
async function getDistinctValues(conn, table, column) {
  const [rows] = await conn.query(
    `
      SELECT DISTINCT ${column} AS value
      FROM ${table}
      WHERE ${column} IS NOT NULL AND ${column} <> ''
      ORDER BY value ASC
    `
  );

  return rows.map((row) => row.value);
}

// Filter options use the same mandatory owner scope as the list/count queries.
async function getLoggedBudgetOptions(conn, idColumn, nameColumn, scope) {
  const allowed = buildBudgetOwnerScope(scope);
  const where = allowed.where.length ? `AND ${allowed.where.join(' AND ')}` : '';
  const [rows] = await conn.query(
    `
      SELECT ${idColumn} AS id, MAX(${nameColumn}) AS name
      FROM master_budgets mb
      LEFT JOIN master_budget_types mbt ON mbt.id = mb.budget_type_id
      WHERE ${idColumn} IS NOT NULL
        AND EXISTS (SELECT 1 FROM budget_usage_logs bul WHERE bul.budget_id = mb.id)
        ${where}
      GROUP BY ${idColumn}
      ORDER BY name ASC
    `,
    allowed.params
  );
  return rows;
}

async function getLoggedBudgetDistinct(conn, column, scope) {
  const allowed = buildBudgetOwnerScope(scope);
  const where = allowed.where.length ? `AND ${allowed.where.join(' AND ')}` : '';
  const [rows] = await conn.query(
    `SELECT DISTINCT bul.${column} AS value
       FROM budget_usage_logs bul
       INNER JOIN master_budgets mb ON mb.id = bul.budget_id
      WHERE bul.${column} IS NOT NULL AND bul.${column} <> ''
        ${where}
      ORDER BY value ASC`,
    allowed.params
  );
  return rows.map(row => row.value);
}

async function getActivityLogFilterOptions(conn) {
  const modules = await getDistinctValues(conn, 'activity_logs', 'module');
  const actions = await getDistinctValues(conn, 'activity_logs', 'action');
  const entityTypes = await getDistinctValues(conn, 'activity_logs', 'entity_type');
  const [departments] = await conn.query(
    `
      SELECT actor_department_id AS id, MAX(actor_department_name_snapshot) AS name
      FROM activity_logs
      WHERE actor_department_id IS NOT NULL
      GROUP BY actor_department_id
      ORDER BY name ASC
    `
  );

  return { modules, actions, entity_types: entityTypes, departments };
}

async function getBudgetUsageLogFilterOptions(conn, scope) {
  return {
    source_modules: await getLoggedBudgetDistinct(conn, 'source_module', scope),
    transaction_types: await getLoggedBudgetDistinct(conn, 'transaction_type', scope),
    budget_types: await getLoggedBudgetOptions(conn, 'mb.budget_type_id', 'mbt.name', scope),
    companies: await getLoggedBudgetOptions(conn, 'mb.company_id', 'mb.company_name_snapshot', scope),
    departments: await getLoggedBudgetOptions(conn, 'mb.department_id', 'mb.department_name_snapshot', scope),
  };
}

module.exports = {
  db,
  getActivityLogFilterOptions,
  getBudgetUsageLogFilterOptions,
  listActivityLogs,
  countActivityLogs,
  listBudgetUsageLogs,
  countBudgetUsageLogs,
};
