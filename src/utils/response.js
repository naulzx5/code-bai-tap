'use strict';

function sendSuccess(res, { statusCode = 200, message = 'Thành công', data = null, meta = null } = {}) {
  const payload = {
    success: true,
    message,
    data,
  };
  if (meta !== null) {
    payload.meta = meta;
  }
  return res.status(statusCode).json(payload);
}

function sendError(res, { statusCode = 500, code = null, message = 'Lỗi hệ thống', errors = null } = {}) {
  const payload = {
    success: false,
    message,
  };
  if (code) {
    payload.code = code;
  }
  if (errors !== null) {
    payload.errors = errors;
  }
  return res.status(statusCode).json(payload);
}

module.exports = {
  sendSuccess,
  sendError,
};
