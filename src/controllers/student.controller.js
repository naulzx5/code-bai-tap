'use strict';

const asyncHandler = require('../middlewares/asyncHandler');
const { parsePositiveInt, parsePagination } = require('../utils/validator');
const { sendSuccess } = require('../utils/response');

function createStudentController(studentService) {
  const list = asyncHandler(async (req, res) => {
    const { page, pageSize } = parsePagination(req.query);
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'id';
    const sortOrder = typeof req.query.sortOrder === 'string' ? req.query.sortOrder : 'desc';

    const result = studentService.list({ q, page, pageSize, sortBy, sortOrder });
    return sendSuccess(res, {
      message: 'Lấy danh sách sinh viên thành công',
      data: result.items,
      meta: result.meta,
    });
  });

  const getById = asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'id');
    const data = studentService.getById(id);
    return sendSuccess(res, {
      message: 'Lấy chi tiết sinh viên thành công',
      data,
    });
  });

  const create = asyncHandler(async (req, res) => {
    const data = studentService.create(req.body || {}, req.file || null);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Thêm sinh viên thành công',
      data,
    });
  });

  const update = asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'id');
    const data = studentService.update(id, req.body || {}, req.file || null);
    return sendSuccess(res, {
      message: 'Cập nhật sinh viên thành công',
      data,
    });
  });

  const remove = asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'id');
    const data = studentService.remove(id);
    return sendSuccess(res, {
      message: 'Xóa sinh viên thành công',
      data,
    });
  });

  const bulkDelete = asyncHandler(async (req, res) => {
    const deleted = studentService.bulkDelete((req.body || {}).ids);
    return sendSuccess(res, {
      message: `Đã xóa ${deleted.length} sinh viên`,
      data: {
        deletedCount: deleted.length,
        items: deleted,
      },
    });
  });

  const bulkCopy = asyncHandler(async (req, res) => {
    const copied = studentService.bulkCopy((req.body || {}).ids);
    return sendSuccess(res, {
      statusCode: 201,
      message: `Đã sao chép ${copied.length} sinh viên`,
      data: {
        copiedCount: copied.length,
        items: copied,
      },
    });
  });

  const exportFile = asyncHandler(async (req, res) => {
    const format = typeof req.query.format === 'string' ? req.query.format : 'xlsx';
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const result = await studentService.exportStudents({ format, q });

    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    return res.status(200).send(result.buffer);
  });

  const downloadTemplate = asyncHandler(async (req, res) => {
    const format = typeof req.query.format === 'string' ? req.query.format : 'xlsx';
    const result = await studentService.buildTemplate({ format });

    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    return res.status(200).send(result.buffer);
  });

  const importFile = asyncHandler(async (req, res) => {
    const result = await studentService.importStudents(req.file || null);
    return sendSuccess(res, {
      statusCode: 201,
      message: `Đã nhập thành công ${result.importedCount} sinh viên`,
      data: result,
    });
  });

  return {
    list,
    getById,
    create,
    update,
    remove,
    bulkDelete,
    bulkCopy,
    exportFile,
    downloadTemplate,
    importFile,
  };
}

module.exports = {
  createStudentController,
};
