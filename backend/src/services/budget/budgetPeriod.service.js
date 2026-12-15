const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

function formatPeriod(year, month) {
  return [MONTH_NAMES[Number(month) - 1], year].filter(Boolean).join(' ');
}

// Bulan & tahun tanggal dokumen harus sama dengan periode budget.
// Bagian periode yang kosong di master budget tidak dibatasi.
function assertBudgetMatchesPeriod(budget, dateValue) {
  const match = /^(\d{4})-(\d{2})/.exec(String(dateValue || ''));

  if (!match) {
    throw new Error('Tanggal FRP tidak valid. Gunakan format YYYY-MM-DD.');
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const budgetYear = Number(budget.period_year) || null;
  const budgetMonth = Number(budget.period_month) || null;

  if ((budgetYear && budgetYear !== year) || (budgetMonth && budgetMonth !== month)) {
    throw new Error(
      `Periode anggaran ${budget.budget_code} (${formatPeriod(budgetYear, budgetMonth)}) ` +
      `tidak sesuai dengan tanggal FRP (${formatPeriod(year, month)}).`
    );
  }
}

module.exports = { assertBudgetMatchesPeriod };
