'use strict';

const express = require('express');
const { requirePermission } = require('../middlewares/authorize');

function createRoleRouter(roleController) {
  const router = express.Router();

  router.get('/', requirePermission('role.read'), roleController.list);
  router.get('/:id', requirePermission('role.read'), roleController.getById);
  router.post('/', requirePermission('role.create'), roleController.create);
  router.put('/:id', requirePermission('role.update'), roleController.update);
  router.delete('/:id', requirePermission('role.delete'), roleController.remove);

  return router;
}

module.exports = {
  createRoleRouter,
};
