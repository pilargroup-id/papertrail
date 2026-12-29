// Aturan khusus import sheet "Budgets" pada Data Exchange.
// Menyamakan hasil import dengan form Create Budget: snapshot company/department/class
// diisi otomatis dari direktori PilarGroup, dan setiap baris divalidasi per kolom.
const { fetchDirectoryResource } = require('../directory.service');
const { toCents, periodKey } = require('../budget/budgetAllocation.service');

// Kolom yang diisi user di template import. id, snapshot, dan saldo diisi sistem.
const TEMPLATE_FIELDS = [
  'budget_code',
  'company_id',
  'department_id',
  'class_department_id',
  'budget_type_id',
  'project_name',
  'budget_amount',
  'period_year',
  'period_month',
  'is_active',
];

const FIELD_GUIDE = [
  ['budget_code', 'Ya', 'Format KODE_DEPARTMENT-KODE_COMPANY-YY+nomor urut, mis. SIT-PLG-2601. Kode lama (SIT2601) hanya untuk update budget yang sudah ada.', 'MKT-PLG-2601'],
  ['company_id', 'Ya', 'ID company, lihat sheet Referensi.', '1'],
  ['department_id', 'Ya', 'ID department, lihat sheet Referensi.', '5'],
  ['class_department_id', 'Ya', 'ID class department, lihat sheet Referensi.', '5'],
  ['budget_type_id', 'Ya', 'ID budget type yang aktif, lihat sheet Referensi.', '1'],
  ['project_name', 'Ya', 'Nama project/budget, maks. 255 karakter.', 'Campaign Q1'],
  ['budget_amount', 'Ya', 'Nominal budget untuk bulan di period_month, angka tanpa titik ribuan, tidak negatif.', '150000000'],
  ['period_year', 'Ya', 'Tahun periode, 2000-2100.', '2026'],
  ['period_month', 'Ya', 'Bulan periode, 1-12. Untuk beberapa bulan, ulangi budget_code yang sama di baris lain dengan bulan berbeda.', '1'],
  ['is_active', 'Tidak', '1 = aktif, 0 = nonaktif. Kosong = 1.', '1'],
];

function pick(source, keys, fallback = null) {
  const key = keys.find((k) => source?.[k] !== undefined && source?.[k] !== null && source?.[k] !== '');
  return key ? source[key] : fallback;
}

function rowsOf(response) {
  const body = response?.data;
  for (const candidate of [body, body?.data, body?.data?.data, body?.rows, body?.data?.rows]) {
    if (Array.isArray(candidate)) return candidate;
  }
  return [];
}

function text(value, max) {
  const result = value === undefined || value === null ? null : String(value).trim();
  return result ? result.slice(0, max) : null;
}

// Pemetaan mengikuti DialogCreateBudgets di frontend agar snapshot identik.
function mapCompany(row) {
  const id = pick(row, ['id', 'company_id', 'business_unit_id', 'uuid']);
  const code = pick(row, ['code', 'company_code', 'business_unit_code']);
  const name = pick(row, ['name', 'company_name', 'business_unit_name'], `Company #${id ?? '-'}`);
  return { id, code, name };
}

function mapDepartment(row) {
  const id = pick(row, ['id', 'department_id', 'uuid']);
  const code = pick(row, ['code', 'department_code']);
  const name = pick(row, ['name', 'department_name', 'label'], `Department #${id ?? '-'}`);
  const className = pick(row, ['class_name', 'department_class', 'class', 'department_class_snapshot'], name);
  const classLabel = pick(row, ['class', 'department_class', 'class_name', 'name', 'department_name'], `Class #${id ?? '-'}`);
  return { id, code, name, className, classLabel };
}

function indexById(items) {
  const map = new Map();
  for (const item of items) if (item.id !== null && item.id !== undefined) map.set(String(item.id), item);
  return map;
}

async function loadReferences(req, conn) {
  let companies;
  let departments;
  try {
    const [companyResponse, departmentResponse] = await Promise.all([
      fetchDirectoryResource('companies', { token: req.token }),
      fetchDirectoryResource('departments', { token: req.token }),
    ]);
    companies = rowsOf(companyResponse).map(mapCompany);
    departments = rowsOf(departmentResponse).map(mapDepartment);
  } catch (error) {
    const e = new Error(`Gagal memuat data company/department dari direktori: ${error.message}`);
    e.statusCode = 502;
    throw e;
  }

  const [budgetTypes] = await conn.query('SELECT id, code, name, is_active FROM master_budget_types ORDER BY code');

  return {
    companies,
    departments,
    budgetTypes,
    companyById: indexById(companies),
    departmentById: indexById(departments),
    budgetTypeById: indexById(budgetTypes),
  };
}

function toInteger(value) {
  const number = Number(value);
  return Number.isInteger(number) ? number : null;
}

/**
 * Validasi dan lengkapi satu baris Budgets. Mengubah `data` di tempat
 * (normalisasi + snapshot) dan mengembalikan daftar pesan error.
 */
function prepareRow(data, refs, prefix, existing = null) {
  const errors=[];const push=m=>errors.push(`${prefix}: ${m}`);
  if(data.id!==undefined)push('id cannot be used for budget import');
  delete data.id;
  const code=String(data.budget_code||'').trim().toUpperCase();
  if(!code)push('budget_code is required');
  else if(code.length>50)push('budget_code exceeds 50 chars');
  else data.budget_code=code;
  if(existing && Number(existing.budget_reserved)+Number(existing.budget_used)>0) {
    for(const key of ['department_id','company_id','class_department_id']) {
      if(data[key]!==undefined && String(data[key])!==String(existing[key]))push(`${key} cannot change while budget is RESERVED or USED`);
    }
  }
  const combined={...existing,...data};
  const company=refs.companyById.get(String(combined.company_id??''));
  if(!company)push('company_id not found in directory');
  else if(data.company_id!==undefined||!existing){data.company_id=String(company.id);data.company_code_snapshot=text(company.code,10);data.company_name_snapshot=text(company.name,150);}
  const dept=refs.departmentById.get(String(combined.department_id??''));
  if(!dept)push('department_id not found in directory');
  else if(data.department_id!==undefined||!existing){data.department_id=Number(dept.id);data.department_name_snapshot=text(dept.name,100);data.department_class_snapshot=text(dept.className,100);data.department_code_snapshot=text(dept.code,10);}
  const cls=refs.departmentById.get(String(combined.class_department_id??''));
  if(!cls)push('class_department_id not found in directory');
  else if(data.class_department_id!==undefined||!existing){data.class_department_id=Number(cls.id);data.class_name_snapshot=text(cls.classLabel,100);data.class_class_snapshot=text(cls.classLabel,100);data.class_code_snapshot=text(cls.code,10);}
  if(combined.budget_type_id===undefined||combined.budget_type_id===null)push('budget_type_id required');
  else {const t=refs.budgetTypeById.get(String(combined.budget_type_id));if(!t||Number(t.is_active)!==1)push('budget_type_id not found or inactive');else if(data.budget_type_id!==undefined)data.budget_type_id=Number(t.id);}
  if(!String(combined.project_name||'').trim())push('project_name required');
  else if(data.project_name!==undefined){if(String(data.project_name).length>255)push('project_name too long');else data.project_name=String(data.project_name).trim();}
  const year=Number(combined.period_year),month=Number(combined.period_month);
  if(!Number.isInteger(year)||year<2000||year>2099)push('period_year must be 2000-2099');
  if(!Number.isInteger(month)||month<1||month>12)push('period_month must be 1-12');
  if(data.period_year!==undefined)data.period_year=year;
  if(data.period_month!==undefined)data.period_month=month;
  if(data.is_active!==undefined){if(![0,1].includes(Number(data.is_active)))push('is_active must be 0 or 1');else data.is_active=Number(data.is_active);}
  else if(!existing)data.is_active=1;
  if(data.budget_amount!==undefined){
    const n=Number(data.budget_amount);
    if(!Number.isFinite(n)||n<0||Math.round(n*100)!==n*100)push('budget_amount must be nonnegative with at most 2 decimals');
    else data.budget_amount=n.toFixed(2);
  }else if(!existing)push('budget_amount is required');
  const companyCode=data.company_code_snapshot||existing?.company_code_snapshot;
  try { require('./budgetCode.service').validateCode(code,dept?.code,companyCode,year,{allowLegacy:Boolean(existing)}); } catch(e){push(e.message);}
  return errors;
}

const PER_PERIOD_FIELDS = new Set(['budget_code', 'budget_amount', 'period_year', 'period_month']);

/**
 * Gabungkan baris dengan budget_code sama menjadi satu budget. Setiap baris mengisi nominal
 * satu bulan; total budget = jumlah semua bulan. `allocations` null berarti baris tidak
 * menyebut nominal per bulan (update sebagian kolom, atau set total tanpa period_month).
 */
function mergeRows(rows, existing = null) {
  const errors = [];
  const [first] = rows;
  const isPerPeriod = (data) => data.budget_amount !== undefined && data.period_month !== undefined;

  if (existing && rows.length === 1 && !isPerPeriod(first.data)) {
    return { data: first.data, allocations: null, errors };
  }

  const data = {};
  const sourceRows = {};
  const seenPeriods = new Map();
  const allocations = [];

  for (const { row, prefix, data: rowData } of rows) {
    for (const [key, value] of Object.entries(rowData)) {
      if (key !== 'budget_code' && PER_PERIOD_FIELDS.has(key)) continue;
      if (data[key] === undefined) {
        data[key] = value;
        sourceRows[key] = row;
      } else if (String(data[key]) !== String(value) && !key.endsWith('_snapshot')) {
        errors.push(`${prefix}: ${key} harus sama dengan row ${sourceRows[key]} karena budget_code sama`);
      }
    }

    if (!isPerPeriod(rowData)) {
      // Untuk budget baru, kolom kosong sudah dilaporkan oleh prepareRow.
      if (existing) errors.push(`${prefix}: budget_amount dan period_month wajib diisi jika budget_code lebih dari satu baris`);
      continue;
    }

    const year = Number(rowData.period_year ?? existing?.period_year);
    const month = Number(rowData.period_month);
    const key = periodKey(year, month);
    if (seenPeriods.has(key)) errors.push(`${prefix}: duplicate budget_code dan periode ${month}/${year} at row ${seenPeriods.get(key)}`);
    else seenPeriods.set(key, row);
    allocations.push({ row, period_year: year, period_month: month, cents: toCents(rowData.budget_amount) });
  }

  allocations.sort((a, b) => periodKey(a.period_year, a.period_month) - periodKey(b.period_year, b.period_month));

  // Periode utama budget baru = bulan paling awal. Budget lama tidak berpindah periode.
  if (allocations.length && !(existing?.period_year && existing?.period_month)) {
    data.period_year = allocations[0].period_year;
    data.period_month = allocations[0].period_month;
  }
  if (!existing) {
    data.budget_amount = (allocations.reduce((sum, item) => sum + item.cents, 0) / 100).toFixed(2);
  }

  return { data, allocations, errors };
}

function styleHeader(sheet) {
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
}

function addGuideSheets(wb, refs) {
  const guide = wb.addWorksheet('Petunjuk');
  guide.columns = [
    { header: 'Kolom', width: 22 },
    { header: 'Wajib', width: 8 },
    { header: 'Keterangan', width: 60 },
    { header: 'Contoh', width: 18 },
  ];
  FIELD_GUIDE.forEach((row) => guide.addRow(row));
  styleHeader(guide);
  guide.addRow([]);
  [
    'Isi data mulai baris ke-2 pada sheet Budgets. Jangan ubah nama kolom di baris pertama.',
    'Untuk UPDATE, cukup budget_code dan kolom yang ingin diubah.',
    'Satu budget untuk beberapa bulan: ulangi budget_code di baris berikutnya dengan period_month berbeda. Total budget = jumlah semua bulan.',
    'budget_amount + period_month mengatur nominal bulan itu saja; bulan lain tidak berubah. Import ulang file yang sama tidak menambah nominal.',
    'budget_amount tanpa period_month (update) mengatur total budget; selisihnya masuk ke periode utama.',
    'Saldo reserved/used dibuat 0 dan remaining = total budget.',
    'UPSERT existing menggunakan budget_code; budget_amount boleh diubah jika total budget >= reserved + used.',
    'Sheet Petunjuk dan Referensi diabaikan saat import.',
  ].forEach((note) => guide.addRow([note]).font = { italic: true });

  const reference = wb.addWorksheet('Referensi');
  reference.columns = [
    { header: 'company_id', width: 14 },
    { header: 'Company', width: 36 },
    { header: '', width: 4 },
    { header: 'department_id', width: 16 },
    { header: 'Department', width: 36 },
    { header: '', width: 4 },
    { header: 'budget_type_id', width: 16 },
    { header: 'Budget Type', width: 36 },
  ];
  styleHeader(reference);
  const label = (...parts) => parts.filter(Boolean).join(' - ');
  const activeTypes = refs.budgetTypes.filter((type) => Number(type.is_active) === 1);
  const length = Math.max(refs.companies.length, refs.departments.length, activeTypes.length);
  for (let i = 0; i < length; i += 1) {
    const company = refs.companies[i];
    const department = refs.departments[i];
    const type = activeTypes[i];
    reference.addRow([
      company?.id ?? null, company ? label(company.code, company.name) : null, null,
      department?.id ?? null, department ? label(department.code, department.name) : null, null,
      type?.id ?? null, type ? label(type.code, type.name) : null,
    ]);
  }
}

module.exports = { TEMPLATE_FIELDS, loadReferences, prepareRow, mergeRows, addGuideSheets };
