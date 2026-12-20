'use strict';

const HttpError = require('../utils/httpError');
const { verifyJwt } = require('../utils/jwt');

function sanitizeHeaderValue(val) {
  return String(val || 'anonymous')
    .replace(/[\r\n\t\x00-\x1f\x7f]/g, '')
    .slice(0, 64);
}

function createAuthMiddleware(userRepo, { jwtSecret }) {
  return function authenticate(req, res, next) {
    const authHeader = req.headers.authorization || '';
    const [scheme, token] = authHeader.split(' ');

    if (scheme !== 'Bearer' || !token) {
      return next(new HttpError(401, 'Yêu cầu đăng nhập để truy cập tài nguyên này'));
    }

    const payload = verifyJwt(token, jwtSecret);
    if (!payload || !payload.sub) {
      return next(new HttpError(401, 'Token đăng nhập không hợp lệ hoặc đã hết hạn'));
    }

    const user = userRepo.findAuthContextById(Number(payload.sub));
    if (!user) {
      return next(new HttpError(401, 'Tài khoản không còn tồn tại trong hệ thống'));
    }

    res.setHeader('X-User', sanitizeHeaderValue(user.username));

    if (!user.is_active) {
      return next(
        new HttpError(403, 'Tài khoản đã bị khóa. Vui lòng liên hệ Quản trị viên.', {
          code: 'ACCOUNT_LOCKED',
        })
      );
    }

    req.user = user;
    return next();
  };
}

module.exports = {
  createAuthMiddleware,
  sanitizeHeaderValue,
};
