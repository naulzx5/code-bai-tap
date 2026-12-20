'use strict';

const express = require('express');

function createAuthRouter(authController, authenticate) {
  const router = express.Router();

  router.post('/login', authController.login);
  router.get('/me', authenticate, authController.me);

  return router;
}

module.exports = {
  createAuthRouter,
};
