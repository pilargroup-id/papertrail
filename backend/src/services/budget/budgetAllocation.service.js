// Nominal budget per bulan. Satu budget punya satu periode utama (master_budgets.period_*);
// nominal bulan lain berasal dari adjustment berperiode. Periode utama = sisa dari total,
// sehingga jumlah semua bulan selalu sama dengan budget_amount.
const { db } = require('../../config/database.config');

function toCents(value) {
  return Math.round(Number(value) * 100);
}

function periodKey(year, month) {
  return Number(year) * 100 + Number(month);
}

/** Map<budgetId, Map<periodKey (YYYYMM), cents>> */
async function getAllocationsByBudget(budgets = [], connection = db) {
  const result = new Map();

  if (!budgets.length) {
    return result;
  }

  budgets.forEach((budget) => result.set(Number(budget.id), new Map()));

  const [rows] = await connection.query(
    `SELECT l.budget_id, t.period_year, t.period_month,
       SUM(CASE l.movement_type WHEN 'DECREASE' THEN -l.amount ELSE l.amount END) AS amount
     FROM budget_management_transactions t
     JOIN budget_management_transaction_lines l ON l.transaction_id = t.id
     WHERE t.transaction_type = 'ADJUSTMENT'
       AND t.period_year IS NOT NULL
       AND t.period_month IS NOT NULL
       AND l.budget_id IN (${budgets.map(() => '?').join(',')})
     GROUP BY l.budget_id, t.period_year, t.period_month`,
    budgets.map((budget) => budget.id)
  );

  rows.forEach((row) => {
    result.get(Number(row.budget_id))?.set(periodKey(row.period_year, row.period_month), toCents(row.amount));
  });

  budgets.forEach((budget) => {
    const allocations = result.get(Number(budget.id));
    const masterKey = periodKey(budget.period_year, budget.period_month);
    allocations.delete(masterKey);
    const others = [...allocations.values()].reduce((sum, cents) => sum + cents, 0);
    allocations.set(masterKey, toCents(budget.budget_amount) - others);
  });

  return result;
}

/**
 * Selisih yang perlu dicatat agar tiap bulan bernilai sesuai target. Bulan yang tidak
 * disebut tidak berubah. Penambahan didahulukan supaya saldo tidak sempat minus.
 */
async function planAllocations(connection, budget, targets) {
  const current = (await getAllocationsByBudget([budget], connection)).get(Number(budget.id));
  const changes = targets
    .map((target) => ({
      ...target,
      delta: target.cents - (current.get(periodKey(target.period_year, target.period_month)) ?? 0),
    }))
    .filter((change) => change.delta !== 0)
    .sort((a, b) => b.delta - a.delta);
  const total = changes.reduce((sum, change) => sum + change.delta, toCents(budget.budget_amount));

  return { total, changes };
}

module.exports = { toCents, periodKey, getAllocationsByBudget, planAllocations };
