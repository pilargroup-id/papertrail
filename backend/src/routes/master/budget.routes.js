const express = require('express');
const router = express.Router();

const BudgetController = require('../../controllers/master/budget.controller');
const { requireModulePermission } = require('../../middleware/modulePermission.middleware');

router.get(
  '/',
  BudgetController.index
);

router.get('/target-options', BudgetController.targetOptions);
router.get('/eligible', BudgetController.eligible);

router.get('/export-period',requireModulePermission('MASTER_BUDGET','view'),BudgetController.exportPeriod);
router.get('/transactions',requireModulePermission('MASTER_BUDGET','view'),BudgetController.transactions);
router.get('/:id/transactions',requireModulePermission('MASTER_BUDGET','view'),BudgetController.budgetTransactions);
router.get('/:id/usage-periods',requireModulePermission('MASTER_BUDGET','view'),BudgetController.usagePeriods);
router.post('/transfer',requireModulePermission('MASTER_BUDGET','update'),BudgetController.transfer);
router.post('/:id/adjust',requireModulePermission('MASTER_BUDGET','update'),BudgetController.adjust);

router.get(
  '/:id',
  BudgetController.show
);

router.post(
  '/',
  requireModulePermission('MASTER_BUDGET', 'create'),
  BudgetController.store
);

router.put(
  '/:id',
  requireModulePermission('MASTER_BUDGET', 'update'),
  BudgetController.update
);

router.patch(
  '/:id/status',
  requireModulePermission('MASTER_BUDGET', 'deactivate'),
  BudgetController.updateStatus
);

module.exports = router;