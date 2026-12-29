const ExcelJS = require('exceljs');
const { db } = require('../../config/database.config');
const { checkUserModulePermission } = require('../permission/modulePermission.service');
const ActivityLogService = require('../activity/activityLog.service');
const BudgetImport = require('./budgetImport.service');
const BudgetImportPermission = require('./budgetImportPermission.service');
const BudgetCode = require('./budgetCode.service');
const CompanyAccess = require('./vendorCompany.service');
const VendorImport = require('./vendorImport.service');
const BudgetAllocation = require('../budget/budgetAllocation.service');
const {randomUUID}=require('crypto');

// Fixed allowlist. Never interpolate client-selected table or column identifiers.
const SHEETS = {
  Vendors: {table:'master_vendors', permission:'MASTER_VENDOR', fields:['id','name','is_active'], key:['name']},
  VendorCompanies: {table:'master_vendor_companies',permission:'MASTER_VENDOR',fields:['id','vendor_id','company_id','company_name_snapshot'],key:['vendor_id','company_id']},
  Banks: {table:'master_banks', permission:'MASTER_BANK', fields:['id','code','name','sort_order','is_active'], key:['code']},
  VendorBankAccounts: {table:'master_vendor_bank_accounts',permission:'MASTER_VENDOR_BANK_ACCOUNT',fields:['id','vendor_id','bank_id','account_number','account_name','is_primary','is_active'],key:['vendor_id','bank_id','account_number']},
  BudgetTypes: {table:'master_budget_types',permission:'MASTER_BUDGET_TYPE',fields:['id','code','name','description','is_active','sort_order'],key:['code']},
  Budgets: {table:'master_budgets',permission:'MASTER_BUDGET',fields:['id','budget_code','company_id','company_code_snapshot','company_name_snapshot','department_id','department_name_snapshot','department_class_snapshot','department_code_snapshot','class_department_id','class_name_snapshot','class_class_snapshot','class_code_snapshot','budget_type_id','project_name','budget_amount','period_year','period_month','is_active'],key:['budget_code']},
  BudgetAccessRules: {table:'master_budget_access_rules',permission:'MASTER_BUDGET_ACCESS_RULE',fields:['id','module','access_type','department_id','department_name_snapshot','department_class_snapshot','department_code_snapshot','is_active'],key:['module','access_type','department_id']},
  Currencies: {table:'master_currencies',permission:'MASTER_CURRENCY',fields:['id','code','name','symbol','is_base_currency','is_active','sort_order'],key:['code']},
  ExchangeRates: {table:'currency_exchange_rates',permission:'MASTER_CURRENCY',fields:['id','currency_code','base_currency_code','rate_date','rate_type','buy_rate','sell_rate','middle_rate','source_name','source_url','fetched_at','is_active'],key:['currency_code','base_currency_code','rate_date','rate_type']},
};
const GROUPS = {vendor_banking:['Vendors','Banks','VendorCompanies','VendorBankAccounts'],budget:['BudgetTypes','Budgets','BudgetAccessRules'],currency:['Currencies','ExchangeRates']};
// id dibuat otomatis oleh database, jadi tidak ditampilkan di template (export tetap memuat id).
const TEMPLATE_WITHOUT_ID=new Set(['Vendors','VendorCompanies']);
function templateFields(name,fields) {
  if(name==='Budgets')return BudgetImport.TEMPLATE_FIELDS.filter(f=>fields.includes(f));
  const visible=TEMPLATE_WITHOUT_ID.has(name)?fields.filter(f=>f!=='id'):fields;
  return name==='Vendors'?[...visible,VendorImport.COMPANY_COLUMN]:visible;
}
function fail(message,statusCode=400) {const e=new Error(message);e.statusCode=statusCode;throw e;}
function choose(group,sheet=null) {
  if(!Object.prototype.hasOwnProperty.call(GROUPS,group))fail('Unknown data exchange group');
  if(!sheet)return GROUPS[group];
  if(!GROUPS[group].includes(sheet))fail(`Sheet ${sheet} tidak termasuk grup ${group}.`);
  return [sheet];
}
async function authorize(user,sheets,mode,req=null) {
  if(mode!=='export' && sheets.includes('Budgets')) await BudgetImportPermission.authorize(req||{user});
  for(const name of sheets) {
    // Budgets import is governed by its dedicated allowlist; export uses normal view.
    if(name==='Budgets' && mode!=='export')continue;
    const permission=SHEETS[name].permission;
    await checkUserModulePermission(user,permission,mode==='export'?'view':'create');
    if(mode==='upsert')await checkUserModulePermission(user,permission,'update');
  }
}
function scalar(value) {
  if(value===undefined||value===null||value==='')return null;
  if(value instanceof Date) return value.toISOString().slice(0,19).replace('T',' ');
  if(typeof value==='object') {
    if(value.result!==undefined)return scalar(value.result);
    if(value.text!==undefined)return scalar(value.text);
    return null;
  }
  return value;
}
function validName(name) {if(!Object.prototype.hasOwnProperty.call(SHEETS,name))fail('Invalid sheet');return SHEETS[name];}
async function workbookFromUpload(file) {
  if(!file || !file.buffer || !/\.xlsx$/i.test(file.originalname||''))fail('An .xlsx upload is required');
  const wb=new ExcelJS.Workbook();await wb.xlsx.load(file.buffer);return wb;
}
async function parseUpload(file,group,sheetName=null) {
  const expected=choose(group,sheetName);const wb=await workbookFromUpload(file);
  const present=expected.filter(name=>wb.getWorksheet(name));
  if(!present.length)fail(`File tidak memiliki sheet ${expected.join(', ')}. Gunakan template terbaru.`);
  const result=[];
  for(const name of present) {
    const sheet=wb.getWorksheet(name),schema=validName(name);
    const headers=sheet.getRow(1).values.slice(1).map(v=>String(v||'').trim());
    if(headers.some(h=>h && !schema.fields.includes(h) && !(name==='Vendors' && h===VendorImport.COMPANY_COLUMN)))fail(`Unknown column in ${name}`);
    if(new Set(headers.filter(Boolean)).size!==headers.filter(Boolean).length)fail(`Duplicate column in ${name}`);
    if(headers.length===0)fail(`Missing headers in ${name}`);
    const entries=[];
    sheet.eachRow((row,n)=>{
      if(n===1)return;
      const item={};let hasValue=false;
      headers.forEach((h,i)=>{if(!h)return;const v=scalar(row.getCell(i+1).value);if(v!==null){item[h]=v;hasValue=true;}});
      if(hasValue)entries.push({excel_row:n,data:item});
    });
    if(entries.length>5000)fail(`Sheet ${name} exceeds 5000 rows`);
    result.push({name,schema,entries});
  }
  return result;
}
async function schemaInfo(conn,schema) {
  const [columns]=await conn.query(`SHOW COLUMNS FROM \`${schema.table}\``);
  const supported=new Set(columns.map(c=>c.Field));
  const filtered=schema.fields.filter(f=>supported.has(f));
  const required=columns.filter(c=>c.Null==='NO' && c.Default===null && !String(c.Extra).includes('auto_increment') && !['created_at','updated_at'].includes(c.Field)).map(c=>c.Field);
  return {fields:filtered,required};
}
async function prepareRows(conn,sheets,infos,budgetRefs,mode) {
 const errors=[],prepared=[],budgetGroups=new Map();
 for(const sheet of sheets) {
  const info=infos.get(sheet.name);
  for(const entry of sheet.entries) {
   const data={...entry.data},prefix=`${sheet.name} row ${entry.excel_row}`;
   const companyIds=sheet.name==='Vendors'?VendorImport.takeCompanyIds(data):undefined;
   for(const key of Object.keys(data))if(!info.fields.includes(key))errors.push(`${prefix}: unknown database column ${key}`);
   let old=null;
   if(sheet.name==='Budgets') {
    if(data.budget_code){const [rows]=await conn.query('SELECT * FROM master_budgets WHERE budget_code=? LIMIT 1',[String(data.budget_code).trim().toUpperCase()]);old=rows[0]||null;}
    if(old && mode!=='UPSERT') {
     // Existing budget is never written in this mode (skipped or rejected as duplicate), so its values are not validated.
     const code=String(data.budget_code).trim().toUpperCase();
     if(!prepared.some(p=>p.name===sheet.name&&p.data.budget_code===code))prepared.push({name:sheet.name,table:sheet.schema.table,row:entry.excel_row,data:{budget_code:code}});
     continue;
    }
    errors.push(...BudgetImport.prepareRow(data,budgetRefs,prefix,old));
    for(const key of Object.keys(data))if(!info.fields.includes(key))delete data[key];
    if(old) {
      // Partial UPDATE; do not require columns that already exist in DB.
      const reserved=asCents(old.budget_reserved),used=asCents(old.budget_used);
      if(reserved+used>0 && ['company_id','department_id','class_department_id'].some(k=>data[k]!==undefined&&String(data[k])!==String(old[k])))errors.push(`${prefix}: cannot change scope while budget has RESERVED or USED`);
    }
    // Rows sharing a budget_code are months of one budget; they are merged after the whole sheet is read.
    const groupKey=data.budget_code||`row ${entry.excel_row}`;
    if(!budgetGroups.has(groupKey))budgetGroups.set(groupKey,{sheet,old,rows:[]});
    budgetGroups.get(groupKey).rows.push({row:entry.excel_row,prefix,data});
    continue;
   } else {
    if (sheet.name === 'VendorCompanies') {
      if (!data.company_id || !data.vendor_id) errors.push(`${prefix}: vendor_id dan company_id wajib diisi`);
    }
    // Existing sheets use allowlisted fields and database constraints.
    const current=await lookupExisting(conn,sheet.schema,data);
    if(!current){for(const required of info.required)if(data[required]===undefined||data[required]===null)errors.push(`${prefix}: ${required} required for new row`);}
   }
   prepared.push({name:sheet.name,table:sheet.schema.table,row:entry.excel_row,data,companyIds});
  }
 }
 const rowsValid=!errors.length;
 for(const {sheet,old,rows} of budgetGroups.values()) {
  const {data,allocations,errors:mergeErrors}=BudgetImport.mergeRows(rows,old);
  errors.push(...mergeErrors);
  if(!old){data.budget_reserved='0.00';data.budget_used='0.00';data.budget_remaining=data.budget_amount;}
  else if(rowsValid&&!mergeErrors.length) {
   const total=allocations?(await BudgetAllocation.planAllocations(conn,old,allocations)).total:data.budget_amount!==undefined?asCents(data.budget_amount):null;
   if(total!==null&&total<asCents(old.budget_reserved)+asCents(old.budget_used))errors.push(`${rows[0].prefix}: budget_amount must be >= reserved + used`);
  }
  prepared.push({name:sheet.name,table:sheet.schema.table,row:rows[0].row,data,allocations,isUpdate:Boolean(old)});
 }
 return {prepared,errors};
}
function asCents(v){const n=Number(v);if(!Number.isFinite(n)||Math.abs(n)>9999999999999999||!Number.isSafeInteger(Math.round(n*100)))fail('Invalid budget amount');return Math.round(n*100);}
function money(v){return (v/100).toFixed(2);}
async function lookupExisting(conn,schema,data,lock=false) {
  const byId = schema.table!=='master_budgets' && data.id !== undefined && data.id !== null && data.id !== '';
  const matchKeys=byId?['id']:schema.key;
  if(!matchKeys.every(k => data[k] !== undefined && data[k] !== null && data[k] !== ''))return null;
  const [rows]=await conn.query(`SELECT * FROM \`${schema.table}\` WHERE ${matchKeys.map(k=>`\`${k}\`=?`).join(' AND ')} LIMIT 1 ${lock?'FOR UPDATE':''}`,matchKeys.map(k=>data[k]));
  return rows[0]||null;
}
async function preflight(file,group,mode,req,sheetName=null) {
  if(!['INSERT_ONLY','UPSERT','SKIP_DUPLICATES'].includes(mode))fail('Invalid import mode');
  const sheets=await parseUpload(file,group,sheetName);
  await authorize(req.user,sheets.map(s=>s.name),mode==='UPSERT'?'upsert':'import',req);
  const conn=await db.getConnection();
  try {
    const infos=new Map();for(const s of sheets)infos.set(s.name,await schemaInfo(conn,s.schema));
    const budgetRefs=sheets.some(s=>s.name==='Budgets')?await BudgetImport.loadReferences(req,conn):null;
    const {prepared,errors}=await prepareRows(conn,sheets,infos,budgetRefs,mode);
    const assignedCompanies = CompanyAccess.allowedCompanies(req.user);
    for (const item of prepared) {
      if (item.name === 'VendorCompanies') {
        if (!assignedCompanies.has(String(item.data.company_id || ''))) errors.push(`VendorCompanies row ${item.row}: company_id tidak ada pada auth/me`);
        const [vs] = await conn.query('SELECT id FROM master_vendors WHERE id=? LIMIT 1',[item.data.vendor_id||0]);
        if (!vs.length) errors.push(`VendorCompanies row ${item.row}: vendor_id harus sudah ada di database; import Vendors terlebih dahulu`);
        else {
          const [links] = await conn.query('SELECT company_id FROM master_vendor_companies WHERE vendor_id=?',[item.data.vendor_id]);
          if (links.length && !links.some(x=>assignedCompanies.has(String(x.company_id)))) errors.push(`VendorCompanies row ${item.row}: vendor di luar scope company user`);
        }
      }
      if (item.name === 'Vendors') {
        errors.push(...await VendorImport.validateRow(conn, item, await lookupExisting(conn, SHEETS.Vendors, item.data), req.user));
      }
      if (item.name === 'VendorBankAccounts') {
        const vendorId = item.data.vendor_id;
        if (vendorId) {
          const [links] = await conn.query('SELECT company_id FROM master_vendor_companies WHERE vendor_id=?',[vendorId]);
          if (links.length && !links.some(x=>assignedCompanies.has(String(x.company_id)))) errors.push(`${item.name} row ${item.row}: vendor di luar scope company user`);
        }
      }
    }

    // Count matching primary IDs for review. Database constraints/FKs are validated again in transaction on import.
    const report=[];
    for(const sheet of sheets) {
      let insert=0,update=0,skip=0;
      for(const e of prepared.filter(x=>x.name===sheet.name)){
        const existing=await lookupExisting(conn,sheet.schema,e.data);
        if(existing&&mode==='UPSERT')update++;
        else if(existing&&mode==='SKIP_DUPLICATES')skip++;
        else if(existing)errors.push(`${sheet.name} row ${e.row}: data dengan ${(e.data.id!==undefined&&e.data.id!==null&&e.data.id!=='')?'id':sheet.schema.key.join(' + ')} yang sama sudah ada.`);
        else insert++;
      }
      // merged: extra rows that are another month of a budget already counted above.
      report.push({sheet:sheet.name,total:sheet.entries.length,insert,update,skip,merged:sheet.entries.length-insert-update-skip});
    }
    return {sheets,prepared,errors,report};
  }finally{conn.release();}
}
function groups(){return Object.entries(GROUPS).map(([code,sheets])=>({code,sheets:sheets.map(name=>({name,columns:SHEETS[name].fields}))}));}
async function buildWorkbook(group,req,template=false,sheetName=null) {
  const names=choose(group,sheetName);
  // Export data Budgets terbuka untuk semua user yang login; template dan sheet lain tetap butuh izin view.
  await authorize(req.user,template?names:names.filter(name=>name!=='Budgets'),'export');
  const wb=new ExcelJS.Workbook();const conn=await db.getConnection();
  try {
    for(const name of names){
      const schema=validName(name),info=await schemaInfo(conn,schema);
      const cols=template?templateFields(name,info.fields):info.fields;const ws=wb.addWorksheet(name);ws.addRow(cols);ws.getRow(1).font={bold:true};ws.views=[{state:'frozen',ySplit:1}];
      cols.forEach((c,i)=>ws.getColumn(i+1).width=Math.min(Math.max(c.length+4,16),36));
      if(!template){
        const scope = CompanyAccess.allowedCompanies(req.user);
        let scopeWhere = '', scopeParams = [];
        if (['Vendors','VendorCompanies','VendorBankAccounts'].includes(name)) {
          const ids = [...scope.keys()];
          const col = name === 'Vendors' ? 'id' : name === 'VendorBankAccounts' ? 'vendor_id' : null;
          if (!ids.length) scopeWhere = ' WHERE 1=0';
          else if (col) {
            scopeWhere = ` WHERE EXISTS (SELECT 1 FROM master_vendor_companies vc WHERE vc.vendor_id = ${schema.table}.${col} AND vc.company_id IN (${ids.map(()=>'?').join(',')}))`;
            scopeParams = ids;
          } else {
            scopeWhere = ` WHERE company_id IN (${ids.map(()=>'?').join(',')})`;
            scopeParams = ids;
          }
        }
        const [rows]=await conn.query(`SELECT ${cols.map(c=>`\`${c}\``).join(',')} FROM \`${schema.table}\`${scopeWhere} ORDER BY id LIMIT 50000`, scopeParams);
        for(const r of rows)ws.addRow(cols.map(c=>r[c]));
      }
    }
    if(template&&names.length===1&&names[0]==='Vendors')VendorImport.addGuideSheets(wb,req.user);
    if(template&&names.length===1&&names[0]==='Budgets')BudgetImport.addGuideSheets(wb,await BudgetImport.loadReferences(req,conn));
  }finally{conn.release();}
  return Buffer.from(await wb.xlsx.writeBuffer());
}
async function validate(file,group,mode,req,sheetName=null){const info=await preflight(file,group,mode,req,sheetName);return {valid:info.errors.length===0,mode,group,report:info.report,errors:info.errors.slice(0,100)};}
function comparable(a){if(a instanceof Date)return a.toISOString().slice(0,19);if(a===null||a===undefined)return null;return String(a);}
function changesFor(old,data){const changes={};for(const [key,value] of Object.entries(data))if(!['id','budget_reserved','budget_used','budget_remaining'].includes(key)&&comparable(old[key])!==comparable(value))changes[key]={from:old[key]??null,to:value};return changes;}
async function amountChangeLedger(conn,budget,amountCents,batchId,req,row,period=budget) {
 const before=asCents(budget.budget_amount),remaining=asCents(budget.budget_remaining),delta=amountCents-before;
 if(!delta)return;
 if(amountCents<asCents(budget.budget_used)+asCents(budget.budget_reserved))fail(`Budget ${budget.budget_code}: new amount below USED + RESERVED`);
 const txId=randomUUID();
 await conn.query(`INSERT INTO budget_management_transactions(id,transaction_type,source_budget_id,destination_budget_id,amount,reason,period_year,period_month,created_by_user_id,created_by_user_name)
 VALUES(?,'ADJUSTMENT',?,NULL,?,?,?,?,?,?)`,[txId,budget.id,money(Math.abs(delta)),`MASTER_IMPORT batch ${batchId} row ${row}`,period.period_year??null,period.period_month??null,req.user.id,req.user.name||null]);
 await conn.query(`INSERT INTO budget_management_transaction_lines(transaction_id,budget_id,movement_type,amount,budget_amount_before,budget_amount_after,budget_remaining_before,budget_remaining_after) VALUES(?,?,?,?,?,?,?,?)`,
 [txId,budget.id,delta>0?'INCREASE':'DECREASE',money(Math.abs(delta)),money(before),money(amountCents),money(remaining),money(remaining+delta)]);
 await conn.query(`INSERT INTO budget_usage_logs(budget_id,source_module,source_header_id,transaction_type,amount,balance_before,balance_after,notes,created_by_user_id,created_by_user_name)
 VALUES(?,'ADJUSTMENT',?,'ADJUST',?,?,?,?,?,?)`,[budget.id,txId,money(delta),money(remaining),money(remaining+delta),`IMPORT budget ${budget.budget_code}; batch ${batchId}; row ${row}`,req.user.id,req.user.name||null]);
}
// One ledger entry per month, so every month keeps its own amount while the budget total accumulates.
async function allocationLedger(conn,budget,changes,batchId,req) {
 const running={...budget};
 for(const change of changes) {
  const next=asCents(running.budget_amount)+change.delta;
  await amountChangeLedger(conn,running,next,batchId,req,change.row,change);
  running.budget_remaining=money(asCents(running.budget_remaining)+change.delta);
  running.budget_amount=money(next);
 }
}
function periodSummary(allocations){return allocations?allocations.map(a=>({period_year:a.period_year,period_month:a.period_month,budget_amount:money(a.cents)})):undefined;}
async function importWorkbook(file,group,mode,req,sheetName=null) {
 const info=await preflight(file,group,mode,req,sheetName);
 if(info.errors.length)fail(`Import validation failed: ${info.errors.slice(0,5).join('; ')}`);
 const conn=await db.getConnection(), batchId=randomUUID();let applied=0,skipped=0;
 try {
  await conn.beginTransaction();
  // Lock imported budgets in stable ID order to avoid deadlocks with other money operations.
  const budgetCodes=info.prepared.filter(e=>e.name==='Budgets').map(e=>e.data.budget_code);
  if(budgetCodes.length) {
   const [locked]=await conn.query(`SELECT id FROM master_budgets WHERE budget_code IN (${budgetCodes.map(()=>'?').join(',')}) ORDER BY id FOR UPDATE`,budgetCodes);
  }
  for(const entry of info.prepared) {
   const data={...entry.data};const schema=validName(entry.name);
   if(entry.name==='VendorCompanies') {
     const allowed = CompanyAccess.allowedCompanies(req.user);
     if(!allowed.has(String(data.company_id||'')))fail('Company di luar auth/me',403);
     data.company_name_snapshot=allowed.get(String(data.company_id)).name;
   }
   const existing=await lookupExisting(conn,schema,data,true);
   if(entry.name==='VendorCompanies' && existing) {
      const allowed=CompanyAccess.allowedCompanies(req.user);
      if(!allowed.has(String(existing.company_id)) || String(existing.vendor_id)!==String(data.vendor_id) || String(existing.company_id)!==String(data.company_id))
        fail(`VendorCompanies row ${entry.row}: tidak boleh mengubah referensi company/vendor via id`,403);
   }
   const logVendorLink=(vendorId,companies)=>ActivityLogService.createActivityLog(conn,{req,module:'MASTER',entityType:'master_vendor_companies',entityId:vendorId,action:'IMPORT_CREATE',description:`Import link vendor ${data.name||existing?.name} to company`,newValues:companies,metadata:{batch_id:batchId,file_name:file.originalname,sheet:entry.name,excel_row:entry.row}});
   let companiesAdded=false;
   if(entry.name==='Vendors' && existing && mode==='UPSERT' && entry.companyIds.length) {
      // Vendor milik company lain tetap ditolak; vendor tanpa relasi boleh dihubungkan lewat company_ids eksplisit.
      const errors=await VendorImport.validateRow(conn,entry,existing,req.user);
      if(errors.length)fail(errors[0],403);
      const added=await VendorImport.addCompanies(conn,existing.id,entry.companyIds,req.user);
      if(added.length){companiesAdded=true;await logVendorLink(existing.id,added);}
   }
   if(['Vendors','VendorBankAccounts'].includes(entry.name) && existing) {
      const id = entry.name==='Vendors' ? existing.id : existing.vendor_id;
      const allowed=[...CompanyAccess.allowedCompanies(req.user).keys()];
      if(!allowed.length)fail('Company user tidak tersedia',403);
      const [links] = await conn.query(`SELECT 1 FROM master_vendor_companies WHERE vendor_id=? AND company_id IN (${allowed.map(()=>'?').join(',')}) LIMIT 1`,[id,...allowed]);
      if(!links.length)fail(`${entry.name} row ${entry.row}: akses vendor ditolak`,403);
   }

   if(existing && mode==='SKIP_DUPLICATES'){skipped++;continue;}
   if(existing && mode==='INSERT_ONLY')fail(`${entry.name} row ${entry.row}: already exists`);
   if(entry.name==='Budgets') {
    if(Boolean(existing)!==Boolean(entry.isUpdate))fail(`Budgets row ${entry.row}: data budget berubah sejak validasi. Validasi ulang file.`,409);
    const plan=existing&&entry.allocations?await BudgetAllocation.planAllocations(conn,existing,entry.allocations):null;
    if(plan)data.budget_amount=money(plan.total);
    // Recheck committed amount AFTER acquiring row lock (preflight could have become stale).
    if(existing) {
     if(data.budget_amount!==undefined&&asCents(data.budget_amount)<asCents(existing.budget_used)+asCents(existing.budget_reserved))fail(`Budget ${existing.budget_code} below reserved + used`);
     if(asCents(existing.budget_reserved)+asCents(existing.budget_used)>0)for(const key of ['company_id','department_id','class_department_id'])if(data[key]!==undefined&&String(data[key])!==String(existing[key]))fail(`Cannot change ${key} while budget has RESERVED or USED`);
     // The code is immutable, so it must still match the department, company and year after this update.
     BudgetCode.validateCode(existing.budget_code,existing.department_code_snapshot,existing.company_code_snapshot,existing.period_year,{allowLegacy:true});
     const nextDeptCode=data.department_code_snapshot||existing.department_code_snapshot,nextYear=data.period_year||existing.period_year;
     const number=BudgetCode.validateCode(existing.budget_code,nextDeptCode,data.company_code_snapshot||existing.company_code_snapshot,nextYear,{allowLegacy:true});
     if(data.department_id!==undefined||data.period_year!==undefined)await BudgetCode.registerExisting(conn,data.department_id||existing.department_id,nextDeptCode,nextYear,number);
     const changes=changesFor(existing,data);
     if(data.budget_amount!==undefined) {
      const delta=asCents(data.budget_amount)-asCents(existing.budget_amount);
      if(delta!==0)data.budget_remaining=money(asCents(existing.budget_remaining)+delta);
      if(plan)await allocationLedger(conn,existing,plan.changes,batchId,req);
      else if(delta!==0)await amountChangeLedger(conn,existing,asCents(data.budget_amount),batchId,req,entry.row);
     }
     const cols=Object.keys(data).filter(k=>k!=='id'&&k!=='budget_code');
     if(!Object.keys(changes).length&&!plan?.changes.length){skipped++;continue;}
     if(cols.length)await conn.query(`UPDATE master_budgets SET ${cols.map(c=>`\`${c}\`=?`).join(', ')},updated_at=NOW() WHERE id=?`,[...cols.map(c=>data[c]),existing.id]);
     await ActivityLogService.createActivityLog(conn,{req,module:'MASTER',entityType:'master_budgets',entityId:existing.id,action:'IMPORT_UPDATE',description:`Import update budget ${existing.budget_code}`,oldValues:Object.fromEntries(Object.entries(changes).map(([k,v])=>[k,v.from])),newValues:Object.fromEntries(Object.entries(changes).map(([k,v])=>[k,v.to])),metadata:{batch_id:batchId,file_name:file.originalname,sheet:entry.name,excel_row:entry.row,changed_fields:Object.keys(changes),periods:periodSummary(entry.allocations)}});
    } else {
     const code=BudgetCode.validateCode(data.budget_code,data.department_code_snapshot,data.company_code_snapshot,data.period_year);
     await BudgetCode.registerExisting(conn,data.department_id,data.department_code_snapshot,data.period_year,code);
     const cols=Object.keys(data),values=Object.values(data);
     const [inserted]=await conn.query(`INSERT INTO master_budgets (${cols.map(c=>`\`${c}\``).join(',')}) VALUES (${cols.map(()=>'?').join(',')})`,values);
     await ActivityLogService.createActivityLog(conn,{req,module:'MASTER',entityType:'master_budgets',entityId:inserted.insertId,action:'IMPORT_CREATE',description:`Import create budget ${data.budget_code}`,newValues:data,metadata:{batch_id:batchId,file_name:file.originalname,sheet:entry.name,excel_row:entry.row,periods:periodSummary(entry.allocations)}});
     // The earliest month is the opening amount; later months are recorded as increases in their own period.
     const [opening,...laterMonths]=entry.allocations;
     await allocationLedger(conn,{...data,id:inserted.insertId,budget_amount:money(opening.cents),budget_remaining:money(opening.cents)},laterMonths.map(a=>({...a,delta:a.cents})),batchId,req);
    }
   } else {
    const columns=Object.keys(data),values=Object.values(data);if(!columns.length){skipped++;continue;}
    if(existing){const changes=changesFor(existing,data);if(!Object.keys(changes).length){if(companiesAdded)applied++;else skipped++;continue;}
      const cols=columns.filter(c=>c!=='id'&&!schema.key.includes(c));if(!cols.length){if(companiesAdded)applied++;else skipped++;continue;}
      for(const field of Object.keys(changes))if(!cols.includes(field))delete changes[field];
      if(!Object.keys(changes).length){if(companiesAdded)applied++;else skipped++;continue;}
      await conn.query(`UPDATE \`${entry.table}\` SET ${cols.map(c=>`\`${c}\`=?`).join(',')} WHERE id=?`,[...cols.map(c=>data[c]),existing.id]);
      await ActivityLogService.createActivityLog(conn,{req,module:'MASTER',entityType:entry.table,entityId:existing.id,action:'IMPORT_UPDATE',description:`Import update ${entry.name}`,oldValues:Object.fromEntries(Object.entries(changes).map(([k,v])=>[k,v.from])),newValues:Object.fromEntries(Object.entries(changes).map(([k,v])=>[k,v.to])),metadata:{batch_id:batchId,file_name:file.originalname,sheet:entry.name,excel_row:entry.row}});
    }else{
      const [inserted]=await conn.query(`INSERT INTO \`${entry.table}\` (${columns.map(c=>`\`${c}\``).join(',')}) VALUES (${columns.map(()=>'?').join(',')})`,values);
      await ActivityLogService.createActivityLog(conn,{req,module:'MASTER',entityType:entry.table,entityId:inserted.insertId,action:'IMPORT_CREATE',description:`Import create ${entry.name}`,newValues:data,metadata:{batch_id:batchId,file_name:file.originalname,sheet:entry.name,excel_row:entry.row}});
      if(entry.name==='Vendors') {
        // Tanpa relasi company, vendor baru tidak tampil di daftar dan tidak bisa dipilih di FRP/RP.
        const vendorId=data.id||inserted.insertId;
        const companyIds=entry.companyIds.length?entry.companyIds:[String(req.user.company_id||'')];
        await logVendorLink(vendorId,await VendorImport.addCompanies(conn,vendorId,companyIds,req.user));
      }
    }
   }
   applied++;
  }
  await conn.query('INSERT INTO master_import_batches(id,group_code,import_mode,file_name,applied_count,skipped_count,actor_user_id,actor_name) VALUES(?,?,?,?,?,?,?,?)',[batchId,group,mode,file.originalname,applied,skipped,req.user.id,req.user.name||null]);
  await ActivityLogService.createActivityLog(conn,{req,module:'MASTER',entityType:'master_data_exchange',action:'IMPORT',description:`Import master group ${group}`,newValues:{group,mode,applied,skipped},metadata:{batch_id:batchId,file_name:file.originalname,sheets:info.report}});
  await conn.commit();return {batch_id:batchId,group,mode,applied,skipped,report:info.report};
 }catch(e){await conn.rollback();throw e;}finally{conn.release();}
}

module.exports={groups,buildWorkbook,validate,importWorkbook};
