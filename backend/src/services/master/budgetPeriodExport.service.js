const ExcelJS = require('exceljs');
const { db } = require('../../config/database.config');
const ActivityLogService = require('../activity/activityLog.service');
const { getAllocationsByBudget } = require('../budget/budgetAllocation.service');

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const MAX_ROWS = 20000;
const MONTH_SHORT_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function bad(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function isEmpty(value) {
  return value === undefined || value === null || String(value).trim() === '' || String(value).toLowerCase() === 'all';
}

/**
 * Cakupan export:
 * - tanpa period_year            -> semua periode
 * - period_year                  -> satu tahun (rekap Januari–Desember)
 * - period_year + period_month   -> satu bulan
 */
function parseScope(query = {}) {
  if (isEmpty(query.period_year)) {
    if (!isEmpty(query.period_month)) {
      throw bad('period_month membutuhkan period_year.');
    }

    return { year: null, month: null };
  }

  const year = Number(query.period_year);

  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw bad('period_year tidak valid.');
  }

  if (isEmpty(query.period_month)) {
    return { year, month: null };
  }

  const month = Number(query.period_month);

  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw bad('period_month harus bulan 1-12.');
  }

  return { year, month };
}

function parseDepartmentId(value) {
  if (isEmpty(value)) {
    return null;
  }

  const id = Number(value);

  if (!Number.isInteger(id) || id <= 0) {
    throw bad('department_id tidak valid.');
  }

  return id;
}

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function periodLabel(year, month) {
  const y = Number(year);
  const m = Number(month);

  return Number.isInteger(y) && m >= 1 && m <= 12 ? `${MONTH_NAMES[m - 1]} ${y}` : '-';
}

function scopeLabel({ year, month }) {
  if (!year) {
    return 'Semua Periode';
  }

  return month ? periodLabel(year, month) : `Tahun ${year}`;
}

function scopeFileSuffix({ year, month }) {
  if (!year) {
    return 'semua-periode';
  }

  return month ? `${year}-${String(month).padStart(2, '0')}` : String(year);
}

function formatTimestamp(date) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function buildWhere(scope, departmentId, { yearSql, monthSql }) {
  const where = [];
  const values = [];

  if (scope.year) {
    where.push(`${yearSql} = ?`);
    values.push(scope.year);
  }

  if (scope.month) {
    where.push(`${monthSql} = ?`);
    values.push(scope.month);
  }

  if (departmentId) {
    where.push('mb.department_id = ?');
    values.push(departmentId);
  }

  return { whereSql: where.length ? `WHERE ${where.join(' AND ')}` : '', values };
}

async function loadBudgets(scope, departmentId) {
  const { whereSql, values } = buildWhere(scope, departmentId, {
    yearSql: 'mb.period_year',
    monthSql: 'mb.period_month',
  });

  const [rows] = await db.query(
    `SELECT
       mb.id,
       mb.budget_code,
       mb.project_name,
       mbt.name AS budget_type_name,
       mb.company_name_snapshot,
       mb.department_name_snapshot,
       mb.department_class_snapshot,
       mb.budget_amount,
       mb.budget_reserved,
       mb.budget_used,
       mb.budget_remaining,
       mb.period_year,
       mb.period_month,
       mb.is_active
     FROM master_budgets mb
     LEFT JOIN master_budget_types mbt ON mbt.id = mb.budget_type_id
     ${whereSql}
     ORDER BY mb.period_year ASC, mb.period_month ASC,
              mb.company_name_snapshot ASC, mb.department_name_snapshot ASC, mb.budget_code ASC
     LIMIT ${MAX_ROWS}`,
    values
  );

  // Export satu bulan tetap memakai periode utama budget; selain itu nominal dibagi per bulan.
  const allocations = scope.month ? null : await getAllocationsByBudget(rows);

  return rows.map((budget) => ({
    ...budget,
    monthly_amounts: allocations
      ? [...allocations.get(Number(budget.id))].map(([key, cents]) => ({
          year: Math.floor(key / 100),
          month: key % 100,
          amount: cents / 100,
        }))
      : [{ year: Number(budget.period_year), month: Number(budget.period_month), amount: toNumber(budget.budget_amount) }],
  }));
}

/** Nominal budget Januari–Desember untuk satu tahun. */
function monthsOfYear(budget, year) {
  const months = Array(12).fill(0);

  for (const item of budget.monthly_amounts) {
    if (item.year === year && item.month >= 1 && item.month <= 12) months[item.month - 1] += item.amount;
  }

  return months;
}

async function loadMovements(scope, departmentId) {
  // Transfer tidak menyimpan periode di header, jadi pakai periode budget-nya.
  const { whereSql, values } = buildWhere(scope, departmentId, {
    yearSql: 'COALESCE(t.period_year, mb.period_year)',
    monthSql: 'COALESCE(t.period_month, mb.period_month)',
  });

  const [rows] = await db.query(
    `SELECT
       t.created_at,
       t.transaction_type,
       COALESCE(t.period_year, mb.period_year) AS period_year,
       COALESCE(t.period_month, mb.period_month) AS period_month,
       l.movement_type,
       mb.budget_code,
       mb.project_name,
       l.amount,
       l.budget_remaining_before,
       l.budget_remaining_after,
       t.reason,
       t.created_by_user_name
     FROM budget_management_transactions t
     JOIN budget_management_transaction_lines l ON l.transaction_id = t.id
     LEFT JOIN master_budgets mb ON mb.id = l.budget_id
     ${whereSql}
     ORDER BY period_year ASC, period_month ASC, t.created_at ASC, l.id ASC
     LIMIT ${MAX_ROWS}`,
    values
  );

  return rows;
}

function periodKey(year, month) {
  return Number(year) * 100 + Number(month);
}

/**
 * Rekap per periode. Untuk satu tahun selalu tampil 12 baris (Januari–Desember),
 * untuk semua periode tampil setiap periode yang punya data.
 */
function buildRecap(scope, budgets, movements) {
  const recap = new Map();
  const ensure = (year, month) => {
    const key = periodKey(year, month);

    if (!recap.has(key)) {
      recap.set(key, {
        period_year: Number(year),
        period_month: Number(month),
        budget_count: 0,
        budget_amount: 0,
        budget_reserved: 0,
        budget_used: 0,
        budget_remaining: 0,
        movement_count: 0,
      });
    }

    return recap.get(key);
  };

  if (scope.year && !scope.month) {
    for (let month = 1; month <= 12; month += 1) {
      ensure(scope.year, month);
    }
  } else if (scope.year && scope.month) {
    ensure(scope.year, scope.month);
  }

  for (const budget of budgets) {
    if (!budget.period_year || !budget.period_month) continue;
    const item = ensure(budget.period_year, budget.period_month);
    item.budget_count += 1;
    for (const { year, month, amount } of budget.monthly_amounts) {
      // Export per tahun hanya menampilkan tahun yang dipilih.
      if (!scope.year || scope.year === year) ensure(year, month).budget_amount += amount;
    }
    item.budget_reserved += toNumber(budget.budget_reserved);
    item.budget_used += toNumber(budget.budget_used);
    item.budget_remaining += toNumber(budget.budget_remaining);
  }

  for (const movement of movements) {
    if (!movement.period_year || !movement.period_month) continue;
    ensure(movement.period_year, movement.period_month).movement_count += 1;
  }

  return [...recap.values()].sort(
    (a, b) => periodKey(a.period_year, a.period_month) - periodKey(b.period_year, b.period_month)
  );
}

/**
 * Tulis satu sheet dengan gaya yang sama seperti export biasa (data exchange):
 * baris 1 = header tebal, header dibekukan, lebar kolom, lalu data apa adanya.
 * Baris total opsional ditambahkan di akhir sebagai baris data biasa.
 */
function writeReportSheet(workbook, { name, columns, rows, totals }) {
  const sheet = workbook.addWorksheet(name);

  sheet.addRow(columns.map((column) => column.header));
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  columns.forEach((column, index) => {
    sheet.getColumn(index + 1).width = Math.min(Math.max(column.header.length + 4, 16), 36);
  });

  rows.forEach((row, rowIndex) => {
    sheet.addRow(columns.map((column) => column.value(row, rowIndex)));
  });

  // Gabungkan sel berurutan bernilai sama pada kolom bertanda mergeSame (mis. Tahun),
  // rata tengah vertikal & horizontal.
  columns.forEach((column, columnIndex) => {
    if (!column.mergeSame) return;

    let start = 0;
    for (let index = 1; index <= rows.length; index += 1) {
      const isBreak = index === rows.length || column.value(rows[index], index) !== column.value(rows[start], start);

      if (!isBreak) continue;

      const firstRow = start + 2;
      const lastRow = index + 1;

      if (lastRow > firstRow) {
        sheet.mergeCells(firstRow, columnIndex + 1, lastRow, columnIndex + 1);
      }

      sheet.getCell(firstRow, columnIndex + 1).alignment = { vertical: 'middle', horizontal: 'center' };
      start = index;
    }
  });

  if (totals && rows.length) {
    sheet.addRow(
      columns.map((column, index) => {
        if (index === 0) {
          return 'TOTAL';
        }

        return column.sum
          ? rows.reduce((sum, row, rowIndex) => sum + toNumber(column.value(row, rowIndex)), 0)
          : null;
      })
    );
  }

  return sheet;
}

const RECAP_METRICS = [
  { label: 'Jumlah Budget', key: 'budget_count' },
  { label: 'Total Budget', key: 'budget_amount' },
  { label: 'Total Reserved', key: 'budget_reserved' },
  { label: 'Total Terpakai', key: 'budget_used' },
  { label: 'Total Sisa', key: 'budget_remaining' },
  { label: 'Jumlah Mutasi', key: 'movement_count' },
];

/**
 * Rekap per tahun dengan kolom Januari–Desember:
 * - satu baris per kode budget (nominal budget di kolom bulan masing-masing)
 * - diikuti baris ringkasan (jumlah budget, total budget/reserved/terpakai/sisa, jumlah mutasi)
 */
function buildRecapMatrix(recap, budgets) {
  const years = [...new Set(recap.map((item) => item.period_year))].sort((a, b) => a - b);

  return years.flatMap((year) => {
    const budgetRows = budgets
      .filter((budget) => Number(budget.period_year) === year && Number(budget.period_month) >= 1 && Number(budget.period_month) <= 12)
      .sort(
        (a, b) =>
          Number(a.period_month) - Number(b.period_month) ||
          String(a.budget_code ?? '').localeCompare(String(b.budget_code ?? ''), 'id')
      )
      .map((budget) => {
        const months = monthsOfYear(budget, year);

        return {
          year,
          code: budget.budget_code ?? '-',
          company: budget.company_name_snapshot ?? '-',
          label: budget.project_name ?? '-',
          isSummary: false,
          months,
        };
      });

    const summaryRows = RECAP_METRICS.map((metric) => {
      const months = Array(12).fill(0);

      for (const item of recap) {
        if (item.period_year === year) {
          months[item.period_month - 1] += item[metric.key];
        }
      }

      return { year, code: '', company: '', label: metric.label, isSummary: true, months };
    });

    return [...budgetRows, ...summaryRows];
  });
}

const RECAP_COLUMNS = [
  { header: 'Tahun', mergeSame: true, value: (row) => row.year },
  { header: 'Kode Budget', value: (row) => row.code },
  { header: 'Keterangan Budget', value: (row) => row.label },
  { header: 'Company', value: (row) => row.company },
  ...MONTH_SHORT_NAMES.map((label, index) => ({
    header: label,
    value: (row) => row.months[index],
  })),
  {
    header: 'Total',
    value: (row) => row.months.reduce((sum, amount) => sum + amount, 0),
  },
];

const BUDGET_COLUMNS = [
  { header: 'No', value: (_, index) => index + 1 },
  { header: 'Periode', value: (row) => periodLabel(row.period_year, row.period_month) },
  { header: 'Kode Budget', value: (row) => row.budget_code },
  { header: 'Nama Budget', value: (row) => row.project_name },
  { header: 'Tipe Budget', value: (row) => row.budget_type_name ?? '-' },
  { header: 'Company', value: (row) => row.company_name_snapshot ?? '-' },
  { header: 'Departemen', value: (row) => row.department_name_snapshot ?? '-' },
  { header: 'Kelas', value: (row) => row.department_class_snapshot ?? '-' },
  { header: 'Budget', sum: true, value: (row) => toNumber(row.budget_amount) },
  { header: 'Reserved', sum: true, value: (row) => toNumber(row.budget_reserved) },
  { header: 'Terpakai', sum: true, value: (row) => toNumber(row.budget_used) },
  { header: 'Sisa', sum: true, value: (row) => toNumber(row.budget_remaining) },
  { header: 'Status', value: (row) => (Number(row.is_active) === 1 ? 'Aktif' : 'Nonaktif') },
];

function normalizeKey(value) {
  return String(value ?? '').trim().toLowerCase();
}

/**
 * Matriks budget per tahun: satu baris per keterangan budget
 * (nama + tipe + company + departemen), kolom Januari–Desember berisi
 * nominal budget pada bulan tersebut (termasuk adjustment berperiode).
 */
function buildYearMatrix(budgets, year) {
  const groups = new Map();

  for (const budget of budgets) {
    const month = Number(budget.period_month);

    if (Number(budget.period_year) !== year || month < 1 || month > 12) continue;

    const key = [
      budget.project_name,
      budget.budget_type_name,
      budget.company_name_snapshot,
      budget.department_name_snapshot,
    ].map(normalizeKey).join('|');

    if (!groups.has(key)) {
      groups.set(key, {
        codes: [],
        project_name: budget.project_name,
        budget_type_name: budget.budget_type_name,
        company_name_snapshot: budget.company_name_snapshot,
        department_name_snapshot: budget.department_name_snapshot,
        months: Array(12).fill(0),
        budget_used: 0,
        budget_remaining: 0,
      });
    }

    const group = groups.get(key);

    if (budget.budget_code && !group.codes.includes(budget.budget_code)) {
      group.codes.push(budget.budget_code);
    }

    monthsOfYear(budget, year).forEach((amount, index) => {
      group.months[index] += amount;
    });
    group.budget_used += toNumber(budget.budget_used);
    group.budget_remaining += toNumber(budget.budget_remaining);
  }

  return [...groups.values()].sort(
    (a, b) =>
      String(a.company_name_snapshot ?? '').localeCompare(String(b.company_name_snapshot ?? ''), 'id') ||
      String(a.department_name_snapshot ?? '').localeCompare(String(b.department_name_snapshot ?? ''), 'id') ||
      String(a.project_name ?? '').localeCompare(String(b.project_name ?? ''), 'id')
  );
}

const MATRIX_COLUMNS = [
  { header: 'No', value: (_, index) => index + 1 },
  { header: 'Kode Budget', value: (row) => row.codes.join(', ') || '-' },
  { header: 'Keterangan Budget', value: (row) => row.project_name ?? '-' },
  { header: 'Tipe Budget', value: (row) => row.budget_type_name ?? '-' },
  { header: 'Company', value: (row) => row.company_name_snapshot ?? '-' },
  { header: 'Departemen', value: (row) => row.department_name_snapshot ?? '-' },
  ...MONTH_SHORT_NAMES.map((label, index) => ({
    header: label,
    sum: true,
    value: (row) => row.months[index],
  })),
  {
    header: 'Total Budget',
    sum: true,
    value: (row) => row.months.reduce((sum, amount) => sum + amount, 0),
  },
  { header: 'Terpakai', sum: true, value: (row) => row.budget_used },
  { header: 'Sisa', sum: true, value: (row) => row.budget_remaining },
];

const MOVEMENT_LABELS = {
  ADJUST: 'Adjustment',
  INCREASE: 'Penambahan',
  DECREASE: 'Pengurangan',
  TRANSFER_OUT: 'Transfer Keluar',
  TRANSFER_IN: 'Transfer Masuk',
};

const MOVEMENT_COLUMNS = [
  { header: 'No', value: (_, index) => index + 1 },
  { header: 'Periode', value: (row) => periodLabel(row.period_year, row.period_month) },
  { header: 'Tanggal', value: (row) => (row.created_at ? formatTimestamp(new Date(row.created_at)) : '-') },
  { header: 'Jenis', value: (row) => (row.transaction_type === 'TRANSFER' ? 'Transfer' : 'Adjustment') },
  { header: 'Pergerakan', value: (row) => MOVEMENT_LABELS[row.movement_type] ?? row.movement_type ?? '-' },
  { header: 'Kode Budget', value: (row) => row.budget_code ?? '-' },
  { header: 'Nama Budget', value: (row) => row.project_name ?? '-' },
  { header: 'Nominal', value: (row) => toNumber(row.amount) },
  { header: 'Sisa Sebelum', value: (row) => toNumber(row.budget_remaining_before) },
  { header: 'Sisa Sesudah', value: (row) => toNumber(row.budget_remaining_after) },
  { header: 'Alasan', value: (row) => row.reason ?? '-' },
  { header: 'Oleh', value: (row) => row.created_by_user_name ?? '-' },
];

async function buildPeriodWorkbook(query, req) {
  const scope = parseScope(query);
  const departmentId = parseDepartmentId(query.department_id);
  const [budgets, movements] = await Promise.all([
    loadBudgets(scope, departmentId),
    loadMovements(scope, departmentId),
  ]);
  const recap = buildRecap(scope, budgets, movements);
  const label = scopeLabel(scope);
  const exportedBy = req.user?.name || req.user?.username || '-';

  const workbook = new ExcelJS.Workbook();
  workbook.creator = exportedBy;
  workbook.created = new Date();

  writeReportSheet(workbook, {
    name: 'Rekap Periode',
    columns: RECAP_COLUMNS,
    rows: buildRecapMatrix(recap, budgets),
  });

  // Detail Januari–Desember per budget: satu sheet per tahun.
  const matrixYears = scope.year
    ? [scope.year]
    : [...new Set(budgets.map((budget) => Number(budget.period_year)).filter(Number.isInteger))].sort((a, b) => a - b);

  for (const year of matrixYears) {
    const matrixRows = buildYearMatrix(budgets, year);

    writeReportSheet(workbook, {
      name: `Detail ${year}`,
      columns: MATRIX_COLUMNS,
      rows: matrixRows,
      totals: true,
    });
  }

  writeReportSheet(workbook, {
    name: 'Budget',
    columns: BUDGET_COLUMNS,
    rows: budgets,
    totals: true,
  });

  writeReportSheet(workbook, {
    name: 'Mutasi',
    columns: MOVEMENT_COLUMNS,
    rows: movements,
  });

  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());

  // Catat setiap export periode ke activity log.
  await ActivityLogService.createActivityLog(db, {
    req,
    module: 'MASTER',
    entityType: 'master_budgets',
    action: 'EXPORT',
    description: `Export budget ${label}`,
    oldValues: null,
    newValues: null,
    metadata: {
      period_year: scope.year,
      period_month: scope.month,
      department_id: departmentId,
      budget_count: budgets.length,
      movement_count: movements.length,
    },
  });

  return { buffer, fileName: `budget-${scopeFileSuffix(scope)}.xlsx` };
}

module.exports = { buildPeriodWorkbook };
