'use strict';

const express = require('express');
const { requirePermission } = require('../middlewares/authorize');
const { createAuthRouter } = require('./auth.routes');
const { createStudentRouter } = require('./student.routes');
const { createUserRouter } = require('./user.routes');
const { createRoleRouter } = require('./role.routes');
const { sendSuccess } = require('../utils/response');

function createApiRouter({
  db,
  authenticate,
  authController,
  studentController,
  userController,
  roleController,
}) {
  const router = express.Router();

  router.get('/health', (req, res) => {
    const row = db.prepare("SELECT datetime('now') AS server_time").get();
    return sendSuccess(res, {
      message: 'API và SQLite đang hoạt động bình thường',
      data: {
        status: 'ok',
        database: 'sqlite',
        serverTime: row ? row.server_time : new Date().toISOString(),
      },
    });
  });

  router.use('/auth', createAuthRouter(authController, authenticate));
  router.use('/students', authenticate, createStudentRouter(studentController));
  router.use('/users', authenticate, createUserRouter(userController));
  router.use('/roles', authenticate, createRoleRouter(roleController));
  router.get('/permissions', authenticate, requirePermission('role.read'), roleController.listPermissions);

  return router;
}

module.exports = {
  createApiRouter,
};
