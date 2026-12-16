const { db } = require('../../config/database.config');
function bad(message) { const e=new Error(message);e.statusCode=400;throw e; }
function sequenceOf(code,deptCode,year) {
  const prefix=String(deptCode||'').trim().toUpperCase()+String(year).slice(-2);
  const match=String(code||'').toUpperCase().match(new RegExp('^'+prefix.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(\\d{2,})$'));
  return match ? Number(match[1]) : null;
}
function validateCode(code,deptCode,year) {
  const dc=String(deptCode||'').trim().toUpperCase();
  if(!/^[A-Z][A-Z0-9]{1,9}$/.test(dc))bad('Department code is invalid');
  const y=Number(year);
  if(!Number.isInteger(y)||y<2000||y>2099)bad('period_year must be 2000-2099 for budget code');
  const pattern=new RegExp('^'+dc+String(y).slice(-2)+'([0-9]{2,})$');
  const match=String(code||'').toUpperCase().match(pattern);
  if(!match||Number(match[1])<1||!Number.isSafeInteger(Number(match[1])))bad(`budget_code must follow ${dc}${String(y).slice(-2)}01 format`);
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
async function nextCode(conn,departmentId,deptCode,year) {
  let next=await lockSequence(conn,departmentId,year);
  const [rows]=await conn.query('SELECT budget_code FROM master_budgets WHERE department_id=? AND period_year=?',[departmentId,year]);
  for(const row of rows) {try {next=Math.max(next,validateCode(row.budget_code,deptCode,year));}catch(e){ /* legacy code: excluded */ }}
  next+=1;
  const code=String(deptCode).trim().toUpperCase()+String(year).slice(-2)+String(next).padStart(2,'0');
  await conn.query('UPDATE budget_code_sequences SET last_number=? WHERE department_id=? AND period_year=?',[next,departmentId,year]);
  return code;
}
module.exports={validateCode,registerExisting,nextCode};
