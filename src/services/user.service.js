'use strict';

const { SYSTEM_ADMIN_ROLE_CODE } = require('../constants/permissions');
const HttpError = require('../utils/httpError');
const { hashPassword } = require('../utils/password');

function createUserService(userRepo, roleRepo) {
  function list() {
    return userRepo.findAll();
  }

  function getById(id) {
    const user = userRepo.findById(id);
    if (!user) {
      throw new HttpError(404, `Không tìm thấy người dùng với id = ${id}`);
    }
    return user;
  }

  function create(payload) {
    const existing = userRepo.findAuthUserByUsername(payload.username);
    if (existing) {
      throw new HttpError(409, `Tên đăng nhập "${payload.username}" đã tồn tại`, [
        { field: 'username', message: 'Tên đăng nhập đã được sử dụng' },
      ]);
    }

    const role = roleRepo.findById(payload.role_id);
    if (!role) {
      throw new HttpError(404, `Không tìm thấy vai trò với id = ${payload.role_id}`);
    }

    return userRepo.create({
      username: payload.username,
      password_hash: hashPassword(payload.password),
      full_name: payload.full_name,
      email: payload.email ?? null,
      role_id: payload.role_id,
      is_active: payload.is_active ?? 1,
    });
  }

  function update(id, payload, actorUserId) {
    const existing = userRepo.findById(id);
    if (!existing) {
      throw new HttpError(404, `Không tìm thấy người dùng với id = ${id}`);
    }

    let nextRoleCode = existing.role_code;
    if (payload.role_id !== undefined) {
      const targetRole = roleRepo.findById(payload.role_id);
      if (!targetRole) {
        throw new HttpError(404, `Không tìm thấy vai trò với id = ${payload.role_id}`);
      }
      nextRoleCode = targetRole.code;
    }

    const nextIsActive =
      payload.is_active !== undefined ? Boolean(payload.is_active) : existing.is_active;

    if (
      existing.role_code === SYSTEM_ADMIN_ROLE_CODE &&
      (nextRoleCode !== SYSTEM_ADMIN_ROLE_CODE || !nextIsActive)
    ) {
      const otherAdmins = userRepo.countActiveAdmins(id);
      if (otherAdmins === 0) {
        throw new HttpError(
          409,
          'Phải giữ lại ít nhất một tài khoản Quản trị viên đang hoạt động trong hệ thống'
        );
      }
    }

    if (actorUserId === id && payload.is_active !== undefined && !nextIsActive) {
      throw new HttpError(409, 'Không thể tự khóa tài khoản đang đăng nhập');
    }

    const updateData = {};
    if (payload.full_name !== undefined) updateData.full_name = payload.full_name;
    if (payload.email !== undefined) updateData.email = payload.email;
    if (payload.role_id !== undefined) updateData.role_id = payload.role_id;
    if (payload.is_active !== undefined) updateData.is_active = nextIsActive ? 1 : 0;
    if (payload.password !== undefined) updateData.password_hash = hashPassword(payload.password);

    return userRepo.update(id, updateData);
  }

  function remove(id, actorUserId) {
    const existing = userRepo.findById(id);
    if (!existing) {
      throw new HttpError(404, `Không tìm thấy người dùng với id = ${id}`);
    }

    if (actorUserId === id) {
      throw new HttpError(409, 'Không thể tự xóa tài khoản đang đăng nhập');
    }

    if (existing.role_code === SYSTEM_ADMIN_ROLE_CODE && existing.is_active) {
      const otherAdmins = userRepo.countActiveAdmins(id);
      if (otherAdmins === 0) {
        throw new HttpError(
          409,
          'Không thể xóa tài khoản Quản trị viên cuối cùng của hệ thống'
        );
      }
    }

    return userRepo.remove(id);
  }

  return {
    list,
    getById,
    create,
    update,
    remove,
  };
}

module.exports = {
  createUserService,
};
