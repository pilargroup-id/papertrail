const { db } = require('../../config/database.config');
function bad(message) { const e=new Error(message);e.statusCode=400;throw e; }
// Format: {department}-{company}-{YY}{sequence}, e.g. SIT-PLG-2601.
// Budgets created before the company segment keep their old code: {department}{YY}{sequence}, e.g. SIT2601.
function normalizeCode(value) {return String(value??'').replace(/\s+/g,'').toUpperCase();}
function escapeRegExp(value) {return value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
function companySegment(companyCode) {
  const cc=normalizeCode(companyCode);
  if(!cc)bad('Company code is empty in central directory');
  if(cc.length>10)bad('Company code exceeds 10 characters');
  return cc;
}
/** Sequence number of any code (old or new format) owned by a department/year, or null. */
function sequenceOf(code,deptCode,year) {
  const pattern=new RegExp('^'+escapeRegExp(normalizeCode(deptCode))+'(?:-.+-)?'+String(year).slice(-2)+'([0-9]{2,})$');
  const match=String(code||'').toUpperCase().match(pattern);
  const number=match?Number(match[1]):NaN;
  return Number.isSafeInteger(number)?number:null;
}
/** allowLegacy: only for budgets already stored, new budgets must use the current format. */
function validateCode(code,deptCode,companyCode,year,{allowLegacy=false}={}) {
  const dc=normalizeCode(deptCode);
  if(!/^[A-Z][A-Z0-9]{1,9}$/.test(dc))bad('Department code is invalid');
  const y=Number(year);
  if(!Number.isInteger(y)||y<2000||y>2099)bad('period_year must be 2000-2099 for budget code');
  const yy=String(y).slice(-2),value=String(code||'').toUpperCase();
  const legacy=allowLegacy?value.match(new RegExp('^'+dc+yy+'([0-9]{2,})$')):null;
  const prefix=legacy?'':`${dc}-${companySegment(companyCode)}-${yy}`;
  const match=legacy||value.match(new RegExp('^'+escapeRegExp(prefix)+'([0-9]{2,})$'));
  if(!match||Number(match[1])<1||!Number.isSafeInteger(Number(match[1])))bad(`budget_code must follow ${prefix||dc+yy}01 format`);
  return Number(match[1]);
}
async function lockSequence(conn,departmentId,year) {
  await conn.query(`INSERT INTO budget_code_sequences (department_id,period_year,last_number) VALUES (?,?,0) ON DUPLICATE KEY UPDATE department_id=VALUES(department_id)`,[departmentId,year]);
  const [rows]=await conn.query('SELECT last_number FROM budget_code_sequences WHERE department_id=? AND period_year=? FOR UPDATE',[departmentId,year]);
  return Number(rows[0].last_number);
}
async function registerExisting(conn,departmentId,deptCode,year,number) {
  const current=await lockSequence(conn,departmentId,year);
  if(number>current)await conn.query('UPDATE budget_code_sequences SET last_number=? WHERE department_id=? AND period_year=?',[number,departmentId,year]);
}
async function nextCode(conn,departmentId,deptCode,companyCode,year) {
  const company=companySegment(companyCode);
  let next=await lockSequence(conn,departmentId,year);
  const [rows]=await conn.query('SELECT budget_code FROM master_budgets WHERE department_id=? AND period_year=?',[departmentId,year]);
  for(const row of rows)next=Math.max(next,sequenceOf(row.budget_code,deptCode,year)??0);
  next+=1;
  const code=`${normalizeCode(deptCode)}-${company}-${String(year).slice(-2)}${String(next).padStart(2,'0')}`;
  await conn.query('UPDATE budget_code_sequences SET last_number=? WHERE department_id=? AND period_year=?',[next,departmentId,year]);
  return code;
}
module.exports={validateCode,registerExisting,nextCode};
