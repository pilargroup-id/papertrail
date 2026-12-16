const { db }=require('../../config/database.config');
const ActivityLog=require('../activity/activityLog.service');
const { isItDepartmentUser }=require('../../utils/itUser.util');
function forbidden(message='Budget import permission denied') {const e=new Error(message);e.statusCode=403;throw e;}
function requireAdmin(req) {if(!isItDepartmentUser(req.user))forbidden('Only IT can manage budget import users');}
async function authorize(req) {
  if(!req.user?.id)forbidden();
  const [rows]=await db.query('SELECT user_id FROM master_budget_import_users WHERE user_id=? AND is_active=1 LIMIT 1',[req.user.id]);
  if(!rows.length)forbidden('User is not registered to import Budgets');
}
async function list(req) {requireAdmin(req);const [rows]=await db.query('SELECT * FROM master_budget_import_users ORDER BY granted_at DESC');return rows;}
async function set(req) {requireAdmin(req);const body=req.body||{};
  if(!/^[a-zA-Z0-9-]{1,36}$/.test(String(body.user_id||''))) {const e=new Error('user_id is required');e.statusCode=400;throw e;}
  const conn=await db.getConnection();try {await conn.beginTransaction();
  const [oldRows]=await conn.query('SELECT * FROM master_budget_import_users WHERE user_id=? FOR UPDATE',[body.user_id]);
  const active=Number(body.is_active)===0?0:1;
  await conn.query(`INSERT INTO master_budget_import_users(user_id,username_snapshot,name_snapshot,is_active,granted_by_user_id)
  VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE username_snapshot=VALUES(username_snapshot),name_snapshot=VALUES(name_snapshot),is_active=VALUES(is_active),granted_by_user_id=VALUES(granted_by_user_id),updated_at=NOW()`,[body.user_id,body.username||null,body.name||null,active,req.user.id]);
  await ActivityLog.createActivityLog(conn,{req,module:'MASTER',entityType:'master_budget_import_users',action:'IMPORT_PERMISSION_CHANGE',description:`Budget import access ${active?'grant':'revoke'} for ${body.user_id}`,oldValues:oldRows[0]||null,newValues:{user_id:body.user_id,is_active:active},metadata:{target_user_id:body.user_id}});
  await conn.commit();return {user_id:body.user_id,is_active:active};
  }catch(e){await conn.rollback();throw e;}finally{conn.release();}

}
module.exports={authorize,list,set};
