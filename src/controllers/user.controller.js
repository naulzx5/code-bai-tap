'use strict';

const asyncHandler = require('../middlewares/asyncHandler');
const { parsePositiveInt, validateUserPayload } = require('../utils/validator');
const { sendSuccess } = require('../utils/response');

function createUserController(userService) {
  const list = asyncHandler(async (req, res) => {
    const data = userService.list();
    return sendSuccess(res, {
      message: 'Lấy danh sách người dùng thành công',
      data,
    });
  });

  const getById = asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'id');
    const data = userService.getById(id);
    return sendSuccess(res, {
      message: 'Lấy thông tin người dùng thành công',
      data,
    });
  });

  const create = asyncHandler(async (req, res) => {
    const payload = validateUserPayload(req.body, { isCreate: true });
    const data = userService.create(payload);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Tạo người dùng thành công',
      data,
    });
  });

  const update = asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'id');
    const payload = validateUserPayload(req.body, { isCreate: false });
    const data = userService.update(id, payload, req.user.id);
    return sendSuccess(res, {
      message: 'Cập nhật người dùng thành công',
      data,
    });
  });

  const remove = asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'id');
    const data = userService.remove(id, req.user.id);
    return sendSuccess(res, {
      message: 'Xóa người dùng thành công',
      data,
    });
  });

  return {
    list,
    getById,
    create,
    update,
    remove,
  };
}

module.exports = {
  createUserController,
};
