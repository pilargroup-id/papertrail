const { db } = require('../../config/database.config');
const VendorModel = require('../../models/master/vendor.model');
const VendorCompanyModel = require('../../models/master/vendorCompany.model');
const CompanyAccess = require('./vendorCompany.service');
const ActivityLogService = require('../activity/activityLog.service');

function createHttpError(message, statusCode = 500, errors = null) {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (errors) err.errors = errors;
  return err;
}

function normalizeName(value) {
  return String(value || '').trim();
}

function validateVendorPayload(payload = {}) {
  const errors = {};

  const name = normalizeName(payload.name);

  if (!name) {
    errors.name = 'Nama vendor wajib diisi.';
  }

  if (name.length > 255) {
    errors.name = 'Nama vendor maksimal 255 karakter.';
  }

  if (Object.keys(errors).length) {
    throw createHttpError('Data yang diisi tidak valid.', 400, errors);
  }

  return { name };
}

function validateStatusPayload(payload = {}) {
  const errors = {};

  if (payload.is_active === undefined || payload.is_active === null || payload.is_active === '') {
    errors.is_active = 'is_active wajib diisi.';
  }

  const isActive = Number(payload.is_active);

  if (![0, 1].includes(isActive)) {
    errors.is_active = 'is_active harus 0 atau 1.';
  }

  if (Object.keys(errors).length) {
    throw createHttpError('Data yang diisi tidak valid.', 400, errors);
  }

  return { is_active: isActive };
}

async function getVendors(query = {}, user = {}) {
  return VendorModel.findAll(query, [...CompanyAccess.allowedCompanies(user).keys()]);
}

async function getVendorById(id, user = {}) {
  const vendor = await VendorModel.findById(id);

  if (!vendor) {
    throw createHttpError('Vendor tidak ditemukan.', 404);
  }

  const companies = await VendorCompanyModel.list(VendorCompanyModel.db, id);
  if (!companies.some(c => CompanyAccess.allowedCompanies(user).has(String(c.company_id)))) throw createHttpError('Vendor tidak tersedia untuk company user.', 403);
  return {...vendor, companies};
}

async function createVendor(payload, req) {
  const data = validateVendorPayload(payload);
  const companies = CompanyAccess.validateCompanyIds(req.user, payload.company_ids);

  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const vendor = await VendorModel.create(
      {
        name: data.name,
        is_active: 1,
      },
      connection
    );

    const companyLinks = await CompanyAccess.replaceScoped(connection, vendor.id, companies, req.user);
    await ActivityLogService.createActivityLog(connection, {
      req,
      module: 'MASTER',
      entityType: 'master_vendors',
      entityId: vendor.id,
      action: 'CREATE',
      description: `Create vendor ${vendor.name}`,
      oldValues: null,
      newValues: {...vendor, companies: companyLinks},
    });

    await connection.commit();

    return {...vendor, companies: companyLinks};
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

async function updateVendor(id, payload, req) {
  const data = validateVendorPayload(payload);
  const companies = payload.company_ids === undefined ? null : CompanyAccess.validateCompanyIds(req.user, payload.company_ids);

  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const oldVendor = await VendorModel.findById(id, connection);

    if (!oldVendor) {
      throw createHttpError('Vendor tidak ditemukan.', 404);
    }

    const existingLinks = await VendorCompanyModel.list(connection, id);
    if (!existingLinks.some(c => CompanyAccess.allowedCompanies(req.user).has(String(c.company_id)))) throw createHttpError('Akses vendor ditolak.', 403);
    const updatedVendor = await VendorModel.update(id, data, connection);
    const updatedLinks = companies ? await CompanyAccess.replaceScoped(connection, id, companies, req.user) : existingLinks;

    await ActivityLogService.createActivityLog(connection, {
      req,
      module: 'MASTER',
      entityType: 'master_vendors',
      entityId: id,
      action: 'UPDATE',
      description: `Update vendor ${updatedVendor.name}`,
      oldValues: {...oldVendor, companies: existingLinks},
      newValues: {...updatedVendor, companies: updatedLinks},
    });

    await connection.commit();

    return {...updatedVendor, companies: updatedLinks};
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

async function updateVendorStatus(id, payload, req) {
  const data = validateStatusPayload(payload);

  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const oldVendor = await VendorModel.findById(id, connection);

    if (!oldVendor) {
      throw createHttpError('Vendor tidak ditemukan.', 404);
    }

    const linked = await VendorCompanyModel.list(connection, id);
    if (!linked.some(c=>CompanyAccess.allowedCompanies(req.user).has(String(c.company_id)))) throw createHttpError('Akses vendor ditolak.', 403);
    const updatedVendor = await VendorModel.updateStatus(id, data.is_active, connection);

    await ActivityLogService.createActivityLog(connection, {
      req,
      module: 'MASTER',
      entityType: 'master_vendors',
      entityId: id,
      action: data.is_active === 1 ? 'ACTIVATE' : 'DEACTIVATE',
      description:
        data.is_active === 1
          ? `Activate vendor ${updatedVendor.name}`
          : `Deactivate vendor ${updatedVendor.name}`,
      oldValues: oldVendor,
      newValues: updatedVendor,
    });

    await connection.commit();

    return updatedVendor;
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

async function getVendorCompanies(id, user) {
  return (await getVendorById(id,user)).companies;
}
async function setVendorCompanies(id, body = {}, req) {
  const companies = CompanyAccess.validateCompanyIds(req.user, body.company_ids);
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const vendor = await VendorModel.findById(id,conn);
    if (!vendor) throw createHttpError('Vendor tidak ditemukan.',404);
    const before = await VendorCompanyModel.list(conn,id);
    const after = await CompanyAccess.replaceScoped(conn,id,companies,req.user);
    await ActivityLogService.createActivityLog(conn,{req,module:'MASTER',entityType:'master_vendor_companies',entityId:id,action:'UPDATE',description:`Update vendor companies ${vendor.name}`,oldValues:before,newValues:after});
    await conn.commit();return after;
  } catch(e){await conn.rollback();throw e;}finally{conn.release();}
}
module.exports = {
  getVendors,
  getVendorById,
  createVendor,
  updateVendor,
  updateVendorStatus,
  getVendorCompanies,
  setVendorCompanies,
};