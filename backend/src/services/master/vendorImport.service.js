const CompanyAccess = require('./vendorCompany.service');
const VendorCompanyModel = require('../../models/master/vendorCompany.model');

// Kolom Excel yang bukan kolom master_vendors: disimpan ke master_vendor_companies.
const COMPANY_COLUMN = 'company_ids';

/** Keluarkan company_ids ("comp-a, comp-b") dari data baris agar tidak ikut ditulis ke master_vendors. */
function takeCompanyIds(data) {
  const raw = data[COMPANY_COLUMN];
  delete data[COMPANY_COLUMN];

  return [...new Set(String(raw ?? '').split(/[,;\n]/).map((id) => id.trim()).filter(Boolean))];
}

async function validateRow(conn, item, existing, user) {
  const prefix = `Vendors row ${item.row}`;
  const allowed = CompanyAccess.allowedCompanies(user);
  const errors = item.companyIds
    .filter((id) => !allowed.has(id))
    .map((id) => `${prefix}: company_id ${id} tidak ada pada akses company Anda`);

  if (!existing) {
    if (!item.companyIds.length && !allowed.has(String(user.company_id || ''))) {
      errors.push(`${prefix}: company_ids wajib diisi karena company aktif tidak tersedia`);
    }
    return errors;
  }

  const links = await VendorCompanyModel.list(conn, existing.id);
  if (!links.length && !item.companyIds.length) {
    errors.push(`${prefix}: vendor sudah terdaftar tetapi belum terhubung ke company; isi company_ids`);
  } else if (links.length && !links.some((link) => allowed.has(String(link.company_id)))) {
    errors.push(`${prefix}: vendor sudah terdaftar di luar scope company Anda`);
  }
  return errors;
}

/** Tambahkan relasi yang belum ada; relasi lain tidak dihapus. Mengembalikan company yang ditambahkan. */
async function addCompanies(conn, vendorId, companyIds, user) {
  const linked = new Set((await VendorCompanyModel.list(conn, vendorId)).map((link) => String(link.company_id)));
  const added = CompanyAccess.validateCompanyIds(user, companyIds).filter((company) => !linked.has(company.id));

  for (const company of added) {
    await conn.query(
      'INSERT INTO master_vendor_companies(vendor_id,company_id,company_name_snapshot) VALUES (?,?,?)',
      [vendorId, company.id, company.name]
    );
  }
  return added;
}

function addGuideSheets(wb, user) {
  const guide = wb.addWorksheet('Petunjuk');
  guide.columns = [
    { header: 'Kolom', width: 16 },
    { header: 'Wajib', width: 8 },
    { header: 'Keterangan', width: 80 },
    { header: 'Contoh', width: 32 },
  ];
  guide.addRow(['name', 'Ya', 'Nama vendor. Vendor yang sudah terdaftar dikenali dari nama ini.', 'PT Supplier Sample']);
  guide.addRow(['is_active', 'Ya', '1 = aktif, 0 = nonaktif.', 1]);
  guide.addRow(['company_ids', 'Tidak', 'company_id dari sheet Referensi. Lebih dari satu dipisah koma. Kosong = company aktif Anda.', 'comp-pnm-0001, comp-kpi-0001']);
  guide.addRow([]);
  guide.addRow(['Isi data mulai baris ke-2 pada sheet Vendors. Jangan ubah nama kolom di baris pertama.']);
  guide.addRow(['Untuk vendor yang sudah terdaftar, company_ids menambah relasi; relasi lama tidak dihapus.']);
  guide.getRow(1).font = { bold: true };

  const reference = wb.addWorksheet('Referensi');
  reference.columns = [{ header: 'company_id', width: 40 }, { header: 'Company', width: 44 }];
  for (const company of CompanyAccess.allowedCompanies(user).values()) reference.addRow([company.id, company.name]);
  reference.getRow(1).font = { bold: true };
}

module.exports = { COMPANY_COLUMN, takeCompanyIds, validateRow, addCompanies, addGuideSheets };
