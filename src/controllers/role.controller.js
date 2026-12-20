'use strict';

const asyncHandler = require('../middlewares/asyncHandler');
const { parsePositiveInt, validateRolePayload } = require('../utils/validator');
const { sendSuccess } = require('../utils/response');

function createRoleController(roleService) {
  const listPermissions = asyncHandler(async (req, res) => {
    const data = roleService.listPermissions();
    return sendSuccess(res, {
      message: 'Lấy danh mục quyền thành công',
      data,
    });
  });

  const list = asyncHandler(async (req, res) => {
    const data = roleService.list();
    return sendSuccess(res, {
      message: 'Lấy danh sách vai trò thành công',
      data,
    });
  });

  const getById = asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'id');
    const data = roleService.getById(id);
    return sendSuccess(res, {
      message: 'Lấy chi tiết vai trò thành công',
      data,
    });
  });

  const create = asyncHandler(async (req, res) => {
    const payload = validateRolePayload(req.body, { isCreate: true });
    const data = roleService.create(payload);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Tạo vai trò thành công',
      data,
    });
  });

  const update = asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'id');
    const payload = validateRolePayload(req.body, { isCreate: false });
    const data = roleService.update(id, payload);
    return sendSuccess(res, {
      message: 'Cập nhật vai trò và phân quyền thành công',
      data,
    });
  });

  const remove = asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'id');
    const data = roleService.remove(id);
    return sendSuccess(res, {
      message: 'Xóa vai trò thành công',
      data,
    });
  });

  return {
    listPermissions,
    list,
    getById,
    create,
    update,
    remove,
  };
}

module.exports = {
  createRoleController,
};
