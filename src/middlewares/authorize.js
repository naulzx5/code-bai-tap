'use strict';

const HttpError = require('../utils/httpError');

function requirePermission(permissionCode) {
  return function authorize(req, res, next) {
    if (!req.user) {
      return next(new HttpError(401, 'Yêu cầu đăng nhập'));
    }
    const permissions = Array.isArray(req.user.permissions) ? req.user.permissions : [];
    if (!permissions.includes(permissionCode)) {
      return next(
        new HttpError(
          403,
          `Bạn không có quyền thực hiện thao tác này (thiếu quyền "${permissionCode}")`,
          { code: 'FORBIDDEN' }
        )
      );
    }
    return next();
  };
}

module.exports = {
  requirePermission,
};
