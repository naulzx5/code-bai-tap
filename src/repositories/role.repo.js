'use strict';

const { withTransaction } = require('../db/connection');

function createRoleRepository(db) {
  function attachPermissions(roleRows) {
    if (roleRows.length === 0) return [];
    const roleIds = roleRows.map((r) => r.id);
    const placeholders = roleIds.map(() => '?').join(', ');
    const rows = db
      .prepare(
        `
        SELECT rp.role_id, p.code
        FROM role_permissions rp
        INNER JOIN permissions p ON p.id = rp.permission_id
        WHERE rp.role_id IN (${placeholders})
        ORDER BY p.id ASC
      `
      )
      .all(...roleIds);

    const byRole = new Map();
    for (const row of rows) {
      if (!byRole.has(row.role_id)) byRole.set(row.role_id, []);
      byRole.get(row.role_id).push(row.code);
    }

    return roleRows.map((r) => ({
      ...r,
      is_system: Boolean(r.is_system),
      permissions: byRole.get(r.id) || [],
    }));
  }

  function findAllPermissions() {
    return db
      .prepare('SELECT id, code, module, action, name, description FROM permissions ORDER BY id ASC')
      .all();
  }

  function findAll() {
    const roles = db
      .prepare(
        `
        SELECT
          r.id, r.code, r.name, r.description, r.is_system, r.created_at, r.updated_at,
          COUNT(u.id) AS user_count
        FROM roles r
        LEFT JOIN users u ON u.role_id = r.id
        GROUP BY r.id
        ORDER BY r.id ASC
      `
      )
      .all();
    return attachPermissions(roles);
  }

  function findById(id) {
    const role = db
      .prepare(
        `
        SELECT
          r.id, r.code, r.name, r.description, r.is_system, r.created_at, r.updated_at,
          COUNT(u.id) AS user_count
        FROM roles r
        LEFT JOIN users u ON u.role_id = r.id
        WHERE r.id = ?
        GROUP BY r.id
      `
      )
      .get(id);
    if (!role) return null;
    return attachPermissions([role])[0];
  }

  function findByCode(code) {
    const role = db
      .prepare(
        `
        SELECT
          r.id, r.code, r.name, r.description, r.is_system, r.created_at, r.updated_at,
          COUNT(u.id) AS user_count
        FROM roles r
        LEFT JOIN users u ON u.role_id = r.id
        WHERE r.code = ?
        GROUP BY r.id
      `
      )
      .get(code);
    if (!role) return null;
    return attachPermissions([role])[0];
  }

  function resolvePermissionIds(permissionCodes) {
    if (!permissionCodes || permissionCodes.length === 0) return [];
    const placeholders = permissionCodes.map(() => '?').join(', ');
    const rows = db
      .prepare(`SELECT id, code FROM permissions WHERE code IN (${placeholders})`)
      .all(...permissionCodes);
    return rows;
  }

  function create({ code, name, description = '', permissions = [] }) {
    const createdId = withTransaction(db, () => {
      const info = db
        .prepare(
          `
          INSERT INTO roles (code, name, description, is_system)
          VALUES (?, ?, ?, 0)
        `
        )
        .run(code, name, description);
      const roleId = Number(info.lastInsertRowid);

      const permRows = resolvePermissionIds(permissions);
      const insertPerm = db.prepare(
        'INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)'
      );
      for (const perm of permRows) {
        insertPerm.run(roleId, perm.id);
      }
      return roleId;
    });

    return findById(createdId);
  }

  function update(id, { name, description, permissions }) {
    withTransaction(db, () => {
      const sets = [];
      const params = [];

      if (name !== undefined) {
        sets.push('name = ?');
        params.push(name);
      }
      if (description !== undefined) {
        sets.push('description = ?');
        params.push(description);
      }
      if (sets.length > 0) {
        sets.push("updated_at = datetime('now')");
        params.push(id);
        db.prepare(`UPDATE roles SET ${sets.join(', ')} WHERE id = ?`).run(...params);
      }

      if (permissions !== undefined) {
        db.prepare('DELETE FROM role_permissions WHERE role_id = ?').run(id);
        const permRows = resolvePermissionIds(permissions);
        const insertPerm = db.prepare(
          'INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)'
        );
        for (const perm of permRows) {
          insertPerm.run(id, perm.id);
        }
        if (sets.length === 0) {
          db.prepare("UPDATE roles SET updated_at = datetime('now') WHERE id = ?").run(id);
        }
      }
    });

    return findById(id);
  }

  function countUsers(id) {
    const row = db.prepare('SELECT COUNT(*) AS count FROM users WHERE role_id = ?').get(id);
    return row ? row.count : 0;
  }

  function remove(id) {
    const existing = findById(id);
    if (!existing) return null;
    db.prepare('DELETE FROM roles WHERE id = ?').run(id);
    return existing;
  }

  return {
    findAllPermissions,
    findAll,
    findById,
    findByCode,
    create,
    update,
    countUsers,
    remove,
  };
}

module.exports = {
  createRoleRepository,
};
