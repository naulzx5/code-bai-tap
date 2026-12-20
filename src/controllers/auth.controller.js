'use strict';

const asyncHandler = require('../middlewares/asyncHandler');
const { sanitizeHeaderValue } = require('../middlewares/auth');
const { sendSuccess } = require('../utils/response');

function createAuthController(authService) {
  const login = asyncHandler(async (req, res) => {
    const body = req.body || {};
    const attemptedUser = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    if (attemptedUser) {
      res.setHeader('X-User', sanitizeHeaderValue(attemptedUser));
    }

    const result = authService.login({
      username: body.username,
      password: body.password,
    });

    res.setHeader('X-User', sanitizeHeaderValue(result.user.username));
    return sendSuccess(res, {
      message: 'Đăng nhập thành công',
      data: result,
    });
  });

  const me = asyncHandler(async (req, res) => {
    const user = authService.getMe(req.user);
    return sendSuccess(res, {
      message: 'Lấy thông tin tài khoản thành công',
      data: user,
    });
  });

  return {
    login,
    me,
  };
}

module.exports = {
  createAuthController,
};
