const { randomUUID } = require('crypto');
const TargetBudget = require('../budget/budgetTarget.service');
const { assertBudgetAvailableInPeriod } = require('../budget/budgetPeriod.service');

const rpModel = require('../../models/rp/rp.model');
const frpModel = require('../../models/frp/frp.model');
const { generateDocumentNumber } = require('../documentNumber/documentNumber.service');
const {
  getBudgetForUpdate,
  hasCrossBudgetAccess,
  reserveBudget,
  releaseBudget,
  finalizeBudget,
} = require('../budget/budgetTransaction.service');
const {
  resolveVendorSnapshot,
  resolveVendorBankAccountSnapshot,
  resolveExternalDocumentTypeSnapshot,
  resolvePaymentMethodSnapshot,
  resolveFrpDocumentTypeSnapshots,
  buildUserSnapshot,
} = require('../master/masterSnapshot.service');
const activityLogService = require('../activity/activityLog.service');
const { fetchDirectoryResource } = require('../directory.service');
const { directorRole, canDirectorApproveDepartment } = require('../../utils/directorApproval.util');
const {
  isProductAssistantManager,
  isRpDirectToFrpDestination,
} = require('../../utils/productApprover.util');

function normalizeNumber(value, fallback = 0) {
  const number = Number(value);

  if (Number.isNaN(number)) {
    return fallback;
  }

  return number;
}

function normalizeString(value) {
  if (value === undefined || value === null) {
    return '';
  }

  return String(value).trim();
}

function assertRequired(value, message) {
  if (value === undefined || value === null || value === '') {
    throw new Error(message);
  }
}

function getPrimaryCompany(user = {}) {
  const companies = Array.isArray(user.companies) ? user.companies : [];

  return (
    companies.find((item) => Number(item.is_primary) === 1) ||
    companies[0] ||
    null
  );
}

function getUserCompanyIds(user = {}) {
  const ids = [];

  if (user.company_id) {
    ids.push(user.company_id);
  }

  const companies = Array.isArray(user.companies) ? user.companies : [];

  companies.forEach((company) => {
    if (company.id) {
      ids.push(company.id);
    }
  });

  return [...new Set(ids)];
}

function getUserDepartmentIds(user = {}) {
  const ids = [];

  if (user.context_department_id) {
    ids.push(Number(user.context_department_id));
  }

  if (user.department_id) {
    ids.push(Number(user.department_id));
  }

  if (user.class_department_id) {
    ids.push(Number(user.class_department_id));
  }

  const departments = Array.isArray(user.departments) ? user.departments : [];

  departments.forEach((department) => {
    if (department.id) {
      ids.push(Number(department.id));
    }

    if (department.department_id) {
      ids.push(Number(department.department_id));
    }

    if (department.class_department_id) {
      ids.push(Number(department.class_department_id));
    }
  });

  return [...new Set(ids.filter(Boolean))];
}

function getUserDepartmentContexts(user = {}) {
  const contexts = [];

  if (user.context_department_id || user.department_id) {
    const departmentId = Number(user.context_department_id || user.department_id);
    const classDepartmentId = Number(user.class_department_id || departmentId);

    contexts.push({
      department_id: departmentId,
      department_name: user.context_department_name || user.department || null,
      department_class: user.context_department_class || user.department_class || user.department || null,
      department_code: user.context_department_code || user.department_code || null,

      class_department_id: classDepartmentId,
      class_name: user.class_name || user.context_department_name || user.department || null,
      class_class: user.class_class || user.context_department_class || user.department_class || user.department || null,
      class_code: user.class_code || user.context_department_code || user.department_code || null,
    });
  }

  const departments = Array.isArray(user.departments) ? user.departments : [];

  departments.forEach((department) => {
    const departmentId = Number(department.department_id || department.id || 0);
    const classDepartmentId = Number(department.class_department_id || department.id || departmentId);

    if (!departmentId || !classDepartmentId) {
      return;
    }

    contexts.push({
      department_id: departmentId,
      department_name: department.department_name || department.name || null,
      department_class: department.department_class || department.class || null,
      department_code: department.department_code || department.code || null,

      class_department_id: classDepartmentId,
      class_name: department.class_name || department.name || null,
      class_class: department.class_class || department.class || null,
      class_code: department.class_code || department.code || null,
    });
  });

  const uniqueMap = new Map();

  contexts
    .filter((context) => context.department_id && context.class_department_id)
    .forEach((context) => {
      uniqueMap.set(
        `${context.department_id}:${context.class_department_id}`,
        context
      );
    });

  return [...uniqueMap.values()];
}

function resolveRequesterDepartmentContext(user = {}, body = {}) {
  const contexts = getUserDepartmentContexts(user);

  if (!contexts.length) {
    throw new Error('Departemen pengguna wajib ada.');
  }

  const selectedDepartmentId = body.department_id
    ? Number(body.department_id)
    : null;

  const selectedClassDepartmentId = body.class_department_id
    ? Number(body.class_department_id)
    : null;

  if (!selectedDepartmentId && contexts.length === 1) {
    return contexts[0];
  }

  if (!selectedDepartmentId) {
    throw new Error('Departemen wajib dipilih untuk pengguna dengan lebih dari satu departemen.');
  }

  if (!selectedClassDepartmentId) {
    const sameDepartmentContexts = contexts.filter((context) => {
      return Number(context.department_id) === selectedDepartmentId;
    });

    if (sameDepartmentContexts.length === 1) {
      return sameDepartmentContexts[0];
    }

    throw new Error('Kelas departemen wajib diisi untuk departemen yang dipilih.');
  }

  const matchedContext = contexts.find((context) => {
    return (
      Number(context.department_id) === selectedDepartmentId &&
      Number(context.class_department_id) === selectedClassDepartmentId
    );
  });

  if (!matchedContext) {
    throw new Error('Departemen/kelas yang dipilih tidak terdaftar untuk pengguna ini.');
  }

  return matchedContext;
}

function resolveSelectedCompany(user = {}, body = {}) {
  const companies = Array.isArray(user.companies) ? user.companies : [];
  const requestedId = String(body.company_id || user.company_id || getPrimaryCompany(user)?.id || '');
  if (!requestedId) throw new Error('Perusahaan wajib diisi.');
  const selected = companies.find((c) => String(c.id) === requestedId);
  if (!selected && String(user.company_id || '') !== requestedId) {
    throw new Error('Perusahaan yang dipilih tidak terdaftar untuk pengguna ini.');
  }
  return {
    company_id: requestedId,
    company_code_snapshot: selected?.code || (String(user.company_id || '') === requestedId ? user.company_code || null : null),
    company_name_snapshot: selected?.name || (String(user.company_id || '') === requestedId ? user.company || null : null),
  };
}

function getPrimaryCompanyDepartmentSnapshot(user = {}, body = {}) {
  const selectedContext = resolveRequesterDepartmentContext(user, body);
  const company = resolveSelectedCompany(user, body);

  return {
    ...company,

    department_id: selectedContext.department_id,
    department_name_snapshot: selectedContext.department_name,
    department_class_snapshot: selectedContext.department_class,
    department_code_snapshot: selectedContext.department_code,

    class_department_id: selectedContext.class_department_id,
    class_name_snapshot: selectedContext.class_name,
    class_class_snapshot: selectedContext.class_class,
    class_code_snapshot: selectedContext.class_code,
  };
}

function isUserInHcgaDepartment(user = {}) {
  return getUserDepartmentIds(user).includes(1) ||
    (Array.isArray(user.departments) && user.departments.some((d) =>
      String(d.name || d.department_name || '').trim().toUpperCase() === 'HCGA'));
}

function isUserInItDepartment(user = {}) {
  const directClass = String(user.department_class || user.context_department_class || '').toUpperCase();
  const directName = String(user.department || user.context_department_name || '').toUpperCase();
  const directCode = String(user.department_code || user.context_department_code || '').toUpperCase();

  if (directClass === 'IT' || directName === 'IT' || directCode === 'SIT') {
    return true;
  }

  const departments = Array.isArray(user.departments) ? user.departments : [];

  return departments.some((department) => {
    const departmentClass = String(department.class || department.department_class || department.class_class || '').toUpperCase();
    const departmentName = String(department.name || department.department_name || department.class_name || '').toUpperCase();
    const departmentCode = String(department.code || department.department_code || department.class_code || '').toUpperCase();

    return departmentClass === 'IT' || departmentName === 'IT' || departmentCode === 'SIT';
  });
}

function isManagerLevel(user = {}) {
  const explicitManagerFlag = user.is_manager ?? user.isManager ?? null;

  // Flag positif langsung mengizinkan; flag kosong/false tetap diperiksa terhadap
  // job level dan jabatan agar Asst./Senior Manager tidak keliru diblokir.
  if (['1', 'true', 'yes'].includes(normalizeString(explicitManagerFlag).toLowerCase())) {
    return true;
  }

  if (Number(user.job_level_value || 0) >= 4) {
    return true;
  }

  const roleText = [user.job_position, user.job_level, user.role, user.userRole]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return roleText.includes('manager');
}

function isGeneralProcurement(user = {}) {
  const jobPosition = normalizeString(user.job_position).toUpperCase();
  const jobLevelValue = Number(user.job_level_value || 0);

  return jobPosition === 'GENERAL PROCUREMENT' && jobLevelValue < 4;
}

function userHasCompanyScope(user = {}, companyId) {
  if (!companyId) {
    return false;
  }

  if (String(user.company_id || '') === String(companyId)) {
    return true;
  }

  const companies = Array.isArray(user.companies) ? user.companies : [];

  return companies.some((company) => String(company.id || '') === String(companyId));
}

function userHasDepartmentClassScope(user = {}, departmentId, classDepartmentId = null) {
  const contexts = getUserDepartmentContexts(user);

  return contexts.some((context) => {
    if (Number(context.department_id) !== Number(departmentId)) {
      return false;
    }

    if (!classDepartmentId) {
      return true;
    }

    return Number(context.class_department_id) === Number(classDepartmentId);
  });
}

function userHasDepartmentId(user = {}, departmentId) {
  const ids = getUserDepartmentIds(user);

  return ids.includes(Number(departmentId));
}

function canViewAllRp(user = {}) {
  return isUserInItDepartment(user) || isGeneralProcurement(user);
}

function canViewRpByHeader(user = {}, rp = {}) {
  if (canViewAllRp(user)) {
    return true;
  }

  if (canDirectorApproveDepartment(user, getRequesterApprovalDepartmentId(rp)) ||
      canDirectorApproveDepartment(user, rp.destination_department_id)) {
    return true;
  }

  if (String(rp.requested_by_user_id || '') === String(user.id || '')) {
    return true;
  }

  if (
    isManagerLevel(user) &&
    userHasCompanyScope(user, rp.company_id) &&
    userHasDepartmentClassScope(user, rp.department_id, rp.class_department_id)
  ) {
    return true;
  }

  if (userHasDepartmentId(user, rp.destination_department_id)) {
    return true;
  }

  if (rp.for_department_id && userHasDepartmentId(user, rp.for_department_id)) {
    return true;
  }

  if (isCrossDepartmentRp(rp) && userHasDepartmentId(user, rp.approval_budget_department_id)) {
    return true;
  }

  // Ass. Manager Product melihat RP di alur Convert RP ke FRP (approved / voided procurement).
  if (
    isProductAssistantManager(user) &&
    (rp.status === 'APPROVED' || rp.frp_conversion_status === 'VOIDED')
  ) {
    return true;
  }

  return false;
}

function canEditRp(user = {}, rp = {}) {
  if (rp.status !== 'PENDING_REQUESTER_MANAGER') {
    return false;
  }

  if (isUserInItDepartment(user)) {
    return true;
  }

  return String(rp.requested_by_user_id || '') === String(user.id || '');
}

function isRpCreator(user = {}, rp = {}) {
  return String(rp.requested_by_user_id || '') === String(user.id || '');
}

function isCrossDepartmentRp(rp = {}) {
  const budgetDepartmentId = Number(rp.approval_budget_department_id || 0);

  return Boolean(budgetDepartmentId) && budgetDepartmentId !== Number(rp.department_id || 0);
}

function getRequesterApprovalDepartmentId(rp = {}) {
  if (rp.for_department_id) return Number(rp.for_department_id);
  if (isCrossDepartmentRp(rp)) return Number(rp.approval_budget_department_id);
  return Number(rp.department_id);
}

function canRequesterManagerApprove(user = {}, rp = {}) {
  if (isRpCreator(user, rp)) {
    return false;
  }

  if (canDirectorApproveDepartment(user, getRequesterApprovalDepartmentId(rp))) {
    return true;
  }

  if (!isManagerLevel(user)) {
    return false;
  }

  if (!userHasCompanyScope(user, rp.company_id)) {
    return false;
  }

  // RP dengan "Untuk Divisi" di-approve oleh manager divisi yang dipilih pada form.
  if (rp.for_department_id) {
    return userHasDepartmentId(user, rp.for_department_id);
  }

  // RP lama (tanpa "Untuk Divisi") yang memakai budget department lain di-approve oleh
  // manager department budget, bukan manager department pembuat.
  if (isCrossDepartmentRp(rp)) {
    return userHasDepartmentId(user, rp.approval_budget_department_id);
  }

  return userHasDepartmentClassScope(user, rp.department_id, rp.class_department_id);
}

function canDestinationManagerApprove(user = {}, rp = {}) {
  if (isRpCreator(user, rp)) {
    return false;
  }

  if (canDirectorApproveDepartment(user, rp.destination_department_id)) {
    return true;
  }

  if (!isManagerLevel(user)) {
    return false;
  }

  return (
    userHasCompanyScope(user, rp.company_id) &&
    userHasDepartmentId(user, rp.destination_department_id)
  );
}

async function canDestinationChecker(conn, user = {}, rp = {}) {
  if (isRpCreator(user, rp) || isManagerLevel(user)) {
    return false;
  }

  if (!userHasDepartmentId(user, rp.destination_department_id)) {
    return false;
  }

  const destinationRule = await rpModel.getActiveDestinationDepartmentRule(
    conn,
    rp.destination_department_id
  );

  if (!destinationRule) {
    return false;
  }

  const checkerRule = await rpModel.getActiveCheckerRule(
    conn,
    destinationRule.id,
    user.job_position
  );

  return !!checkerRule;
}

async function attachDestinationCheckerAccess(conn, rows = [], user = {}) {
  const ruleCache = new Map();

  const resolveChecker = async (rp) => {
    if (rp?.status !== 'PENDING_DESTINATION_CHECKER') {
      return false;
    }

    if (
      isRpCreator(user, rp) ||
      isManagerLevel(user) ||
      !userHasDepartmentId(user, rp.destination_department_id)
    ) {
      return false;
    }

    const cacheKey = String(rp.destination_department_id);

    if (!ruleCache.has(cacheKey)) {
      ruleCache.set(
        cacheKey,
        (async () => {
          const destinationRule = await rpModel.getActiveDestinationDepartmentRule(
            conn,
            rp.destination_department_id
          );

          if (!destinationRule) {
            return false;
          }

          const checkerRule = await rpModel.getActiveCheckerRule(
            conn,
            destinationRule.id,
            user.job_position
          );

          return !!checkerRule;
        })()
      );
    }

    return ruleCache.get(cacheKey);
  };

  return Promise.all(
    rows.map(async (rp) => ({
      ...rp,
      can_destination_check: await resolveChecker(rp),
    }))
  );
}

async function getRpRevertTransition(conn, user = {}, rp = {}) {
  if (rp.status === 'PENDING_DESTINATION_CHECKER') {
    if (!canRequesterManagerApprove(user, rp)) {
      return null;
    }

    return {
      fromStatus: 'PENDING_DESTINATION_CHECKER',
      toStatus: 'PENDING_REQUESTER_MANAGER',
      modelMethod: 'updateRpRevertedToRequesterManager',
    };
  }

  if (rp.status === 'PENDING_DESTINATION_MANAGER') {
    if (!canDestinationManagerApprove(user, rp) && !isUserInItDepartment(user)) {
      return null;
    }

    if (rp.flow_type === 'SHORT') {
      return null;
    }

    return {
      fromStatus: 'PENDING_DESTINATION_MANAGER',
      toStatus: 'PENDING_DESTINATION_CHECKER',
      modelMethod: 'updateRpRevertedToDestinationChecker',
    };
  }

  if (rp.status === 'APPROVED') {
    const approvalLogs = await rpModel.getRpApprovalLogs(conn, rp.id);
    const lastApprovedLog = approvalLogs.findLast((log) => log.to_status === 'APPROVED');

    // RP divisi pemroses Product yang langsung APPROVED oleh manager pemohon: revert kembali
    // ke tahap manager pemohon (tidak ada tahap destination yang bisa dituju).
    if (lastApprovedLog?.action === 'REQUESTER_MANAGER_APPROVE') {
      if (
        !canRequesterManagerApprove(user, rp) &&
        !canDestinationManagerApprove(user, rp) &&
        !isUserInItDepartment(user)
      ) {
        return null;
      }

      return {
        fromStatus: 'APPROVED',
        toStatus: 'PENDING_REQUESTER_MANAGER',
        modelMethod: 'updateRpRevertedToRequesterManager',
      };
    }

    if (!canDestinationManagerApprove(user, rp) && !isUserInItDepartment(user)) {
      return null;
    }

    const lastApproval = approvalLogs.findLast((log) => log.action === 'DESTINATION_MANAGER_APPROVE');

    if (lastApproval?.from_status === 'PENDING_DESTINATION_CHECKER') {
      return {
        fromStatus: 'APPROVED',
        toStatus: 'PENDING_DESTINATION_CHECKER',
        modelMethod: 'updateRpRevertedToDestinationChecker',
      };
    }

    return {
      fromStatus: 'APPROVED',
      toStatus: 'PENDING_DESTINATION_MANAGER',
      modelMethod: 'updateRpRevertedToDestinationManager',
    };
  }

  return null;
}

function buildActorLogPayload(user = {}) {
  return {
    actor_user_id: user.id,
    actor_username: user.username || null,
    actor_name: user.name,
    actor_job_position: user.job_position || null,
    actor_job_level_name: user.job_level || null,
    actor_job_level_value: user.job_level_value ?? null,
    actor_company_id: user.company_id || null,
    actor_company_name_snapshot: user.company || null,
    actor_department_id: user.context_department_id || user.department_id || null,
    actor_department_name_snapshot: user.context_department_name || user.department || null,
    actor_class_department_id: user.class_department_id || user.context_department_id || user.department_id || null,
    actor_class_name_snapshot: user.class_name || user.context_department_name || user.department || null,
  };
}

function buildChangedByPayload(user = {}) {
  return {
    changed_by_user_id: user.id || null,
    changed_by_username: user.username || null,
    changed_by_name: user.name || null,
    changed_by_job_position: user.job_position || null,
    changed_by_job_level_name: user.job_level || null,
    changed_by_job_level_value: user.job_level_value ?? null,
  };
}

function buildListAccessQuery(user = {}) {
  const departmentIds = getUserDepartmentIds(user);
  const departmentContexts = getUserDepartmentContexts(user);

  return {
    canViewAll: canViewAllRp(user),
    userId: user.id || null,
    managerCompanyIds: isManagerLevel(user) ? getUserCompanyIds(user) : [],
    managerDepartmentContexts: isManagerLevel(user) ? departmentContexts : [],
    destinationDepartmentIds: departmentIds,
    forDepartmentIds: departmentIds,
    budgetDepartmentIds: departmentIds,
    canViewFrpConversion: isProductAssistantManager(user),
    directorRole: directorRole(user),
  };
}

function validateItems(bodyItems = []) {
  if (!Array.isArray(bodyItems) || bodyItems.length === 0) {
    throw new Error('Item RP wajib diisi.');
  }

  bodyItems.forEach((item, index) => {
    assertRequired(item.budget_id, `Budget is required on item ${index + 1}`);

    const quantity = normalizeNumber(item.quantity, 0);
    const unitPrice = normalizeNumber(item.unit_price, 0);
    const amount = normalizeNumber(item.amount, unitPrice);

    if (quantity <= 0) {
      throw new Error(`Jumlah pada item ${index + 1} harus lebih dari 0.`);
    }

    if (unitPrice <= 0) {
      throw new Error(`Estimasi value pada item ${index + 1} harus lebih dari 0.`);
    }

    if (amount <= 0) {
      throw new Error(`Nominal pada item ${index + 1} harus lebih dari 0.`);
    }
  });
}

// Tanggal RP harus berupa tanggal kalender valid berformat YYYY-MM-DD (tanpa jam/zona waktu),
// agar yang tersimpan di kolom DATE sama persis dengan yang dipilih user.
function assertDateOnly(value, message) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? '').trim());

  if (!match) {
    throw new Error(message);
  }

  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error(message);
  }
}

function parseDateOnly(value) {
  const [year, month, day] = String(value).trim().split('-').map(Number);

  return new Date(year, month - 1, day);
}

function validateCreatePayload(body = {}) {
  assertRequired(body.date_required, 'Date required is required');
  assertDateOnly(body.date_required, 'Tanggal RP tidak valid. Gunakan format YYYY-MM-DD.');
  assertRequired(body.destination_department_id, 'Destination department is required');
  assertRequired(body.payment_category_id, 'Payment category is required');

  validateItems(body.items);
}

function validateUpdatePayload(body = {}) {
  validateCreatePayload(body);
}

function buildVendorInputSnapshot(body = {}, resolvedVendor = null) {
  if (resolvedVendor) {
    return {
      vendor_source: 'MASTER',
      vendor_id: resolvedVendor.vendor_id,
      vendor_name_snapshot: resolvedVendor.vendor_name_snapshot,
    };
  }

  return {
    vendor_source: 'MANUAL',
    vendor_id: null,
    vendor_name_snapshot: normalizeString(body.vendor_name),
  };
}

async function resolveRpVendorSnapshot(conn, body = {}, companyId = null) {
  if (!body.vendor_id) {
    return buildVendorInputSnapshot(body, null);
  }

  const vendorSnapshot = await resolveVendorSnapshot(conn, body.vendor_id, companyId);

  return buildVendorInputSnapshot(body, vendorSnapshot);
}

async function resolvePaymentCategorySnapshot(conn, paymentCategoryId) {
  const category = await rpModel.getActivePaymentCategory(conn, paymentCategoryId);

  if (!category) {
    throw new Error('Kategori pembayaran RP tidak ditemukan atau tidak aktif.');
  }

  return {
    payment_category_id: category.id,
    payment_category_code_snapshot: category.code,
    payment_category_name_snapshot: category.name,
  };
}

// Aturan Divisi Pemroses: bila "Untuk Divisi" (target budget, hanya bisa beda lewat aturan
// CROSS_BUDGET) berbeda dari divisi pembuat RP, Divisi Pemroses hanya boleh divisi pembuat.
// Contoh: pembuat IT dengan target GOSAVE E-COM hanya boleh diproses IT.
function assertProcessDepartmentRule(headerSnapshot = {}, destinationSnapshot = {}) {
  const requesterDepartmentId = Number(headerSnapshot.department_id);
  const targetDepartmentId = Number(headerSnapshot.target_department_id);

  if (!requesterDepartmentId || !targetDepartmentId || requesterDepartmentId === targetDepartmentId) {
    return;
  }

  if (Number(destinationSnapshot.destination_department_id) !== requesterDepartmentId) {
    const requesterName =
      headerSnapshot.department_code_snapshot ||
      headerSnapshot.department_name_snapshot ||
      `#${requesterDepartmentId}`;

    throw new Error(
      `Divisi pemroses hanya boleh divisi pembuat (${requesterName}) untuk RP dengan Untuk Divisi lain.`
    );
  }
}

async function resolveDestinationDepartmentSnapshot(conn, destinationDepartmentId) {
  const destination = await rpModel.getActiveDestinationDepartmentRule(
    conn,
    destinationDepartmentId
  );

  if (!destination) {
    throw new Error('Divisi pemroses RP tidak aktif atau tidak diizinkan.');
  }

  return {
    destination_department_rule_id: destination.id,
    destination_department_id: destination.department_id,
    destination_department_name_snapshot: destination.department_name_snapshot,
    destination_department_class_snapshot: destination.department_class_snapshot,
    destination_department_code_snapshot: destination.department_code_snapshot,
    is_short_flow_allowed: Number(destination.is_short_flow_allowed) === 1,
  };
}

function pickDirectoryValue(source, keys, fallback = null) {
  const key = keys.find((k) => source?.[k] !== undefined && source?.[k] !== null && source?.[k] !== '');

  return key ? source[key] : fallback;
}

function getDirectoryRows(response) {
  const body = response?.data;

  for (const candidate of [body, body?.data, body?.data?.data, body?.rows, body?.data?.rows]) {
    if (Array.isArray(candidate)) {
      return candidate;
    }
  }

  return [];
}

function truncateSnapshot(value, max) {
  const text = normalizeString(value);

  return text ? text.slice(0, max) : null;
}

const EMPTY_FOR_DEPARTMENT_SNAPSHOT = {
  for_department_id: null,
  for_department_name_snapshot: null,
  for_department_class_snapshot: null,
  for_department_code_snapshot: null,
  for_class_department_id: null,
  for_class_name_snapshot: null,
  for_class_class_snapshot: null,
  for_class_code_snapshot: null,
};

function buildForDepartmentSnapshotFromExistingRp(rp = {}) {
  return Object.keys(EMPTY_FOR_DEPARTMENT_SNAPSHOT).reduce((snapshot, key) => {
    snapshot[key] = rp[key] ?? null;
    return snapshot;
  }, {});
}

// "Untuk Divisi" + class diambil dari direktori department PilarGroup. Manager divisi ini
// yang menyetujui tahap PENDING_REQUESTER_MANAGER. Tanpa for_department_id -> null (aturan lama).
async function resolveForDepartmentSnapshot(body = {}, req = null) {
  if (!body.for_department_id) {
    return null;
  }

  const forDepartmentId = String(body.for_department_id).trim();
  const forClassDepartmentId = String(body.for_class_department_id || forDepartmentId).trim();

  let departments;

  try {
    const response = await fetchDirectoryResource('departments', { token: req?.token });
    departments = getDirectoryRows(response);
  } catch (error) {
    throw new Error(`Gagal memuat department dari direktori PilarGroup: ${error.message}`);
  }

  const findDepartment = (id) =>
    departments.find((row) => String(pickDirectoryValue(row, ['id', 'department_id', 'uuid'])) === id);

  const department = findDepartment(forDepartmentId);

  if (!department) {
    throw new Error('Untuk Divisi tidak ditemukan di direktori department.');
  }

  const classDepartment = findDepartment(forClassDepartmentId);

  if (!classDepartment) {
    throw new Error('Class untuk divisi tidak ditemukan di direktori department.');
  }

  const departmentName = pickDirectoryValue(department, ['name', 'department_name', 'label']);
  const className = pickDirectoryValue(
    classDepartment,
    ['class', 'department_class', 'class_name', 'name', 'department_name']
  );

  return {
    for_department_id: Number(forDepartmentId),
    for_department_name_snapshot: truncateSnapshot(departmentName, 100),
    for_department_class_snapshot: truncateSnapshot(
      pickDirectoryValue(department, ['class_name', 'department_class', 'class'], departmentName),
      100
    ),
    for_department_code_snapshot: truncateSnapshot(
      pickDirectoryValue(department, ['code', 'department_code']),
      10
    ),
    for_class_department_id: Number(forClassDepartmentId),
    for_class_name_snapshot: truncateSnapshot(className, 100),
    for_class_class_snapshot: truncateSnapshot(className, 100),
    for_class_code_snapshot: truncateSnapshot(
      pickDirectoryValue(classDepartment, ['code', 'department_code']),
      10
    ),
  };
}

async function buildRpItems(conn, bodyItems = [], context = {}) {
  const items = [];
  // "Untuk Divisi" dengan aturan CROSS_BUDGET (master Budget Access, modul RP) boleh memakai
  // anggaran departemen lain selama masih dalam perusahaan yang dipilih. Departemen pembuat
  // tidak menentukan akses ini (mis. user IT yang membuat RP untuk divisi non-cross tetap
  // memakai anggaran divisi tersebut). RP lama tanpa "Untuk Divisi" memakai departemen pembuat.
  const canUseCrossBudget = await hasCrossBudgetAccess(
    conn,
    'RP',
    context.for_department_id || context.department_id
  );

  for (const item of bodyItems) {
    const quantity = normalizeNumber(item.quantity, 0);
    const unitPrice = normalizeNumber(item.unit_price, 0);
    const amount = normalizeNumber(item.amount, unitPrice);

    const budget = await getBudgetForUpdate(conn, item.budget_id);

    if (!budget) {
      throw new Error('Anggaran tidak ditemukan.');
    }

    if (context.target_department_id && context.target_class_department_id) {
      TargetBudget.assertBudgetMatchesTarget(budget, {
        company_id: context.company_id,
        department_id: context.target_department_id,
        class_department_id: context.target_class_department_id,
      });
    } else if (String(budget.company_id) !== String(context.company_id)) {
      throw new Error('Perusahaan pada anggaran RP harus sama dengan perusahaan yang dipilih.');
    }
    // Tahun Tanggal RP harus sama dengan period_year budget (bulan tidak dicek).
    if (context.period_date) {
      await assertBudgetAvailableInPeriod(conn, budget, context.period_date);
    }
    if (context.target_department_id && context.target_class_department_id) {
      // Strict target scope already checked above.
    } else if (canUseCrossBudget) {
      // Lintas departemen diizinkan.
    } else if (context.for_department_id) {
      // Budget mengikuti "Untuk Divisi" (department + class) yang dipilih.
      const forClassDepartmentId = context.for_class_department_id || context.for_department_id;

      if (Number(budget.department_id) !== Number(context.for_department_id) ||
          Number(budget.class_department_id) !== Number(forClassDepartmentId)) {
        throw new Error('Anggaran RP harus milik divisi/class pada "Untuk Divisi".');
      }
    } else if (context.destinationBudget) {
      if (Number(budget.department_id) !== Number(context.destination_department_id)) {
        throw new Error('Anggaran RP harus milik divisi pemroses (departemen tujuan).');
      }
    } else if (Number(budget.department_id) !== Number(context.department_id) ||
               Number(budget.class_department_id) !== Number(context.class_department_id)) {
      throw new Error('Anggaran RP harus milik departemen/kelas yang dipilih.');
    }

    const remainingBefore = Number(budget.budget_remaining || 0);
    const remainingAfter = remainingBefore - amount;

    items.push({
      id: item.id || randomUUID(),
      rp_request_item_id: item.rp_request_item_id || item.id || null,

      budget_id: budget.id,
      budget_code_snapshot: budget.budget_code,
      budget_project_name_snapshot: budget.project_name,
      budget_type_code_snapshot: budget.budget_type_code,
      budget_type_name_snapshot: budget.budget_type_name,

      budget_department_id: budget.department_id,
      budget_department_name_snapshot: budget.department_name_snapshot,
      budget_department_class_snapshot: budget.department_class_snapshot,
      budget_department_code_snapshot: budget.department_code_snapshot,

      budget_class_department_id: budget.class_department_id,
      budget_class_name_snapshot: budget.class_name_snapshot,
      budget_class_class_snapshot: budget.class_class_snapshot,
      budget_class_code_snapshot: budget.class_code_snapshot,

      memo: normalizeString(item.memo),
      purchase_link: normalizeString(item.purchase_link),
      quantity,
      unit_price: unitPrice,
      amount,
      budget_remaining_before: remainingBefore,
      budget_remaining_after: remainingAfter,
    });
  }

  return items;
}

function getDocumentNumberDepartmentFromItems(items = []) {
  if (!items.length) {
    throw new Error('Item RP wajib diisi.');
  }

  const firstItem = items[0];

  if (!firstItem.budget_department_id) {
    throw new Error('Departemen anggaran wajib ada untuk nomor dokumen.');
  }

  if (!firstItem.budget_department_code_snapshot) {
    throw new Error('Kode departemen anggaran wajib ada untuk nomor dokumen.');
  }

  const budgetDepartmentId = Number(firstItem.budget_department_id);

  const hasDifferentBudgetDepartment = items.some((item) => {
    return Number(item.budget_department_id) !== budgetDepartmentId;
  });

  if (hasDifferentBudgetDepartment) {
    throw new Error('Semua item RP harus menggunakan anggaran dari departemen yang sama.');
  }

  return {
    departmentId: firstItem.budget_department_id,
    departmentCode: firstItem.budget_department_code_snapshot,
  };
}

async function getBudgetDepartmentFromExistingItems(conn, items = []) {
  if (!items.length) {
    throw new Error('Item RP yang ada tidak ditemukan.');
  }

  const firstItem = items[0];
  const firstBudget = await getBudgetForUpdate(conn, firstItem.budget_id);

  if (!firstBudget) {
    throw new Error('Anggaran sebelumnya tidak ditemukan.');
  }

  return {
    departmentId: Number(firstBudget.department_id),
    departmentCode: firstBudget.department_code_snapshot,
  };
}

function assertBudgetDepartmentNotChanged(oldDepartment, newDepartment) {
  if (Number(oldDepartment.departmentId) !== Number(newDepartment.departmentId)) {
    throw new Error(
      `Departemen anggaran pada RP yang sudah ada tidak dapat diubah. Departemen saat ini adalah ${oldDepartment.departmentCode}.`
    );
  }
}

function sumTotalAmount(items = []) {
  return items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
}

function buildHeaderSnapshotFromExistingRp(rp = {}) {
  return {
    company_id: rp.company_id,
    company_code_snapshot: rp.company_code_snapshot,
    company_name_snapshot: rp.company_name_snapshot,

    department_id: rp.department_id,
    department_name_snapshot: rp.department_name_snapshot,
    department_class_snapshot: rp.department_class_snapshot,
    department_code_snapshot: rp.department_code_snapshot,

    class_department_id: rp.class_department_id,
    class_name_snapshot: rp.class_name_snapshot,
    class_class_snapshot: rp.class_class_snapshot,
    class_code_snapshot: rp.class_code_snapshot,
    ...(TargetBudget.savedTarget(rp) ? TargetBudget.targetFields(TargetBudget.savedTarget(rp)) : {}),
  };
}

function buildItemSnapshot(item = {}) {
  return {
    budget_id: item.budget_id,
    budget_code_snapshot: item.budget_code_snapshot,
    memo: item.memo,
    purchase_link: item.purchase_link,
    quantity: Number(item.quantity || 0),
    unit_price: Number(item.unit_price || 0),
    amount: Number(item.amount || 0),
  };
}

function buildHeaderHistorySnapshot(header = {}) {
  return {
    vendor_source: header.vendor_source,
    vendor_id: header.vendor_id,
    vendor_name_snapshot: header.vendor_name_snapshot,
    description: header.description,
  };
}

function hasHeaderChange(oldHeader = {}, newHeader = {}) {
  return JSON.stringify(oldHeader) !== JSON.stringify(newHeader);
}

function hasItemChange(oldItem = {}, newItem = {}) {
  return JSON.stringify(buildItemSnapshot(oldItem)) !== JSON.stringify(buildItemSnapshot(newItem));
}

function resolveCheckerDeletedItemIds(existingItems = [], deletedItemIds = []) {
  if (deletedItemIds === undefined || deletedItemIds === null) {
    return [];
  }

  if (!Array.isArray(deletedItemIds)) {
    throw new Error('deleted_item_ids harus berupa array.');
  }

  const existingIds = new Set(existingItems.map((item) => String(item.id)));
  const normalizedIds = [...new Set(deletedItemIds.map((itemId) => String(itemId ?? '').trim()))];

  normalizedIds.forEach((itemId) => {
    if (!itemId || !existingIds.has(itemId)) {
      throw new Error('Item RP yang dihapus bukan bagian dari RP ini.');
    }
  });

  return normalizedIds;
}

function assertCheckerItemsMatchExisting(existingItems = [], incomingItems = []) {
  if (!Array.isArray(incomingItems) || !incomingItems.length) {
    return;
  }

  const existingIds = new Set(existingItems.map((item) => String(item.id)));

  incomingItems.forEach((item, index) => {
    const itemId = String(item.rp_request_item_id || item.id || '');

    if (!itemId) {
      throw new Error(`ID item RP wajib diisi pada item checker ${index + 1}.`);
    }

    if (!existingIds.has(itemId)) {
      throw new Error(`Item checker ${index + 1} bukan bagian dari RP ini.`);
    }
  });

  const incomingIds = incomingItems.map((item) => String(item.rp_request_item_id || item.id));
  const uniqueIncomingIds = new Set(incomingIds);

  if (incomingIds.length !== uniqueIncomingIds.size) {
    throw new Error('Terdapat ID item RP yang duplikat pada item checker.');
  }
}

function mapCheckerItems(existingItems = [], incomingItems = []) {
  const incomingMap = new Map();

  if (Array.isArray(incomingItems)) {
    incomingItems.forEach((item) => {
      const itemId = String(item.rp_request_item_id || item.id || '');

      if (itemId) {
        incomingMap.set(itemId, item);
      }
    });
  }

  return existingItems.map((existingItem) => {
    const incomingItem = incomingMap.get(String(existingItem.id)) || null;

    if (!incomingItem) {
      return {
        rp_request_item_id: existingItem.id,
        budget_id: existingItem.budget_id,
        memo: normalizeString(existingItem.memo),
        purchase_link: normalizeString(existingItem.purchase_link),
        quantity: Number(existingItem.quantity || 0),
        unit_price: Number(existingItem.unit_price || 0),
        amount: Number(existingItem.amount || 0),
      };
    }

    const quantity = incomingItem.quantity !== undefined
      ? normalizeNumber(incomingItem.quantity, 0)
      : Number(existingItem.quantity || 0);

    const unitPrice = incomingItem.unit_price !== undefined
      ? normalizeNumber(incomingItem.unit_price, 0)
      : Number(existingItem.unit_price || 0);

    const amount = incomingItem.amount !== undefined
      ? normalizeNumber(incomingItem.amount, 0)
      : Number(existingItem.amount || 0);

    return {
      rp_request_item_id: existingItem.id,
      budget_id: existingItem.budget_id,
      memo: incomingItem.memo !== undefined
        ? normalizeString(incomingItem.memo)
        : normalizeString(existingItem.memo),
      purchase_link: incomingItem.purchase_link !== undefined
        ? normalizeString(incomingItem.purchase_link)
        : normalizeString(existingItem.purchase_link),
      quantity,
      unit_price: unitPrice,
      amount,
    };
  });
}

async function releaseReservedBudgets(conn, rp = {}, items = [], user = {}, notesPrefix = 'Release budget') {
  for (const item of items) {
    await releaseBudget(conn, {
      budgetId: item.budget_id,
      amount: Number(item.amount || 0),
      sourceModule: 'RP',
      sourceHeaderId: rp.id,
      sourceItemId: item.id,
      user,
      notes: `${notesPrefix} for ${rp.rp_number}`,
    });
  }
}

async function reserveItemsBudget(conn, rpId, rpNumber, items = [], headerSnapshot = {}, user = {}, userDepartmentContexts = [], notesPrefix = 'Reserve budget') {
  for (const item of items) {
    await reserveBudget(conn, {
      budgetId: item.budget_id,
      amount: item.amount,
      sourceModule: 'RP',
      sourceHeaderId: rpId,
      sourceItemId: item.id,
      header: { ...headerSnapshot,
        department_id: item.budget_department_id,
        class_department_id: item.budget_class_department_id },
      user,
      userDepartmentContexts,
      notes: `${notesPrefix} for ${rpNumber}`,
    });
  }
}

function validateCreateFrpFromRpPayload(body = {}) {
  assertRequired(body.vendor_id, 'Vendor is required');
  assertRequired(body.payment_method_id, 'Payment method is required');
  assertRequired(body.payment_date, 'Payment date is required');

  if (body.items !== undefined && !Array.isArray(body.items)) {
    throw new Error('Item harus berupa array.');
  }

  const items = Array.isArray(body.items) ? body.items : [];

  if (Array.isArray(body.items) && items.length === 0) {
    throw new Error('Minimal satu item FRP wajib diisi.');
  }

  items.forEach((item, index) => {
    const itemId = normalizeString(item.rp_request_item_id || item.id);

    // Item tambahan (bukan dari RP) wajib memilih anggaran dan nominal sendiri.
    if (!itemId) {
      assertRequired(item.budget_id, `Anggaran wajib dipilih pada item FRP ${index + 1}.`);

      const quantity = normalizeNumber(item.quantity, 0);
      const unitPrice = normalizeNumber(item.unit_price, 0);

      if (quantity <= 0) {
        throw new Error(`Qty pada item FRP ${index + 1} harus lebih dari 0.`);
      }

      if (unitPrice <= 0) {
        throw new Error(`Estimasi value pada item FRP ${index + 1} harus lebih dari 0.`);
      }

      return;
    }

    if (item.frp_amount !== undefined && item.frp_amount !== null && item.frp_amount !== '') {
      const frpAmount = normalizeNumber(item.frp_amount, 0);

      if (frpAmount <= 0) {
        throw new Error(`Nominal FRP pada item ${index + 1} harus lebih dari 0.`);
      }
    }
  });
}

function validateProcurementVoidPayload(body = {}) {
  const reason = normalizeString(body.reason || body.notes);

  if (!reason) {
    throw new Error('Alasan pembatalan (void) oleh procurement wajib diisi.');
  }

  return reason;
}

function assertGeneralProcurementUser(user = {}) {
  if (!isGeneralProcurement(user)) {
    throw new Error('Hanya General Procurement yang dapat melakukan aksi ini.');
  }
}

function buildRpHeaderSnapshotForBudget(rp = {}) {
  return {
    company_id: rp.company_id,
    company_code_snapshot: rp.company_code_snapshot,
    company_name_snapshot: rp.company_name_snapshot,
    department_id: rp.department_id,
    department_name_snapshot: rp.department_name_snapshot,
    department_class_snapshot: rp.department_class_snapshot,
    department_code_snapshot: rp.department_code_snapshot,
    class_department_id: rp.class_department_id,
    class_name_snapshot: rp.class_name_snapshot,
    class_class_snapshot: rp.class_class_snapshot,
    class_code_snapshot: rp.class_code_snapshot,
  };
}

/**
 * Susun item FRP dari RP.
 * - Tanpa `incomingItems`: semua item RP dipakai apa adanya (perilaku lama).
 * - Dengan `incomingItems`: hanya item RP yang dikirim yang dipakai (item RP yang tidak
 *   dikirim = dikurangi), ditambah item baru (tanpa rp_request_item_id) dengan anggaran sendiri.
 *   Anggaran item baru wajib satu perusahaan dengan RP dan satu departemen anggaran dengan
 *   item RP, karena nomor FRP dan validasi approval bergantung pada departemen tersebut.
 */
async function buildFrpItemsFromRp(conn, rp = {}, rpItems = [], incomingItems = []) {
  const hasIncomingItems = Array.isArray(incomingItems) && incomingItems.length > 0;

  if (!hasIncomingItems) {
    return rpItems.map((rpItem) => buildFrpItemFromRpItem(rpItem, null));
  }

  const rpItemMap = new Map(rpItems.map((item) => [String(item.id), item]));
  const usedRpItemIds = new Set();
  const budgetDepartmentId = rpItems[0]?.budget_department_id;
  const frpItems = [];

  for (const incomingItem of incomingItems) {
    const itemId = normalizeString(incomingItem.rp_request_item_id || incomingItem.id);

    if (itemId) {
      const rpItem = rpItemMap.get(String(itemId));

      if (!rpItem) {
        throw new Error('Satu atau lebih item FRP bukan bagian dari RP ini.');
      }

      if (usedRpItemIds.has(String(itemId))) {
        throw new Error('Item RP yang sama tidak boleh dipakai lebih dari sekali.');
      }

      usedRpItemIds.add(String(itemId));
      frpItems.push(buildFrpItemFromRpItem(rpItem, incomingItem));
      continue;
    }

    frpItems.push(
      await buildAdditionalFrpItemFromRp(conn, rp, budgetDepartmentId, incomingItem)
    );
  }

  if (!frpItems.length) {
    throw new Error('Minimal satu item FRP wajib diisi.');
  }

  return frpItems;
}

async function buildAdditionalFrpItemFromRp(conn, rp = {}, budgetDepartmentId, item = {}) {
  const budget = await getBudgetForUpdate(conn, item.budget_id);

  if (!budget) {
    throw new Error('Anggaran tidak ditemukan.');
  }

  if (Number(budget.is_active) !== 1) {
    throw new Error(`Anggaran ${budget.budget_code} tidak aktif.`);
  }

  if (String(budget.company_id) !== String(rp.company_id)) {
    throw new Error(`Anggaran ${budget.budget_code} harus berasal dari perusahaan RP.`);
  }

  if (budgetDepartmentId && Number(budget.department_id) !== Number(budgetDepartmentId)) {
    throw new Error(
      `Anggaran ${budget.budget_code} harus dari departemen anggaran yang sama dengan item RP.`
    );
  }

  const quantity = normalizeNumber(item.quantity, 0);
  const unitPrice = normalizeNumber(item.unit_price, 0);
  // Estimasi value = nominal item; tidak dikalikan jumlah.
  const amount = unitPrice;

  if (amount <= 0) {
    throw new Error('Nominal item FRP tambahan harus lebih dari 0.');
  }

  const remainingBefore = Number(budget.budget_remaining || 0);

  return {
    id: randomUUID(),
    source_rp_request_item_id: null,
    is_amount_overridden: 0,
    original_rp_amount: null,
    budget_id: budget.id,
    budget_code_snapshot: budget.budget_code,
    budget_project_name_snapshot: budget.project_name,
    budget_type_code_snapshot: budget.budget_type_code,
    budget_type_name_snapshot: budget.budget_type_name,
    memo: normalizeString(item.memo),
    currency_code: 'IDR',
    exchange_rate: 1,
    quantity,
    unit_price: unitPrice,
    amount,
    amount_original: amount,
    amount_idr: amount,
    budget_remaining_before: remainingBefore,
    budget_remaining_after: remainingBefore - amount,
  };
}

function buildFrpItemFromRpItem(rpItem = {}, incomingItem = null) {
  const originalAmount = Number(rpItem.amount || 0);
  const hasOverride = !!(
    incomingItem &&
    incomingItem.frp_amount !== undefined &&
    incomingItem.frp_amount !== null &&
    incomingItem.frp_amount !== ''
  );
  const finalAmount = hasOverride
    ? normalizeNumber(incomingItem.frp_amount, 0)
    : originalAmount;

  if (finalAmount <= 0) {
    throw new Error('Nominal akhir FRP harus lebih dari 0.');
  }

  return {
    id: randomUUID(),
    source_rp_request_item_id: rpItem.id,
    is_amount_overridden: hasOverride ? 1 : 0,
    original_rp_amount: originalAmount,
    budget_id: rpItem.budget_id,
    budget_code_snapshot: rpItem.budget_code_snapshot,
    budget_project_name_snapshot: rpItem.budget_project_name_snapshot,
    budget_type_code_snapshot: rpItem.budget_type_code_snapshot,
    budget_type_name_snapshot: rpItem.budget_type_name_snapshot,
    memo: normalizeString(rpItem.memo),
    currency_code: 'IDR',
    exchange_rate: 1,
    quantity: Number(rpItem.quantity || 1),
    unit_price: finalAmount,
    amount: finalAmount,
    amount_original: finalAmount,
    amount_idr: finalAmount,
    budget_remaining_before: Number(rpItem.budget_remaining_before || 0),
    budget_remaining_after: Number(rpItem.budget_remaining_after || 0),
  };
}

function getFrpDocumentNumberDepartmentFromRpItems(items = []) {
  if (!items.length) {
    throw new Error('Item RP wajib diisi.');
  }

  const firstItem = items[0];

  if (!firstItem.budget_department_id || !firstItem.budget_department_code_snapshot) {
    throw new Error('Data departemen anggaran wajib ada untuk nomor FRP.');
  }

  const budgetDepartmentId = Number(firstItem.budget_department_id);
  const hasDifferentBudgetDepartment = items.some((item) => {
    return Number(item.budget_department_id) !== budgetDepartmentId;
  });

  if (hasDifferentBudgetDepartment) {
    throw new Error('Semua item RP harus menggunakan anggaran dari departemen yang sama.');
  }

  return {
    departmentId: firstItem.budget_department_id,
    departmentCode: firstItem.budget_department_code_snapshot,
  };
}

async function releaseRpReservedBudgetsForConversion(conn, rp = {}, rpItems = [], user = {}) {
  for (const item of rpItems) {
    await releaseBudget(conn, {
      budgetId: item.budget_id,
      amount: Number(item.amount || 0),
      sourceModule: 'RP',
      sourceHeaderId: rp.id,
      sourceItemId: item.id,
      user,
      notes: `Release RP reserved budget for FRP conversion ${rp.rp_number}`,
    });
  }
}

async function reserveAndFinalizeFrpBudgetsFromRp(conn, frp = {}, frpItems = [], headerSnapshot = {}, user = {}) {
  for (const item of frpItems) {
    await reserveBudget(conn, {
      budgetId: item.budget_id,
      amount: Number(item.amount_idr || item.amount || 0),
      sourceModule: 'FRP',
      sourceHeaderId: frp.id,
      sourceItemId: item.id,
      header: headerSnapshot,
      user,
      userDepartmentContexts: [],
      notes: `Reserve FRP budget from RP ${frp.frp_number}`,
    });

    await finalizeBudget(conn, {
      budgetId: item.budget_id,
      amount: Number(item.amount_idr || item.amount || 0),
      sourceModule: 'FRP',
      sourceHeaderId: frp.id,
      sourceItemId: item.id,
      user,
      notes: `Finalize FRP budget from RP ${frp.frp_number}`,
    });
  }
}

async function listRp(query = {}, user = {}) {
  const conn = await rpModel.db.getConnection();

  try {
    const finalQuery = {
      ...query,
      __access: buildListAccessQuery(user),
    };

    const result = await rpModel.listRpRequests(conn, finalQuery);
    const rows = await attachDestinationCheckerAccess(conn, result.rows || [], user);

    return {
      data: rows,
      meta: result.meta,
    };
  } finally {
    conn.release();
  }
}

async function getRpDetail(id, user = {}) {
  const conn = await rpModel.db.getConnection();

  try {
    const detail = await rpModel.getRpDetail(conn, id);

    if (!detail) {
      return null;
    }

    if (!canViewRpByHeader(user, detail)) {
      throw new Error('Anda tidak memiliki akses ke RP ini.');
    }

    return {
      ...detail,
      can_destination_check:
        detail.status === 'PENDING_DESTINATION_CHECKER' &&
        (await canDestinationChecker(conn, user, detail)),
    };
  } finally {
    conn.release();
  }
}

async function createRp(body = {}, user = {}, req = null) {
  validateCreatePayload(body);

  // Panggilan ke direktori dilakukan sebelum transaksi DB dibuka.
  const forDepartmentSnapshot =
    (await resolveForDepartmentSnapshot(body, req)) || EMPTY_FOR_DEPARTMENT_SNAPSHOT;

  const conn = await rpModel.db.getConnection();

  try {
    await conn.beginTransaction();

    const userSnapshot = buildUserSnapshot(user);
    const headerSnapshot = getPrimaryCompanyDepartmentSnapshot(user, body);
    const selectedTarget = await TargetBudget.resolveTarget(conn, 'RP', headerSnapshot, body);
    Object.assign(headerSnapshot, TargetBudget.targetFields(selectedTarget));
    const userDepartmentContexts = getUserDepartmentContexts(user);

    if (!headerSnapshot.company_id) {
      throw new Error('Perusahaan wajib diisi.');
    }

    if (!headerSnapshot.department_id || !headerSnapshot.class_department_id) {
      throw new Error('Departemen dan kelas departemen wajib diisi.');
    }

    const destinationSnapshot = await resolveDestinationDepartmentSnapshot(
      conn,
      body.destination_department_id
    );

    const paymentCategorySnapshot = await resolvePaymentCategorySnapshot(
      conn,
      body.payment_category_id
    );

    assertProcessDepartmentRule(headerSnapshot, destinationSnapshot);

    const vendorSnapshot = await resolveRpVendorSnapshot(conn, body, headerSnapshot.company_id);
    const items = await buildRpItems(conn, body.items, {
      ...headerSnapshot,
      for_department_id: forDepartmentSnapshot.for_department_id,
      for_class_department_id: forDepartmentSnapshot.for_class_department_id,
      destinationBudget: [1, 8].includes(Number(headerSnapshot.department_id)),
      destination_department_id: destinationSnapshot.destination_department_id,
      period_date: String(body.date_required).trim(),
    });
    const documentNumberDepartment = getDocumentNumberDepartmentFromItems(items);

    const rpNumber = await generateDocumentNumber(conn, {
      module: 'RP',
      departmentId: documentNumberDepartment.departmentId,
      departmentCode: documentNumberDepartment.departmentCode,
      date: body.date_required ? parseDateOnly(body.date_required) : new Date(),
    });

    const rpId = randomUUID();
    const totalAmount = sumTotalAmount(items);
    // Tahap approval pertama dipegang "Untuk Divisi" (fallback: department pembuat).
    const firstApprovalDepartmentId =
      forDepartmentSnapshot.for_department_id || headerSnapshot.department_id;
    const isShortFlow =
      Number(destinationSnapshot.destination_department_id) === Number(firstApprovalDepartmentId) &&
      destinationSnapshot.is_short_flow_allowed;

    const status = isShortFlow
      ? 'PENDING_DESTINATION_MANAGER'
      : 'PENDING_REQUESTER_MANAGER';

    const flowType = isShortFlow ? 'SHORT' : 'NORMAL';

    await rpModel.insertRpHeader(conn, {
      id: rpId,
      rp_number: rpNumber,
      status,
      frp_conversion_status: 'NOT_CREATED',
      flow_type: flowType,

      ...headerSnapshot,
      ...forDepartmentSnapshot,
      ...destinationSnapshot,
      ...userSnapshot,
      ...vendorSnapshot,
      ...paymentCategorySnapshot,

      date_required: String(body.date_required).trim(),
      description: normalizeString(body.description),
      pic_name: normalizeString(body.pic_name),
      total_amount: totalAmount,
    });

    for (const item of items) {
      await rpModel.insertRpItem(conn, {
        ...item,
        rp_request_id: rpId,
      });

      await rpModel.insertRpItemHistory(conn, {
        rp_request_id: rpId,
        rp_request_item_id: item.id,
        change_type: 'CREATE',
        old_values: null,
        new_values: buildItemSnapshot(item),
        notes: `Create RP item for ${rpNumber}`,
        ...buildChangedByPayload(user),
      });
    }

    await reserveItemsBudget(
      conn,
      rpId,
      rpNumber,
      items,
      headerSnapshot,
      user,
      userDepartmentContexts,
      'Reserve budget'
    );

    await rpModel.insertRpApprovalLog(conn, {
      rp_request_id: rpId,
      action: 'SUBMIT',
      from_status: null,
      to_status: status,
      ...buildActorLogPayload(user),
      notes: body.notes || null,
    });

    await activityLogService.createActivityLog(conn, {
      module: 'RP',
      entityType: 'rp_requests',
      entityId: rpId,
      action: 'CREATE',
      description: `Create RP ${rpNumber}`,
      actor: user,
      req,
      oldValues: null,
      newValues: {
        id: rpId,
        rp_number: rpNumber,
        status,
        flow_type: flowType,
        total_amount: totalAmount,
        for_department_id: forDepartmentSnapshot.for_department_id,
        for_class_department_id: forDepartmentSnapshot.for_class_department_id,
      },
      metadata: {
        rp_number: rpNumber,
        total_amount: totalAmount,
      },
    });

    await conn.commit();

    return {
      id: rpId,
      rp_number: rpNumber,
      status,
      flow_type: flowType,
      total_amount: totalAmount,
    };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function updateRp(id, body = {}, user = {}, req = null) {
  validateUpdatePayload(body);

  const incomingForDepartmentSnapshot = await resolveForDepartmentSnapshot(body, req);
  const conn = await rpModel.db.getConnection();
  const userDepartmentContexts = getUserDepartmentContexts(user);

  try {
    await conn.beginTransaction();

    const rp = await rpModel.getRpHeaderById(conn, id, { lock: true });

    if (!rp) {
      throw new Error('RP tidak ditemukan.');
    }

    if (rp.status !== 'PENDING_REQUESTER_MANAGER') {
      throw new Error('RP tidak dapat diubah karena sudah diproses. RP hanya dapat diubah sebelum disetujui manajer pemohon.');
    }

    if (!canEditRp(user, rp)) {
      throw new Error('Hanya pembuat RP atau user IT yang dapat mengubah RP ini.');
    }

    const oldItems = await rpModel.getRpItems(conn, id);
    const oldBudgetDepartment = await getBudgetDepartmentFromExistingItems(conn, oldItems);

    const destinationSnapshot = await resolveDestinationDepartmentSnapshot(
      conn,
      body.destination_department_id
    );

    const paymentCategorySnapshot = await resolvePaymentCategorySnapshot(
      conn,
      body.payment_category_id
    );

    const vendorSnapshot = await resolveRpVendorSnapshot(conn, body, rp.company_id);
    const effectiveForDepartmentSnapshot =
      incomingForDepartmentSnapshot || buildForDepartmentSnapshotFromExistingRp(rp);
    const headerSnapshot = buildHeaderSnapshotFromExistingRp(rp);
    const selectedTarget = await TargetBudget.resolveTarget(conn, 'RP', headerSnapshot, body, rp);
    Object.assign(headerSnapshot, TargetBudget.targetFields(selectedTarget));
    assertProcessDepartmentRule(headerSnapshot, destinationSnapshot);
    const newItems = await buildRpItems(conn, body.items, {
      ...headerSnapshot,
      for_department_id: effectiveForDepartmentSnapshot.for_department_id,
      for_class_department_id: effectiveForDepartmentSnapshot.for_class_department_id,
      destinationBudget: [1, 8].includes(Number(rp.department_id)),
      destination_department_id: destinationSnapshot.destination_department_id,
      period_date: String(body.date_required).trim(),
    });
    const newBudgetDepartment = getDocumentNumberDepartmentFromItems(newItems);

    assertBudgetDepartmentNotChanged(oldBudgetDepartment, newBudgetDepartment);

    const totalAmount = sumTotalAmount(newItems);

    await releaseReservedBudgets(conn, rp, oldItems, user, 'Release old reserved budget for updated RP');
    await rpModel.deleteRpItems(conn, id);

    for (const newItem of newItems) {
      await rpModel.insertRpItem(conn, {
        ...newItem,
        rp_request_id: id,
      });

      await rpModel.insertRpItemHistory(conn, {
        rp_request_id: id,
        rp_request_item_id: newItem.id,
        change_type: 'CREATE',
        old_values: null,
        new_values: buildItemSnapshot(newItem),
        notes: `Create updated RP item for ${rp.rp_number}`,
        ...buildChangedByPayload(user),
      });
    }

    await reserveItemsBudget(
      conn,
      id,
      rp.rp_number,
      newItems,
      headerSnapshot,
      user,
      userDepartmentContexts,
      'Reserve updated budget'
    );

    await rpModel.updateRpHeader(conn, id, {
      ...TargetBudget.targetFields(selectedTarget),
      // Tanpa for_department_id di body, "Untuk Divisi" yang tersimpan dipertahankan.
      ...effectiveForDepartmentSnapshot,
      ...destinationSnapshot,
      ...vendorSnapshot,
      ...paymentCategorySnapshot,
      date_required: String(body.date_required).trim(),
      description: normalizeString(body.description),
      pic_name: normalizeString(body.pic_name),
      total_amount: totalAmount,
      updated_by_user_id: user.id,
      updated_by_name: user.name,
    });

    await activityLogService.createActivityLog(conn, {
      module: 'RP',
      entityType: 'rp_requests',
      entityId: id,
      action: 'UPDATE',
      description: `Update RP ${rp.rp_number}`,
      actor: user,
      req,
      oldValues: {
        total_amount: rp.total_amount,
        description: rp.description,
      },
      newValues: {
        total_amount: totalAmount,
        description: normalizeString(body.description),
      },
      metadata: {
        rp_number: rp.rp_number,
        total_amount: totalAmount,
      },
    });

    await conn.commit();

    return {
      id,
      rp_number: rp.rp_number,
      status: rp.status,
      total_amount: totalAmount,
    };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function requesterManagerApproveRp(id, user = {}, body = {}, req = null) {
  const conn = await rpModel.db.getConnection();

  try {
    await conn.beginTransaction();

    const rp = await rpModel.getRpHeaderById(conn, id, { lock: true });

    if (!rp) {
      throw new Error('RP tidak ditemukan.');
    }

    if (rp.status !== 'PENDING_REQUESTER_MANAGER') {
      throw new Error('Hanya RP berstatus PENDING_REQUESTER_MANAGER yang dapat disetujui oleh manajer pemohon.');
    }

    if (!canRequesterManagerApprove(user, rp)) {
      throw new Error(
        rp.for_department_id
          ? 'Hanya manajer dari divisi tujuan (Untuk Divisi) yang dapat menyetujui RP ini.'
          : 'Hanya manajer dari departemen pemohon yang dapat menyetujui RP ini.'
      );
    }

    // Divisi pemroses Product: langsung APPROVED -> siap Convert RP ke FRP oleh procurement.
    const nextStatus = isRpDirectToFrpDestination(rp.destination_department_id)
      ? 'APPROVED'
      : 'PENDING_DESTINATION_CHECKER';

    await rpModel.updateRpRequesterManagerApproved(conn, id, user, nextStatus);

    await rpModel.insertRpApprovalLog(conn, {
      rp_request_id: id,
      action: 'REQUESTER_MANAGER_APPROVE',
      from_status: 'PENDING_REQUESTER_MANAGER',
      to_status: nextStatus,
      ...buildActorLogPayload(user),
      notes: body.notes || null,
    });

    await activityLogService.createActivityLog(conn, {
      module: 'RP',
      entityType: 'rp_requests',
      entityId: id,
      action: 'REQUESTER_MANAGER_APPROVE',
      description: `Requester manager approve RP ${rp.rp_number}`,
      actor: user,
      req,
      oldValues: { status: 'PENDING_REQUESTER_MANAGER' },
      newValues: { status: nextStatus },
      metadata: { rp_number: rp.rp_number },
    });

    await conn.commit();

    return {
      id,
      rp_number: rp.rp_number,
      status: nextStatus,
    };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function rejectRpAtStage(id, user = {}, body = {}, config = {}, req = null) {
  const reason = normalizeString(body.reason || body.notes);

  if (!reason) {
    throw new Error('Alasan penolakan wajib diisi.');
  }

  const conn = await rpModel.db.getConnection();

  try {
    await conn.beginTransaction();

    const rp = await rpModel.getRpHeaderById(conn, id, { lock: true });

    if (!rp) {
      throw new Error('RP tidak ditemukan.');
    }

    if (rp.status !== config.expectedStatus) {
      throw new Error(`Hanya RP berstatus ${config.expectedStatus} yang dapat ditolak pada tahap ini.`);
    }

    const allowed = await config.canReject(conn, user, rp);

    if (!allowed) {
      throw new Error(config.permissionMessage);
    }

    const items = await rpModel.getRpItems(conn, id);
    await releaseReservedBudgets(conn, rp, items, user, `Release budget for rejected RP`);

    await rpModel.updateRpRejected(conn, id, user, reason, config.rejectedStage);

    await rpModel.insertRpApprovalLog(conn, {
      rp_request_id: id,
      action: config.action,
      from_status: config.expectedStatus,
      to_status: 'REJECTED',
      ...buildActorLogPayload(user),
      notes: reason,
    });

    await activityLogService.createActivityLog(conn, {
      module: 'RP',
      entityType: 'rp_requests',
      entityId: id,
      action: config.action,
      description: `Reject RP ${rp.rp_number}`,
      actor: user,
      req,
      oldValues: { status: config.expectedStatus },
      newValues: {
        status: 'REJECTED',
        rejected_stage: config.rejectedStage,
        rejected_reason: reason,
      },
      metadata: {
        rp_number: rp.rp_number,
        reason,
      },
    });

    await conn.commit();

    return {
      id,
      rp_number: rp.rp_number,
      status: 'REJECTED',
    };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function requesterManagerRejectRp(id, user = {}, body = {}, req = null) {
  return rejectRpAtStage(
    id,
    user,
    body,
    {
      expectedStatus: 'PENDING_REQUESTER_MANAGER',
      rejectedStage: 'REQUESTER_MANAGER',
      action: 'REQUESTER_MANAGER_REJECT',
      permissionMessage: 'Only manager from requester department can reject this RP',
      canReject: async (conn, currentUser, rp) => canRequesterManagerApprove(currentUser, rp),
    },
    req
  );
}

async function destinationCheckerRejectRp(id, user = {}, body = {}, req = null) {
  return rejectRpAtStage(
    id,
    user,
    body,
    {
      expectedStatus: 'PENDING_DESTINATION_CHECKER',
      rejectedStage: 'DESTINATION_CHECKER',
      action: 'DESTINATION_CHECK_REJECT',
      permissionMessage: 'Only authorized checker can reject this RP',
      canReject: async (conn, currentUser, rp) => canDestinationChecker(conn, currentUser, rp),
    },
    req
  );
}

async function destinationManagerRejectRp(id, user = {}, body = {}, req = null) {
  return rejectRpAtStage(
    id,
    user,
    body,
    {
      expectedStatus: 'PENDING_DESTINATION_MANAGER',
      rejectedStage: 'DESTINATION_MANAGER',
      action: 'DESTINATION_MANAGER_REJECT',
      permissionMessage: 'Only destination manager can reject this RP',
      canReject: async (conn, currentUser, rp) => canDestinationManagerApprove(currentUser, rp),
    },
    req
  );
}

async function destinationCheckRp(id, body = {}, user = {}, req = null) {
  const conn = await rpModel.db.getConnection();
  const userDepartmentContexts = getUserDepartmentContexts(user);

  try {
    await conn.beginTransaction();

    const rp = await rpModel.getRpHeaderById(conn, id, { lock: true });

    if (!rp) {
      throw new Error('RP tidak ditemukan.');
    }

    if (rp.status !== 'PENDING_DESTINATION_CHECKER') {
      throw new Error('Hanya RP berstatus PENDING_DESTINATION_CHECKER yang dapat diperiksa.');
    }

    const allowed = await canDestinationChecker(conn, user, rp);

    if (!allowed) {
      throw new Error('Hanya checker yang berwenang yang dapat memeriksa RP ini.');
    }

    const oldItems = await rpModel.getRpItems(conn, id);
    const deletedItemIds = resolveCheckerDeletedItemIds(oldItems, body.deleted_item_ids);
    const deletedItems = oldItems.filter((item) => deletedItemIds.includes(String(item.id)));
    const keptOldItems = oldItems.filter((item) => !deletedItemIds.includes(String(item.id)));

    if (!keptOldItems.length) {
      throw new Error('RP minimal harus memiliki 1 item.');
    }

    assertCheckerItemsMatchExisting(keptOldItems, body.items || []);

    const checkerBodyItems = mapCheckerItems(keptOldItems, body.items || []);
    validateItems(checkerBodyItems);

    const newItems = await buildRpItems(conn, checkerBodyItems, {
      ...buildHeaderSnapshotFromExistingRp(rp),
      for_department_id: rp.for_department_id,
      for_class_department_id: rp.for_class_department_id,
      destinationBudget: Number(oldItems[0]?.budget_department_id) === Number(rp.destination_department_id),
      destination_department_id: rp.destination_department_id,
    });
    const totalAmount = sumTotalAmount(newItems);
    const headerSnapshot = buildHeaderSnapshotFromExistingRp(rp);

    const vendorSnapshot = await resolveRpVendorSnapshot(conn, {
      vendor_id: body.vendor_id !== undefined ? body.vendor_id : rp.vendor_id,
      vendor_name: body.vendor_name !== undefined ? body.vendor_name : rp.vendor_name_snapshot,
    }, rp.company_id);

    const newDescription = body.description !== undefined
      ? normalizeString(body.description)
      : normalizeString(rp.description);

    const oldHeaderHistory = buildHeaderHistorySnapshot(rp);
    const newHeaderHistory = buildHeaderHistorySnapshot({
      ...rp,
      ...vendorSnapshot,
      description: newDescription,
    });

    if (hasHeaderChange(oldHeaderHistory, newHeaderHistory)) {
      await rpModel.insertRpHeaderHistory(conn, {
        rp_request_id: id,
        change_type: 'UPDATE',
        old_values: oldHeaderHistory,
        new_values: newHeaderHistory,
        notes: body.notes || null,
        ...buildChangedByPayload(user),
      });
    }

    await releaseReservedBudgets(conn, rp, oldItems, user, 'Release old reserved budget for checked RP');

    // Item yang dihapus checker: reservasi anggarannya sudah dilepas di atas dan tidak direservasi ulang.
    await rpModel.deleteRpItemsByIds(conn, id, deletedItems.map((item) => item.id));

    for (const oldItem of keptOldItems) {
      const newItem = newItems.find((item) => String(item.rp_request_item_id) === String(oldItem.id));

      if (!newItem) {
        throw new Error('Item RP yang diperiksa tidak ditemukan.');
      }

      if (Number(newItem.budget_id) !== Number(oldItem.budget_id)) {
        throw new Error('Checker tidak dapat mengubah anggaran item.');
      }

      await rpModel.updateRpItem(conn, oldItem.id, {
        ...newItem,
        budget_remaining_before: newItem.budget_remaining_before,
        budget_remaining_after: newItem.budget_remaining_after,
      });

      const oldSnapshot = buildItemSnapshot(oldItem);
      const newSnapshot = buildItemSnapshot({
        ...oldItem,
        ...newItem,
      });

      if (hasItemChange(oldItem, { ...oldItem, ...newItem })) {
        await rpModel.insertRpItemHistory(conn, {
          rp_request_id: id,
          rp_request_item_id: oldItem.id,
          change_type: 'UPDATE',
          old_values: oldSnapshot,
          new_values: newSnapshot,
          notes: body.notes || null,
          ...buildChangedByPayload(user),
        });
      }
    }

    const updatedItems = await rpModel.getRpItems(conn, id);

    await reserveItemsBudget(
      conn,
      id,
      rp.rp_number,
      updatedItems,
      headerSnapshot,
      user,
      userDepartmentContexts,
      'Reserve checked budget'
    );

    await rpModel.updateRpHeaderForDestinationCheck(conn, id, {
      ...vendorSnapshot,
      description: newDescription,
      total_amount: totalAmount,
      user,
    });

    await rpModel.insertRpApprovalLog(conn, {
      rp_request_id: id,
      action: 'DESTINATION_CHECK',
      from_status: 'PENDING_DESTINATION_CHECKER',
      to_status: 'PENDING_DESTINATION_MANAGER',
      ...buildActorLogPayload(user),
      notes: body.notes || null,
    });

    await activityLogService.createActivityLog(conn, {
      module: 'RP',
      entityType: 'rp_requests',
      entityId: id,
      action: 'DESTINATION_CHECK',
      description: `Destination check RP ${rp.rp_number}`,
      actor: user,
      req,
      oldValues: {
        status: 'PENDING_DESTINATION_CHECKER',
        total_amount: rp.total_amount,
      },
      newValues: {
        status: 'PENDING_DESTINATION_MANAGER',
        total_amount: totalAmount,
      },
      metadata: {
        rp_number: rp.rp_number,
        deleted_items: deletedItems.map(buildItemSnapshot),
      },
    });

    await conn.commit();

    return {
      id,
      rp_number: rp.rp_number,
      status: 'PENDING_DESTINATION_MANAGER',
      total_amount: totalAmount,
    };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function destinationManagerApproveRp(id, user = {}, body = {}, req = null) {
  const conn = await rpModel.db.getConnection();

  try {
    await conn.beginTransaction();

    const rp = await rpModel.getRpHeaderById(conn, id, { lock: true });

    if (!rp) {
      throw new Error('RP tidak ditemukan.');
    }

    if (!['PENDING_DESTINATION_CHECKER', 'PENDING_DESTINATION_MANAGER'].includes(rp.status)) {
      throw new Error('Hanya RP pada tahap Destination Checker atau Destination Manager yang dapat disetujui oleh manajer divisi pemroses.');
    }

    if (!canDestinationManagerApprove(user, rp)) {
      throw new Error('User tidak memiliki hak approval untuk tahap RP ini.');
    }

    if (body.expected_status != null && body.expected_status !== rp.status) {
      throw new Error('Status RP sudah berubah. Muat ulang data sebelum menyetujui RP.');
    }

    await rpModel.updateRpDestinationManagerApproved(conn, id, user);

    await rpModel.insertRpApprovalLog(conn, {
      rp_request_id: id,
      action: 'DESTINATION_MANAGER_APPROVE',
      from_status: rp.status,
      to_status: 'APPROVED',
      ...buildActorLogPayload(user),
      notes: body.notes || null,
    });

    await activityLogService.createActivityLog(conn, {
      module: 'RP',
      entityType: 'rp_requests',
      entityId: id,
      action: 'DESTINATION_MANAGER_APPROVE',
      description: `Destination manager approve RP ${rp.rp_number}`,
      actor: user,
      req,
      oldValues: { status: rp.status },
      newValues: { status: 'APPROVED' },
      metadata: { rp_number: rp.rp_number },
    });

    await conn.commit();

    return {
      id,
      rp_number: rp.rp_number,
      status: 'APPROVED',
    };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function revertRp(id, user = {}, body = {}, req = null) {
  const reason = normalizeString(body.reason || body.notes);

  if (!reason) {
    throw new Error('Alasan revert wajib diisi.');
  }

  const conn = await rpModel.db.getConnection();

  try {
    await conn.beginTransaction();

    const rp = await rpModel.getRpHeaderById(conn, id, { lock: true });

    if (!rp) {
      throw new Error('RP tidak ditemukan.');
    }

    if (rp.frp_conversion_status !== 'NOT_CREATED') {
      throw new Error('RP yang sudah memiliki status konversi FRP tidak dapat dikembalikan (revert).');
    }

    const transition = await getRpRevertTransition(conn, user, rp);

    if (!transition) {
      throw new Error('Anda tidak dapat mengembalikan (revert) RP ini pada status saat ini.');
    }

    await rpModel[transition.modelMethod](conn, id, user, reason);

    await rpModel.insertRpApprovalLog(conn, {
      rp_request_id: id,
      action: 'REVERT',
      from_status: transition.fromStatus,
      to_status: transition.toStatus,
      ...buildActorLogPayload(user),
      notes: reason,
    });

    await activityLogService.createActivityLog(conn, {
      module: 'RP',
      entityType: 'rp_requests',
      entityId: id,
      action: 'REVERT',
      description: `Revert RP ${rp.rp_number}`,
      actor: user,
      req,
      oldValues: {
        status: transition.fromStatus,
      },
      newValues: {
        status: transition.toStatus,
        reason,
      },
      metadata: {
        rp_number: rp.rp_number,
        reason,
        from_status: transition.fromStatus,
        to_status: transition.toStatus,
      },
    });

    await conn.commit();

    return {
      id,
      rp_number: rp.rp_number,
      status: transition.toStatus,
    };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function createFrpFromRp(id, body = {}, user = {}, req = null) {
  validateCreateFrpFromRpPayload(body);
  assertGeneralProcurementUser(user);

  const conn = await rpModel.db.getConnection();

  try {
    await conn.beginTransaction();

    const rp = await rpModel.getRpHeaderById(conn, id, { lock: true });

    if (!rp) {
      throw new Error('RP tidak ditemukan.');
    }

    if (rp.status !== 'APPROVED') {
      throw new Error('Hanya RP berstatus APPROVED yang dapat dikonversi menjadi FRP.');
    }

    if (rp.frp_conversion_status !== 'NOT_CREATED') {
      throw new Error('RP sudah memiliki status konversi FRP.');
    }

    const rpItems = await rpModel.getRpItems(conn, id);

    if (!rpItems.length) {
      throw new Error('Item RP wajib diisi.');
    }

    const vendorSnapshot = await resolveVendorSnapshot(conn, body.vendor_id, rp.company_id);
    const vendorBankSnapshot = await resolveVendorBankAccountSnapshot(
      conn,
      body.vendor_id,
      body.vendor_bank_account_id || null
    );
    const externalDocumentTypeSnapshot = await resolveExternalDocumentTypeSnapshot(
      conn,
      body.external_document_type_id
    );
    const paymentMethodSnapshot = await resolvePaymentMethodSnapshot(
      conn,
      body.payment_method_id
    );
    const documentSnapshots = await resolveFrpDocumentTypeSnapshots(
      conn,
      body.document_type_ids || []
    );

    const frpItems = await buildFrpItemsFromRp(conn, rp, rpItems, body.items || []);
    const documentNumberDepartment = getFrpDocumentNumberDepartmentFromRpItems(rpItems);
    const now = new Date();
    const todayDate = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-');
    const frpDate = body.frp_date || todayDate;

    const frpNumber = await generateDocumentNumber(conn, {
      module: 'FRP',
      departmentId: documentNumberDepartment.departmentId,
      departmentCode: documentNumberDepartment.departmentCode,
      date: parseDateOnly(frpDate),
    });

    const frpId = randomUUID();
    const totalAmount = sumTotalAmount(frpItems);
    const headerSnapshot = buildRpHeaderSnapshotForBudget(rp);
    const userSnapshot = buildUserSnapshot(user);

    const headerData = {
      id: frpId,
      frp_number: frpNumber,
      status: 'PENDING',
      source_module: 'RP',
      source_rp_request_id: rp.id,
      source_rp_number: rp.rp_number,

      ...headerSnapshot,
      ...TargetBudget.targetFields(TargetBudget.savedTarget(rp) || {
        department_id: Number(rpItems[0].budget_department_id),
        class_department_id: Number(rpItems[0].budget_class_department_id),
        department_name_snapshot: rpItems[0].budget_department_name_snapshot,
        class_name_snapshot: rpItems[0].budget_class_name_snapshot,
      }),
      ...userSnapshot,
      ...vendorSnapshot,
      ...vendorBankSnapshot,
      ...externalDocumentTypeSnapshot,
      ...paymentMethodSnapshot,

      frp_date: frpDate,
      description: normalizeString(body.description || rp.description),
      currency_code: 'IDR',
      currency_id: null,
      exchange_rate: 1,
      exchange_rate_date: frpDate,
      exchange_rate_type: 'FIXED',
      exchange_rate_source: 'RP',

      internal_po_number: normalizeString(body.internal_po_number),
      external_document_number: normalizeString(body.external_document_number),
      payment_date: body.payment_date,
      destination_bank_name: normalizeString(body.destination_bank_name),
      destination_bank_account: normalizeString(body.destination_bank_account),
      destination_bank_account_name: normalizeString(body.destination_bank_account_name),
      total_amount: totalAmount,
      total_amount_idr: totalAmount,
    };

    await frpModel.insertFrpHeader(conn, headerData);

    for (const item of frpItems) {
      await frpModel.insertFrpItem(conn, {
        ...item,
        frp_request_id: frpId,
      });
    }

    for (const documentSnapshot of documentSnapshots) {
      await frpModel.insertFrpDocument(conn, {
        frp_request_id: frpId,
        ...documentSnapshot,
      });
    }

    await rpModel.updateRpConvertedToFrp(conn, id, {
      frp_request_id: frpId,
      frp_number: frpNumber,
      user,
    });

    await frpModel.insertFrpApprovalLog(conn, {
      frp_request_id: frpId,
      action: 'SUBMIT',
      from_status: null,
      to_status: 'PENDING',
      ...buildActorLogPayload(user),
      notes: body.notes || `Create FRP from RP ${rp.rp_number}`,
    });
    await activityLogService.createActivityLog(conn, {
      module: 'RP',
      entityType: 'rp_requests',
      entityId: id,
      action: 'CREATE_FRP',
      description: `Create FRP ${frpNumber} from RP ${rp.rp_number}`,
      actor: user,
      req,
      oldValues: {
        frp_conversion_status: 'NOT_CREATED',
      },
      newValues: {
        frp_conversion_status: 'CREATED',
        converted_frp_request_id: frpId,
        converted_frp_number: frpNumber,
      },
      metadata: {
        rp_number: rp.rp_number,
        frp_number: frpNumber,
        total_amount: totalAmount,
      },
    });

    await activityLogService.createActivityLog(conn, {
      module: 'FRP',
      entityType: 'frp_requests',
      entityId: frpId,
      action: 'CREATE_FROM_RP',
      description: `Create FRP ${frpNumber} from RP ${rp.rp_number}`,
      actor: user,
      req,
      oldValues: null,
      newValues: {
        id: frpId,
        frp_number: frpNumber,
        status: 'PENDING',
        source_module: 'RP',
        source_rp_request_id: rp.id,
        source_rp_number: rp.rp_number,
        total_amount: totalAmount,
      },
      metadata: {
        rp_number: rp.rp_number,
        frp_number: frpNumber,
        total_amount: totalAmount,
      },
    });

    await conn.commit();

    return {
      id: frpId,
      frp_number: frpNumber,
      status: 'PENDING',
      source_module: 'RP',
      source_rp_request_id: rp.id,
      source_rp_number: rp.rp_number,
      total_amount: totalAmount,
      total_amount_idr: totalAmount,
    };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function procurementVoidRp(id, user = {}, body = {}, req = null) {
  const reason = validateProcurementVoidPayload(body);
  assertGeneralProcurementUser(user);

  const conn = await rpModel.db.getConnection();

  try {
    await conn.beginTransaction();

    const rp = await rpModel.getRpHeaderById(conn, id, { lock: true });

    if (!rp) {
      throw new Error('RP tidak ditemukan.');
    }

    if (rp.status !== 'APPROVED') {
      throw new Error('Hanya RP berstatus APPROVED yang dapat dibatalkan (void) oleh procurement.');
    }

    if (rp.frp_conversion_status !== 'NOT_CREATED') {
      throw new Error('RP sudah memiliki status konversi FRP.');
    }

    const rpItems = await rpModel.getRpItems(conn, id);
    await releaseRpReservedBudgetsForConversion(conn, rp, rpItems, user);

    await rpModel.updateRpProcurementVoided(conn, id, user, reason);

    await rpModel.insertRpApprovalLog(conn, {
      rp_request_id: id,
      action: 'PROCUREMENT_VOID',
      from_status: 'APPROVED',
      to_status: 'VOIDED',
      ...buildActorLogPayload(user),
      notes: reason,
    });

    await activityLogService.createActivityLog(conn, {
      module: 'RP',
      entityType: 'rp_requests',
      entityId: id,
      action: 'PROCUREMENT_VOID',
      description: `Void procurement RP ${rp.rp_number}`,
      actor: user,
      req,
      oldValues: {
        status: 'APPROVED',
        frp_conversion_status: 'NOT_CREATED',
      },
      newValues: {
        status: 'VOIDED',
        frp_conversion_status: 'VOIDED',
        reason,
      },
      metadata: {
        rp_number: rp.rp_number,
        reason,
      },
    });

    await conn.commit();

    return {
      id,
      rp_number: rp.rp_number,
      status: 'VOIDED',
      frp_conversion_status: 'VOIDED',
    };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

module.exports = {
  listRp,
  getRpDetail,
  createRp,
  updateRp,
  requesterManagerApproveRp,
  requesterManagerRejectRp,
  destinationCheckRp,
  destinationCheckerRejectRp,
  destinationManagerApproveRp,
  destinationManagerRejectRp,
  revertRp,
  createFrpFromRp,
  procurementVoidRp,
};
