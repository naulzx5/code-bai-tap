'use strict';

const path = require('node:path');
const express = require('express');

const { initDatabase } = require('./db');
const { createRoleRepository } = require('./repositories/role.repo');
const { createUserRepository } = require('./repositories/user.repo');
const { createStudentRepository } = require('./repositories/student.repo');
const { createAuthService } = require('./services/auth.service');
const { createRoleService } = require('./services/role.service');
const { createUserService } = require('./services/user.service');
const { createStudentService } = require('./services/student.service');
const { createAuthController } = require('./controllers/auth.controller');
const { createRoleController } = require('./controllers/role.controller');
const { createUserController } = require('./controllers/user.controller');
const { createStudentController } = require('./controllers/student.controller');
const { createAuthMiddleware } = require('./middlewares/auth');
const { createApiRouter } = require('./routes');
const { notFoundHandler, errorHandler } = require('./middlewares/errorHandler');

function createApp({ dbPath, uploadsDir, jwtSecret: customJwtSecret } = {}) {
  const dbContext = initDatabase({ dbPath, uploadsDir });
  const db = dbContext.db;
  const resolvedUploadsDir = dbContext.uploadsDir;
  const jwtSecret = customJwtSecret || dbContext.jwtSecret;

  const roleRepo = createRoleRepository(db);
  const userRepo = createUserRepository(db);
  const studentRepo = createStudentRepository(db);

  const authService = createAuthService(userRepo, { jwtSecret });
  const roleService = createRoleService(roleRepo);
  const userService = createUserService(userRepo, roleRepo);
  const studentService = createStudentService(studentRepo, { uploadsDir: resolvedUploadsDir });

  const authenticate = createAuthMiddleware(userRepo, { jwtSecret });

  const authController = createAuthController(authService);
  const roleController = createRoleController(roleService);
  const userController = createUserController(userService);
  const studentController = createStudentController(studentService);

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.use('/uploads', express.static(resolvedUploadsDir));
  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.use(
    '/api',
    createApiRouter({
      db,
      authenticate,
      authController,
      studentController,
      userController,
      roleController,
    })
  );

  app.use('/api', notFoundHandler);
  app.use(notFoundHandler);
  app.use(errorHandler);

  app.locals.db = db;
  app.locals.uploadsDir = resolvedUploadsDir;
  app.locals.close = () => {
    try {
      db.close();
    } catch {
      // Ignore already closed DB
    }
  };

  return app;
}

module.exports = {
  createApp,
};
