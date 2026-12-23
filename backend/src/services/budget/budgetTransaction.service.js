const { getPeriodFromDate } = require('./budgetPeriod.service');

async function getBudgetForUpdate(conn, budgetId) {
  const [rows] = await conn.query(
    `
      SELECT
        b.id,
        b.budget_code,
        b.project_name,
        b.company_id,
        b.budget_amount,
        b.budget_reserved,
        b.budget_used,
        b.budget_remaining,
        b.department_id,
        b.department_name_snapshot,
        b.department_class_snapshot,
        b.department_code_snapshot,
        b.class_department_id,
        b.class_name_snapshot,
        b.class_class_snapshot,
        b.class_code_snapshot,
        b.period_year,
        b.period_month,
        b.is_active,
        bt.code AS budget_type_code,
        bt.name AS budget_type_name
      FROM master_budgets b
      LEFT JOIN master_budget_types bt
        ON bt.id = b.budget_type_id
      WHERE b.id = ?
      FOR UPDATE
    `,
    [budgetId]
  );

  return rows[0] || null;
}

function isSameDepartmentAndClass(budget, header) {
  return (
    Number(budget.department_id) === Number(header.department_id) &&
    Number(budget.class_department_id) === Number(header.class_department_id)
  );
}

function normalizeBudgetAccessContexts(contexts = []) {
  if (!Array.isArray(contexts)) {
    return [];
  }

  const normalized = [];

  contexts.forEach((context) => {
    const departmentId = Number(context.department_id || context.id || 0);
    const classDepartmentId = Number(
      context.class_department_id ||
      context.class_id ||
      context.department_class_id ||
      departmentId
    );

    if (!departmentId || !classDepartmentId) {
      return;
    }

    normalized.push({
      department_id: departmentId,
      class_department_id: classDepartmentId,
    });
  });

  const uniqueMap = new Map();

  normalized.forEach((context) => {
    uniqueMap.set(
      `${context.department_id}:${context.class_department_id}`,
      context
    );
  });

  return [...uniqueMap.values()];
}

function isBudgetMatchedWithContext(budget, context) {
  return (
    Number(budget.department_id) === Number(context.department_id) &&
    Number(budget.class_department_id) === Number(context.class_department_id)
  );
}

function isBudgetOwnedByUserContexts(budget, userDepartmentContexts = []) {
  const contexts = normalizeBudgetAccessContexts(userDepartmentContexts);

  return contexts.some((context) => isBudgetMatchedWithContext(budget, context));
}

async function hasCrossBudgetAccess(conn, module, departmentId) {
  const [rows] = await conn.query(
    `
      SELECT id
      FROM master_budget_access_rules
      WHERE module = ?
        AND access_type = 'CROSS_BUDGET'
        AND department_id = ?
        AND is_active = 1
      LIMIT 1
    `,
    [module, departmentId]
  );

  return rows.length > 0;
}

async function assertBudgetCanBeUsedByHeader(
  conn,
  budget,
  header,
  sourceModule,
  userDepartmentContexts = []
) {
  if (isSameDepartmentAndClass(budget, header)) {
    return;
  }

  const allowed = await hasCrossBudgetAccess(
    conn,
    sourceModule,
    header.department_id
  );

  if (!allowed) {
    throw new Error(`Anggaran ${budget.budget_code} bukan milik departemen yang dipilih.`);
  }
}

function assertBudgetActive(budget) {
  if (!budget || Number(budget.is_active) !== 1) {
    throw new Error('Anggaran tidak aktif.');
  }
}

function assertEnoughBudget(budget, amount) {
  const remaining = Number(budget.budget_remaining || 0);

  if (remaining < amount) {
    throw new Error(`Sisa anggaran ${budget.budget_code} tidak mencukupi.`);
  }
}

/**
 * Periode pemakaian budget yang dicatat di budget_usage_logs.
 * - periodDate eksplisit (mis. FRP Date baru saat update FRP), atau
 * - FRP: bulan & tahun frp_date dari header FRP.
 * Selain itu NULL (mis. RP yang tidak punya tanggal dokumen).
 */
async function resolveUsagePeriod(conn, payload = {}) {
  if (payload.period_date) {
    return getPeriodFromDate(payload.period_date);
  }

  if (payload.source_module === 'FRP' && payload.source_header_id) {
    const [rows] = await conn.query(
      'SELECT frp_date FROM frp_requests WHERE id = ? LIMIT 1',
      [payload.source_header_id]
    );

    return getPeriodFromDate(rows[0]?.frp_date);
  }

  return null;
}

async function writeBudgetUsageLog(conn, payload = {}) {
  const period = await resolveUsagePeriod(conn, payload);

  await conn.query(
    `
      INSERT INTO budget_usage_logs (
        budget_id,
        source_module,
        source_header_id,
        source_item_id,
        transaction_type,
        amount,
        balance_before,
        balance_after,
        period_year,
        period_month,
        notes,
        created_by_user_id,
        created_by_user_name,
        created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
    `,
    [
      payload.budget_id,
      payload.source_module,
      payload.source_header_id,
      payload.source_item_id || null,
      payload.transaction_type,
      payload.amount,
      payload.balance_before,
      payload.balance_after,
      period?.period_year ?? null,
      period?.period_month ?? null,
      payload.notes || null,
      payload.created_by_user_id,
      payload.created_by_user_name,
    ]
  );
}

async function reserveBudget(conn, payload = {}) {
  const {
    budgetId,
    amount,
    sourceModule,
    sourceHeaderId,
    sourceItemId,
    header,
    user,
    notes,
    periodDate,
    userDepartmentContexts = [],
  } = payload;

  const budget = await getBudgetForUpdate(conn, budgetId);

  if (!budget) {
    throw new Error('Anggaran tidak ditemukan.');
  }

  assertBudgetActive(budget);

  await assertBudgetCanBeUsedByHeader(
    conn,
    budget,
    header,
    sourceModule,
    userDepartmentContexts
  );

  assertEnoughBudget(budget, amount);

  const balanceBefore = Number(budget.budget_remaining || 0);
  const balanceAfter = balanceBefore - amount;

  await conn.query(
    `
      UPDATE master_budgets
      SET
        budget_reserved = budget_reserved + ?,
        budget_remaining = budget_remaining - ?
      WHERE id = ?
    `,
    [amount, amount, budgetId]
  );

  await writeBudgetUsageLog(conn, {
    budget_id: budgetId,
    source_module: sourceModule,
    source_header_id: sourceHeaderId,
    source_item_id: sourceItemId,
    transaction_type: 'RESERVE',
    amount,
    balance_before: balanceBefore,
    balance_after: balanceAfter,
    notes,
    period_date: periodDate,
    created_by_user_id: user.id,
    created_by_user_name: user.name,
  });

  return budget;
}

async function finalizeBudget(conn, payload = {}) {
  const {
    budgetId,
    amount,
    sourceModule,
    sourceHeaderId,
    sourceItemId,
    user,
    notes,
    periodDate,
  } = payload;

  const budget = await getBudgetForUpdate(conn, budgetId);

  if (!budget) {
    throw new Error('Anggaran tidak ditemukan.');
  }

  const balanceBefore = Number(budget.budget_remaining || 0);
  const balanceAfter = balanceBefore;

  await conn.query(
    `
      UPDATE master_budgets
      SET
        budget_reserved = budget_reserved - ?,
        budget_used = budget_used + ?
      WHERE id = ?
    `,
    [amount, amount, budgetId]
  );

  await writeBudgetUsageLog(conn, {
    budget_id: budgetId,
    source_module: sourceModule,
    source_header_id: sourceHeaderId,
    source_item_id: sourceItemId,
    transaction_type: 'FINALIZE',
    amount,
    balance_before: balanceBefore,
    balance_after: balanceAfter,
    notes,
    period_date: periodDate,
    created_by_user_id: user.id,
    created_by_user_name: user.name,
  });

  return budget;
}

async function releaseBudget(conn, payload = {}) {
  const {
    budgetId,
    amount,
    sourceModule,
    sourceHeaderId,
    sourceItemId,
    user,
    notes,
    periodDate,
  } = payload;

  const budget = await getBudgetForUpdate(conn, budgetId);

  if (!budget) {
    throw new Error('Anggaran tidak ditemukan.');
  }

  const balanceBefore = Number(budget.budget_remaining || 0);
  const balanceAfter = balanceBefore + amount;

  await conn.query(
    `
      UPDATE master_budgets
      SET
        budget_reserved = budget_reserved - ?,
        budget_remaining = budget_remaining + ?
      WHERE id = ?
    `,
    [amount, amount, budgetId]
  );

  await writeBudgetUsageLog(conn, {
    budget_id: budgetId,
    source_module: sourceModule,
    source_header_id: sourceHeaderId,
    source_item_id: sourceItemId,
    transaction_type: 'RELEASE',
    amount,
    balance_before: balanceBefore,
    balance_after: balanceAfter,
    notes,
    period_date: periodDate,
    created_by_user_id: user.id,
    created_by_user_name: user.name,
  });

  return budget;
}

async function revertFinalizeBudget(conn, payload = {}) {
  const {
    budgetId,
    amount,
    sourceModule,
    sourceHeaderId,
    sourceItemId,
    user,
    notes,
    periodDate,
  } = payload;

  const budget = await getBudgetForUpdate(conn, budgetId);

  if (!budget) {
    throw new Error('Anggaran tidak ditemukan.');
  }

  const balanceBefore = Number(budget.budget_remaining || 0);
  const balanceAfter = balanceBefore;

  await conn.query(
    `
      UPDATE master_budgets
      SET
        budget_used = budget_used - ?,
        budget_reserved = budget_reserved + ?
      WHERE id = ?
    `,
    [amount, amount, budgetId]
  );

  await writeBudgetUsageLog(conn, {
    budget_id: budgetId,
    source_module: sourceModule,
    source_header_id: sourceHeaderId,
    source_item_id: sourceItemId,
    transaction_type: 'REVERT_FINALIZE',
    amount,
    balance_before: balanceBefore,
    balance_after: balanceAfter,
    notes,
    period_date: periodDate,
    created_by_user_id: user.id,
    created_by_user_name: user.name,
  });

  return budget;
}

module.exports = {
  getBudgetForUpdate,
  hasCrossBudgetAccess,
  reserveBudget,
  finalizeBudget,
  releaseBudget,
  revertFinalizeBudget,
};