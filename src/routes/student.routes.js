'use strict';

const express = require('express');
const { requirePermission } = require('../middlewares/authorize');
const { uploadAvatar, uploadImportFile } = require('../middlewares/upload');

function createStudentRouter(studentController) {
  const router = express.Router();

  router.get('/template', requirePermission('student.import'), studentController.downloadTemplate);
  router.get('/export', requirePermission('student.export'), studentController.exportFile);
  router.post(
    '/import',
    requirePermission('student.import'),
    uploadImportFile,
    studentController.importFile
  );
  router.post('/bulk-copy', requirePermission('student.create'), studentController.bulkCopy);
  router.post('/bulk-delete', requirePermission('student.delete'), studentController.bulkDelete);

  router.get('/', requirePermission('student.read'), studentController.list);
  router.get('/:id', requirePermission('student.read'), studentController.getById);
  router.post('/', requirePermission('student.create'), uploadAvatar, studentController.create);
  router.put('/:id', requirePermission('student.update'), uploadAvatar, studentController.update);
  router.delete('/:id', requirePermission('student.delete'), studentController.remove);

  return router;
}

module.exports = {
  createStudentRouter,
};
