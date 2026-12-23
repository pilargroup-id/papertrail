const R = require('../../utils/response.util');
const BudgetService = require('../../services/master/budget.service');

async function index(req, res, next) {
  try {
    const result = await BudgetService.getBudgets(req.query);

    return R.paginated(res, result.rows, result.meta, 'Budgets retrieved');
  } catch (err) {
    return next(err);
  }
}

async function show(req, res, next) {
  try {
    const budget = await BudgetService.getBudgetById(req.params.id);

    return R.ok(res, budget, 'Budget retrieved');
  } catch (err) {
    return next(err);
  }
}

async function store(req, res, next) {
  try {
    const budget = await BudgetService.createBudget(req.body, req);

    return R.created(res, budget, 'Budget created');
  } catch (err) {
    return next(err);
  }
}

async function update(req, res, next) {
  try {
    const budget = await BudgetService.updateBudget(
      req.params.id,
      req.body,
      req
    );

    return R.ok(res, budget, 'Budget updated');
  } catch (err) {
    return next(err);
  }
}

async function updateStatus(req, res, next) {
  try {
    const budget = await BudgetService.updateBudgetStatus(
      req.params.id,
      req.body,
      req
    );

    return R.ok(res, budget, 'Budget status updated');
  } catch (err) {
    return next(err);
  }
}

const BudgetMovement = require('../../services/master/budgetMovement.service');
async function transfer(req,res,next) {try {return R.created(res,await BudgetMovement.transfer(req.body,req),'Budget transferred');}catch(e){next(e);}}
async function adjust(req,res,next) {try {return R.created(res,await BudgetMovement.adjust(req.params.id,req.body,req),'Budget adjusted');}catch(e){next(e);}}
async function transactions(req,res,next) {try {const {rows,meta}=await BudgetMovement.history(req.query);return R.paginated(res,rows,meta,'Budget transactions retrieved');}catch(e){next(e);}}
async function budgetTransactions(req,res,next) {try {const {rows,meta}=await BudgetMovement.history({...req.query,budget_id:req.params.id});return R.paginated(res,rows,meta,'Budget transactions retrieved');}catch(e){next(e);}}
const BudgetPeriod = require('../../services/budget/budgetPeriod.service');
async function usagePeriods(req,res,next) {try {return R.ok(res,await BudgetPeriod.getBudgetUsageByPeriod(req.params.id,req.query),'Budget usage per period retrieved');}catch(e){next(e);}}
const BudgetPeriodExport = require('../../services/master/budgetPeriodExport.service');
async function exportPeriod(req,res,next) {
  try {
    const {buffer,fileName}=await BudgetPeriodExport.buildPeriodWorkbook(req.query,req);
    res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition',`attachment; filename="${fileName}"`);
    return res.send(buffer);
  } catch (e) { next(e); }
}
const TargetBudget = require('../../services/budget/budgetTarget.service');
async function targetOptions(req,res,next) {
  try { return R.ok(res, await TargetBudget.getTargetOptions(req.query,req.user), 'Target departments retrieved'); }
  catch(e) { return next(e); }
}
async function eligible(req,res,next) {
  try { const result=await TargetBudget.getEligibleBudgets(req.query,req.user);
    return R.paginated(res,result.rows,result.meta,'Eligible budgets retrieved'); }
  catch(e) { return next(e); }
}
module.exports = {
  targetOptions, eligible,
  exportPeriod,
  transfer, adjust, transactions, budgetTransactions, usagePeriods,
  index,
  show,
  store,
  update,
  updateStatus,
};