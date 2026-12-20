'use strict';

const express = require('express');
const { requirePermission } = require('../middlewares/authorize');

function createUserRouter(userController) {
  const router = express.Router();

  router.get('/', requirePermission('user.read'), userController.list);
  router.get('/:id', requirePermission('user.read'), userController.getById);
  router.post('/', requirePermission('user.create'), userController.create);
  router.put('/:id', requirePermission('user.update'), userController.update);
  router.delete('/:id', requirePermission('user.delete'), userController.remove);

  return router;
}

module.exports = {
  createUserRouter,
};
