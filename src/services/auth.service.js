'use strict';

const HttpError = require('../utils/httpError');
const { verifyPassword } = require('../utils/password');
const { signJwt } = require('../utils/jwt');

function createAuthService(userRepo, { jwtSecret }) {
  function login({ username, password }) {
    const cleanUsername = typeof username === 'string' ? username.trim().toLowerCase() : '';
    const cleanPassword = typeof password === 'string' ? password : '';

    if (!cleanUsername || !cleanPassword) {
      throw new HttpError(400, 'Vui lòng nhập tên đăng nhập và mật khẩu', {
        errors: [
          ...(!cleanUsername ? [{ field: 'username', message: 'Tên đăng nhập là bắt buộc' }] : []),
          ...(!cleanPassword ? [{ field: 'password', message: 'Mật khẩu là bắt buộc' }] : []),
        ],
      });
    }

    const user = userRepo.findAuthUserByUsername(cleanUsername);
    if (!user || !verifyPassword(cleanPassword, user.password_hash)) {
      throw new HttpError(401, 'Tên đăng nhập hoặc mật khẩu không chính xác');
    }

    if (!user.is_active) {
      throw new HttpError(403, 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ Quản trị viên.', {
        code: 'ACCOUNT_LOCKED',
      });
    }

    const token = signJwt(
      {
        sub: user.id,
        username: user.username,
      },
      jwtSecret
    );

    const { password_hash: _ignored, ...safeUser } = user;
    return {
      token,
      user: safeUser,
    };
  }

  function getMe(user) {
    return user;
  }

  return {
    login,
    getMe,
  };
}

module.exports = {
  createAuthService,
};
