'use strict';

function createUserRepository(db) {
  function getPermissionsForRoleId(roleId) {
    const rows = db
      .prepare(
        `
        SELECT p.code
        FROM role_permissions rp
        INNER JOIN permissions p ON p.id = rp.permission_id
        WHERE rp.role_id = ?
        ORDER BY p.id ASC
      `
      )
      .all(roleId);
    return rows.map((row) => row.code);
  }

  function findAuthUserByUsername(username) {
    const row = db
      .prepare(
        `
        SELECT
          u.id, u.username, u.password_hash, u.full_name, u.email, u.role_id, u.is_active,
          r.code AS role_code, r.name AS role_name, r.is_system AS is_system_role
        FROM users u
        INNER JOIN roles r ON r.id = u.role_id
        WHERE u.username = ?
      `
      )
      .get(username);
    if (!row) return null;
    return {
      ...row,
      is_active: Boolean(row.is_active),
      is_system_role: Boolean(row.is_system_role),
      permissions: getPermissionsForRoleId(row.role_id),
    };
  }

  function findAuthContextById(id) {
    const row = db
      .prepare(
        `
        SELECT
          u.id, u.username, u.full_name, u.email, u.role_id, u.is_active,
          r.code AS role_code, r.name AS role_name, r.is_system AS is_system_role
        FROM users u
        INNER JOIN roles r ON r.id = u.role_id
        WHERE u.id = ?
      `
      )
      .get(id);
    if (!row) return null;
    return {
      ...row,
      is_active: Boolean(row.is_active),
      is_system_role: Boolean(row.is_system_role),
      permissions: getPermissionsForRoleId(row.role_id),
    };
  }

  function findAll() {
    const rows = db
      .prepare(
        `
        SELECT
          u.id, u.username, u.full_name, u.email, u.role_id, u.is_active,
          u.created_at, u.updated_at,
          r.code AS role_code, r.name AS role_name
        FROM users u
        INNER JOIN roles r ON r.id = u.role_id
        ORDER BY u.id ASC
      `
      )
      .all();
    return rows.map((row) => ({
      ...row,
      is_active: Boolean(row.is_active),
    }));
  }

  function findById(id) {
    const row = db
      .prepare(
        `
        SELECT
          u.id, u.username, u.full_name, u.email, u.role_id, u.is_active,
          u.created_at, u.updated_at,
          r.code AS role_code, r.name AS role_name
        FROM users u
        INNER JOIN roles r ON r.id = u.role_id
        WHERE u.id = ?
      `
      )
      .get(id);
    if (!row) return null;
    return {
      ...row,
      is_active: Boolean(row.is_active),
    };
  }

  function create({ username, password_hash, full_name, email = null, role_id, is_active = 1 }) {
    const info = db
      .prepare(
        `
        INSERT INTO users (username, password_hash, full_name, email, role_id, is_active)
        VALUES (?, ?, ?, ?, ?, ?)
      `
      )
      .run(username, password_hash, full_name, email, role_id, is_active ? 1 : 0);
    return findById(Number(info.lastInsertRowid));
  }

  function update(id, data) {
    const allowed = ['full_name', 'email', 'role_id', 'is_active', 'password_hash'];
    const sets = [];
    const params = [];

    for (const field of allowed) {
      if (Object.prototype.hasOwnProperty.call(data, field)) {
        sets.push(`${field} = ?`);
        params.push(field === 'is_active' ? (data[field] ? 1 : 0) : data[field]);
      }
    }

    if (sets.length === 0) {
      return findById(id);
    }

    sets.push("updated_at = datetime('now')");
    params.push(id);
    db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).run(...params);
    return findById(id);
  }

  function countActiveAdmins(excludeUserId = null) {
    const sql =
      excludeUserId !== null
        ? `
          SELECT COUNT(*) AS count
          FROM users u
          INNER JOIN roles r ON r.id = u.role_id
          WHERE r.code = 'admin' AND u.is_active = 1 AND u.id != ?
        `
        : `
          SELECT COUNT(*) AS count
          FROM users u
          INNER JOIN roles r ON r.id = u.role_id
          WHERE r.code = 'admin' AND u.is_active = 1
        `;
    const row = excludeUserId !== null ? db.prepare(sql).get(excludeUserId) : db.prepare(sql).get();
    return row ? row.count : 0;
  }

  function remove(id) {
    const existing = findById(id);
    if (!existing) return null;
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    return existing;
  }

  return {
    findAuthUserByUsername,
    findAuthContextById,
    findAll,
    findById,
    create,
    update,
    countActiveAdmins,
    remove,
  };
}

module.exports = {
  createUserRepository,
};
