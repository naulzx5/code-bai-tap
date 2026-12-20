'use strict';

const {
  SYSTEM_ADMIN_ROLE_CODE,
  PERMISSION_MODULES,
  PERMISSION_ACTIONS,
  ALL_PERMISSION_CODES,
} = require('../constants/permissions');
const HttpError = require('../utils/httpError');

function createRoleService(roleRepo) {
  function listPermissions() {
    return {
      modules: PERMISSION_MODULES,
      actions: PERMISSION_ACTIONS,
      permissions: roleRepo.findAllPermissions(),
    };
  }

  function list() {
    return roleRepo.findAll();
  }

  function getById(id) {
    const role = roleRepo.findById(id);
    if (!role) {
      throw new HttpError(404, `Không tìm thấy vai trò với id = ${id}`);
    }
    return role;
  }

  function validatePermissionCodes(codes) {
    if (!codes) return [];
    const invalid = codes.filter((c) => !ALL_PERMISSION_CODES.includes(c));
    if (invalid.length > 0) {
      throw new HttpError(400, `Mã quyền không hợp lệ: ${invalid.join(', ')}`);
    }
    return codes;
  }

  function create(payload) {
    const existing = roleRepo.findByCode(payload.code);
    if (existing) {
      throw new HttpError(409, `Mã vai trò "${payload.code}" đã tồn tại`);
    }
    const permissions = validatePermissionCodes(payload.permissions);
    return roleRepo.create({
      code: payload.code,
      name: payload.name,
      description: payload.description || '',
      permissions,
    });
  }

  function update(id, payload) {
    const existing = roleRepo.findById(id);
    if (!existing) {
      throw new HttpError(404, `Không tìm thấy vai trò với id = ${id}`);
    }

    if (existing.is_system || existing.code === SYSTEM_ADMIN_ROLE_CODE) {
      throw new HttpError(
        403,
        'Vai trò hệ thống "Quản trị viên" bị khóa, không được phép chỉnh sửa',
        { code: 'SYSTEM_ROLE_LOCKED' }
      );
    }

    const permissions =
      payload.permissions !== undefined
        ? validatePermissionCodes(payload.permissions)
        : undefined;

    return roleRepo.update(id, {
      name: payload.name,
      description: payload.description,
      permissions,
    });
  }

  function remove(id) {
    const existing = roleRepo.findById(id);
    if (!existing) {
      throw new HttpError(404, `Không tìm thấy vai trò với id = ${id}`);
    }

    if (existing.is_system || existing.code === SYSTEM_ADMIN_ROLE_CODE) {
      throw new HttpError(
        403,
        'Vai trò hệ thống "Quản trị viên" bị khóa, không được phép xóa',
        { code: 'SYSTEM_ROLE_LOCKED' }
      );
    }

    const userCount = roleRepo.countUsers(id);
    if (userCount > 0) {
      throw new HttpError(
        409,
        `Không thể xóa vai trò "${existing.name}" vì đang có ${userCount} tài khoản sử dụng`
      );
    }

    return roleRepo.remove(id);
  }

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
  createRoleService,
};
