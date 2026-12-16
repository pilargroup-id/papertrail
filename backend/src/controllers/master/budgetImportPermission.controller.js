const R=require('../../utils/response.util');
const S=require('../../services/master/budgetImportPermission.service');
async function list(req,res,next){try{return R.ok(res,await S.list(req));}catch(e){next(e);}}
async function set(req,res,next){try{return R.ok(res,await S.set(req));}catch(e){next(e);}}
module.exports={list,set};
