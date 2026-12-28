const express = require('express');
const router = express.Router();

const CurrencyController = require('../../controllers/master/currency.controller');
const { requireModulePermission } = require('../../middleware/modulePermission.middleware');

router.get(
  '/',
  CurrencyController.index
);

router.get(
  '/exchange-rates/latest',
  CurrencyController.latestRate
);

router.post(
  '/exchange-rates',
  requireModulePermission('MASTER_CURRENCY', 'create'),
  CurrencyController.createRate
);

router.post(
  '/exchange-rates/sync',
  requireModulePermission('MASTER_CURRENCY', 'create'),
  CurrencyController.syncRates
);

module.exports = router;
