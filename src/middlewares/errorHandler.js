'use strict';

const multer = require('multer');
const HttpError = require('../utils/httpError');
const { sendError } = require('../utils/response');

function notFoundHandler(req, res) {
  return sendError(res, {
    statusCode: 404,
    code: 'NOT_FOUND',
    message: `Không tìm thấy đường dẫn ${req.method} ${req.originalUrl}`,
  });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return sendError(res, {
        statusCode: 400,
        code: 'FILE_TOO_LARGE',
        message: 'Kích thước tệp vượt quá giới hạn cho phép (tối đa 5 MB)',
      });
    }
    return sendError(res, {
      statusCode: 400,
      code: 'UPLOAD_ERROR',
      message: `Lỗi tải tệp lên: ${err.message}`,
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return sendError(res, {
      statusCode: 400,
      code: 'INVALID_JSON',
      message: 'JSON body không đúng cú pháp',
    });
  }

  if (err instanceof HttpError) {
    return sendError(res, {
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      errors: err.errors,
    });
  }

  if (err && (err.code === 'ERR_SQLITE_ERROR' || String(err.message || '').includes('UNIQUE constraint'))) {
    if (String(err.message || '').includes('UNIQUE constraint failed')) {
      return sendError(res, {
        statusCode: 409,
        code: 'DUPLICATE',
        message: 'Dữ liệu bị trùng lặp giá trị duy nhất trong CSDL',
      });
    }
    if (String(err.message || '').includes('FOREIGN KEY constraint failed')) {
      return sendError(res, {
        statusCode: 409,
        code: 'FOREIGN_KEY',
        message: 'Không thể thực hiện do ràng buộc dữ liệu liên quan',
      });
    }
  }

  console.error('[Unhandled Error]:', err);
  return sendError(res, {
    statusCode: 500,
    code: 'INTERNAL_ERROR',
    message: 'Lỗi máy chủ nội bộ',
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
