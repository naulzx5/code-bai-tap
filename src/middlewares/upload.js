'use strict';

const multer = require('multer');

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const memoryStorage = multer.memoryStorage();

const uploadAvatar = multer({
  storage: memoryStorage,
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
}).single('avatar');

const uploadImportFile = multer({
  storage: memoryStorage,
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
}).single('file');

module.exports = {
  MAX_UPLOAD_BYTES,
  uploadAvatar,
  uploadImportFile,
};
