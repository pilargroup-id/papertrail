const { db } = require('../../config/database.config');
async function list(conn, vendorId) {
  const [rows] = await conn.query('SELECT id, vendor_id, company_id, company_name_snapshot, created_at, updated_at FROM master_vendor_companies WHERE vendor_id = ? ORDER BY company_id', [vendorId]);
  return rows;
}
async function hasCompany(conn, vendorId, companyId) {
  const [rows] = await conn.query('SELECT 1 AS found FROM master_vendor_companies WHERE vendor_id = ? AND company_id = ? LIMIT 1', [vendorId, companyId]);
  return rows.length > 0;
}
module.exports = { db, list, hasCompany };
