const express = require('express');
const router = express.Router();

const UserModulePermissionController = require('../../controllers/master/userModulePermission.controller');
const { requireModulePermission } = require('../../middleware/modulePermission.middleware');

router.get(
  '/',
  requireModulePermission('MASTER_PERMISSION', 'view'),
  UserModulePermissionController.index
);

router.get(
  '/grouped-by-user',
  requireModulePermission('MASTER_PERMISSION', 'view'),
  UserModulePermissionController.groupedByUser
);

router.get(
  '/grouped-by-module',
  requireModulePermission('MASTER_PERMISSION', 'view'),
  UserModulePermissionController.groupedByModule
);

// Izin modul milik user yang login sendiri; tidak butuh MASTER_PERMISSION.
router.get('/me', UserModulePermissionController.me);

router.get(
  '/:id',
  requireModulePermission('MASTER_PERMISSION', 'view'),
  UserModulePermissionController.show
);

router.post(
  '/',
  requireModulePermission('MASTER_PERMISSION', 'create'),
  UserModulePermissionController.store
);

router.put(
  '/:id',
  requireModulePermission('MASTER_PERMISSION', 'update'),
  UserModulePermissionController.update
);

router.patch(
  '/:id/status',
  requireModulePermission('MASTER_PERMISSION', 'deactivate'),
  UserModulePermissionController.updateStatus
);

module.exports = router;