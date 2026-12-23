const { db } = require('../../config/database.config');

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

function formatPeriod(year, month) {
  return [MONTH_NAMES[Number(month) - 1], year].filter(Boolean).join(' ');
}

/** '2027-04-15' -> { period_year: 2027, period_month: 4 }; null jika tanggal tidak valid. */
function getPeriodFromDate(dateValue) {
  if (dateValue instanceof Date && !Number.isNaN(dateValue.getTime())) {
    return { period_year: dateValue.getFullYear(), period_month: dateValue.getMonth() + 1 };
  }

  const match = /^(\d{4})-(\d{2})/.exec(String(dateValue || ''));

  return match ? { period_year: Number(match[1]), period_month: Number(match[2]) } : null;
}

function isSamePeriod(budgetYear, budgetMonth, period) {
  const year = Number(budgetYear) || null;
  const month = Number(budgetMonth) || null;

  // Bagian periode yang kosong di master budget tidak dibatasi.
  return (!year || year === period.period_year) && (!month || month === period.period_month);
}

/**
 * Periode budget yang tersedia per budget: periode master budget + setiap periode
 * Budget Adjustment (INCREASE/DECREASE) yang pernah dicatat untuk budget tersebut.
 * Map<budgetId, Array<{ period_year, period_month }>>
 */
async function getAvailablePeriodsByBudget(budgets = [], connection = db) {
  const result = new Map();
  const ids = [...new Set(budgets.map((budget) => Number(budget.id)).filter(Boolean))];

  budgets.forEach((budget) => {
    const periods = result.get(Number(budget.id)) || [];

    if (budget.period_year || budget.period_month) {
      periods.push({
        period_year: Number(budget.period_year) || null,
        period_month: Number(budget.period_month) || null,
      });
    }

    result.set(Number(budget.id), periods);
  });

  if (!ids.length) {
    return result;
  }

  const [rows] = await connection.query(
    `SELECT DISTINCT l.budget_id, t.period_year, t.period_month
     FROM budget_management_transactions t
     JOIN budget_management_transaction_lines l ON l.transaction_id = t.id
     WHERE t.transaction_type = 'ADJUSTMENT'
       AND t.period_year IS NOT NULL
       AND t.period_month IS NOT NULL
       AND l.budget_id IN (${ids.map(() => '?').join(',')})`,
    ids
  );

  rows.forEach((row) => {
    const periods = result.get(Number(row.budget_id)) || [];
    const year = Number(row.period_year);
    const month = Number(row.period_month);

    if (!periods.some((period) => period.period_year === year && period.period_month === month)) {
      periods.push({ period_year: year, period_month: month });
    }

    result.set(Number(row.budget_id), periods);
  });

  result.forEach((periods) => {
    periods.sort(
      (a, b) =>
        (b.period_year || 0) - (a.period_year || 0) || (b.period_month || 0) - (a.period_month || 0)
    );
  });

  return result;
}

/** Tambahkan `available_periods` ke setiap baris budget (untuk dropdown FRP per periode). */
async function attachAvailablePeriods(budgets = [], connection = db) {
  if (!budgets.length) {
    return budgets;
  }

  const periodsByBudget = await getAvailablePeriodsByBudget(budgets, connection);

  return budgets.map((budget) => ({
    ...budget,
    available_periods: periodsByBudget.get(Number(budget.id)) || [],
  }));
}

/**
 * Budget boleh dipakai di periode tanggal dokumen bila periode master budget sama,
 * atau budget pernah di-adjust (ditambah/dikurangi) untuk periode tersebut.
 * Mengembalikan { period_year, period_month } yang akan dicatat pada pemakaian budget.
 */
async function assertBudgetAvailableInPeriod(conn, budget, dateValue) {
  const period = getPeriodFromDate(dateValue);

  if (!period) {
    throw new Error('Tanggal FRP tidak valid. Gunakan format YYYY-MM-DD.');
  }

  const hasMasterPeriod = Boolean(Number(budget.period_year) || Number(budget.period_month));

  if (!hasMasterPeriod || isSamePeriod(budget.period_year, budget.period_month, period)) {
    return period;
  }

  const [rows] = await conn.query(
    `SELECT 1
     FROM budget_management_transactions t
     JOIN budget_management_transaction_lines l ON l.transaction_id = t.id
     WHERE l.budget_id = ?
       AND t.transaction_type = 'ADJUSTMENT'
       AND t.period_year = ?
       AND t.period_month = ?
     LIMIT 1`,
    [budget.id, period.period_year, period.period_month]
  );

  if (rows.length) {
    return period;
  }

  throw new Error(
    `Anggaran ${budget.budget_code} tidak tersedia untuk periode ` +
    `${formatPeriod(period.period_year, period.period_month)} ` +
    `(periode budget ${formatPeriod(budget.period_year, budget.period_month)}).`
  );
}

function badRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

/**
 * Pemakaian budget (FRP/RP) per periode untuk satu tahun, dari budget_usage_logs.
 * Per dokumen: reserved = RESERVE - RELEASE (pengurangan sisa budget),
 * finalized = FINALIZE - REVERT_FINALIZE (bagian yang sudah final/approved).
 * Dokumen yang net-nya 0 (mis. ditolak/di-release penuh) tidak ditampilkan.
 */
async function getBudgetUsageByPeriod(budgetIdValue, query = {}) {
  const budgetId = Number(budgetIdValue);
  const year = Number(query.period_year);

  if (!Number.isSafeInteger(budgetId) || budgetId <= 0) {
    throw badRequest('budget_id tidak valid.');
  }

  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw badRequest('period_year wajib diisi (2000-2100).');
  }

  const [rows] = await db.query(
    `SELECT
       u.period_month,
       u.source_module,
       u.source_header_id,
       SUM(CASE u.transaction_type WHEN 'RESERVE' THEN u.amount WHEN 'RELEASE' THEN -u.amount ELSE 0 END)
         AS reserved_amount,
       SUM(CASE u.transaction_type WHEN 'FINALIZE' THEN u.amount WHEN 'REVERT_FINALIZE' THEN -u.amount ELSE 0 END)
         AS finalized_amount,
       MAX(u.created_at) AS last_activity_at,
       COALESCE(MAX(fr.frp_number), MAX(rr.rp_number)) AS document_number,
       COALESCE(MAX(fr.status), MAX(rr.status)) AS document_status,
       COALESCE(MAX(fr.description), MAX(rr.description)) AS document_description
     FROM budget_usage_logs u
     LEFT JOIN frp_requests fr ON u.source_module = 'FRP' AND fr.id = u.source_header_id
     LEFT JOIN rp_requests rr ON u.source_module = 'RP' AND rr.id = u.source_header_id
     WHERE u.budget_id = ?
       AND u.period_year = ?
       AND u.period_month BETWEEN 1 AND 12
       AND u.source_module IN ('FRP', 'RP')
     GROUP BY u.period_month, u.source_module, u.source_header_id
     HAVING reserved_amount <> 0 OR finalized_amount <> 0
     ORDER BY u.period_month ASC, last_activity_at DESC`,
    [budgetId, year]
  );

  const [[budget]] = await db.query(
    `SELECT id, budget_amount, budget_remaining, period_year, period_month
     FROM master_budgets WHERE id = ? LIMIT 1`,
    [budgetId]
  );

  if (!budget) {
    const error = new Error('Budget tidak ditemukan.');
    error.statusCode = 404;
    throw error;
  }

  // Nilai awal = nilai budget sebelum adjustment/transfer pertama; tanpa pergerakan = nilai sekarang.
  const [[firstMovement]] = await db.query(
    `SELECT l.budget_amount_before
     FROM budget_management_transaction_lines l
     JOIN budget_management_transactions t ON t.id = l.transaction_id
     WHERE l.budget_id = ?
     ORDER BY t.created_at ASC, l.id ASC
     LIMIT 1`,
    [budgetId]
  );

  // Pemakaian yang tidak punya periode (mis. RP) tidak masuk bulan mana pun.
  const [[unperiodUsage]] = await db.query(
    `SELECT COALESCE(SUM(CASE transaction_type WHEN 'RESERVE' THEN amount WHEN 'RELEASE' THEN -amount ELSE 0 END), 0)
       AS reserved_amount
     FROM budget_usage_logs
     WHERE budget_id = ? AND source_module IN ('FRP', 'RP') AND period_year IS NULL`,
    [budgetId]
  );

  const usages = rows.map((row) => ({
    period_year: year,
    period_month: Number(row.period_month),
    source_module: row.source_module,
    source_header_id: row.source_header_id,
    document_number: row.document_number,
    document_status: row.document_status,
    document_description: row.document_description,
    reserved_amount: Number(row.reserved_amount).toFixed(2),
    finalized_amount: Number(row.finalized_amount).toFixed(2),
    last_activity_at: row.last_activity_at,
  }));

  return {
    budget_id: budgetId,
    period_year: year,
    master_period_year: Number(budget.period_year) || null,
    master_period_month: Number(budget.period_month) || null,
    opening_amount: Number(firstMovement?.budget_amount_before ?? budget.budget_amount).toFixed(2),
    budget_amount: Number(budget.budget_amount).toFixed(2),
    budget_remaining: Number(budget.budget_remaining).toFixed(2),
    unperiod_usage_amount: Number(unperiodUsage.reserved_amount).toFixed(2),
    rows: usages,
  };
}

module.exports = {
  getBudgetUsageByPeriod,
  formatPeriod,
  getPeriodFromDate,
  getAvailablePeriodsByBudget,
  attachAvailablePeriods,
  assertBudgetAvailableInPeriod,
};
