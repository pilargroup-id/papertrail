const VendorCompany = require('../../models/master/vendorCompany.model');
const { isItDepartmentUser } = require('../../utils/itUser.util');
function httpError(message, statusCode = 403) { const e = new Error(message); e.statusCode = statusCode; return e; }
function allowedCompanies(user = {}) {
  const map = new Map();
  for (const c of Array.isArray(user.companies) ? user.companies : []) if (c.id) map.set(String(c.id), {id: String(c.id), name: c.name || null});
  if (user.company_id && !map.has(String(user.company_id))) map.set(String(user.company_id), {id: String(user.company_id), name: user.company || null});
  return map;
}
function validateCompanyIds(user, ids) {
  if (!Array.isArray(ids) || !ids.length) throw httpError('company_ids wajib berupa array non-kosong.', 400);
  const allowed = allowedCompanies(user), result = new Map();
  for (const raw of ids) {
    const id = String(raw || '').trim();
    if (!id || !allowed.has(id)) throw httpError('Company tidak terdaftar pada auth/me user.', 403);
    result.set(id, allowed.get(id));
  }
  return [...result.values()];
}
async function assertVendorCompany(conn, vendorId, companyId) {
  if (!companyId || !(await VendorCompany.hasCompany(conn, vendorId, companyId))) throw httpError('Vendor tidak terdaftar untuk company dokumen.', 400);
}
async function replaceScoped(conn, vendorId, companies, user) {
  // Preserve links outside the editor's assigned company scope.
  const allowed = allowedCompanies(user);
  if (!allowed.size) throw httpError('Company user tidak tersedia pada auth/me.', 403);
  for (const item of companies) if (!allowed.has(item.id)) throw httpError('Company di luar akses user.', 403);
  const before = await VendorCompany.list(conn, vendorId);
  const targets = new Map(companies.map(c => [c.id, c]));
  for (const old of before) {
    const id = String(old.company_id);
    if (allowed.has(id) && !targets.has(id)) {
      await conn.query('DELETE FROM master_vendor_companies WHERE vendor_id=? AND company_id=?', [vendorId,id]);
    }
  }
  for (const c of companies) {
    await conn.query(`INSERT INTO master_vendor_companies(vendor_id,company_id,company_name_snapshot)
      VALUES (?,?,?) ON DUPLICATE KEY UPDATE company_name_snapshot=VALUES(company_name_snapshot), updated_at=NOW()`, [vendorId,c.id,c.name]);
  }
  return VendorCompany.list(conn, vendorId);
}
module.exports = { allowedCompanies, validateCompanyIds, assertVendorCompany, replaceScoped };
