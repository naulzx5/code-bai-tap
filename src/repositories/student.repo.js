'use strict';

const { withTransaction } = require('../db/connection');
const { normalizeSearchText, buildStudentSearchText } = require('../utils/vietnamese');
const HttpError = require('../utils/httpError');

const PUBLIC_COLUMNS = `
  id, student_code, full_name, class_name, major, gender, dob,
  email, phone, notes, avatar_url, created_at, updated_at
`;

const SORTABLE_COLUMNS = {
  id: 'id',
  student_code: 'student_code',
  full_name: 'full_name',
  class_name: 'class_name',
  major: 'major',
  created_at: 'created_at',
};

function createStudentRepository(db) {
  function buildSearchWhere(q) {
    const normalized = normalizeSearchText(q);
    if (!normalized) {
      return { whereSql: '', params: [] };
    }
    const tokens = normalized.split(' ').filter(Boolean);
    const clauses = tokens.map(() => 'search_text LIKE ?');
    const params = tokens.map((token) => `%${token}%`);
    return {
      whereSql: `WHERE ${clauses.join(' AND ')}`,
      params,
    };
  }

  function findAll({ q = '', page = 1, pageSize = 10, sortBy = 'id', sortOrder = 'desc' } = {}) {
    const { whereSql, params } = buildSearchWhere(q);
    const offset = (page - 1) * pageSize;
    const orderCol = SORTABLE_COLUMNS[sortBy] || 'id';
    const orderDir = String(sortOrder).toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const countRow = db
      .prepare(`SELECT COUNT(*) AS total FROM students ${whereSql}`)
      .get(...params);

    const rows = db
      .prepare(
        `
        SELECT ${PUBLIC_COLUMNS}
        FROM students
        ${whereSql}
        ORDER BY ${orderCol} ${orderDir}
        LIMIT ? OFFSET ?
      `
      )
      .all(...params, pageSize, offset);

    return {
      rows,
      total: countRow.total,
    };
  }

  function findAllForExport({ q = '' } = {}) {
    const { whereSql, params } = buildSearchWhere(q);
    return db
      .prepare(
        `
        SELECT ${PUBLIC_COLUMNS}
        FROM students
        ${whereSql}
        ORDER BY id ASC
      `
      )
      .all(...params);
  }

  function findById(id) {
    return db.prepare(`SELECT ${PUBLIC_COLUMNS} FROM students WHERE id = ?`).get(id) || null;
  }

  function findByStudentCode(studentCode) {
    return (
      db
        .prepare(`SELECT ${PUBLIC_COLUMNS} FROM students WHERE LOWER(student_code) = LOWER(?)`)
        .get(studentCode) || null
    );
  }

  function findByEmail(email) {
    if (!email) return null;
    return (
      db
        .prepare(`SELECT ${PUBLIC_COLUMNS} FROM students WHERE LOWER(email) = LOWER(?)`)
        .get(email) || null
    );
  }

  function findAllCodesAndEmails() {
    const rows = db.prepare('SELECT id, student_code, email FROM students').all();
    const codes = new Set();
    const emails = new Set();
    for (const row of rows) {
      if (row.student_code) codes.add(row.student_code.toLowerCase());
      if (row.email) emails.add(row.email.toLowerCase());
    }
    return { codes, emails };
  }

  function generateCopyCode(baseCode, existingCodesLower) {
    const cleanBase = String(baseCode).replace(/-BS\d+$/i, '');
    let index = 1;
    while (index < 10000) {
      const suffix = `-BS${index}`;
      const maxBaseLen = 30 - suffix.length;
      const candidate = `${cleanBase.slice(0, maxBaseLen)}${suffix}`;
      if (!existingCodesLower.has(candidate.toLowerCase())) {
        existingCodesLower.add(candidate.toLowerCase());
        return candidate;
      }
      index += 1;
    }
    throw new HttpError(409, `Không thể tạo mã bản sao duy nhất cho ${baseCode}`);
  }

  function create(data) {
    const searchText = buildStudentSearchText(data);
    const info = db
      .prepare(
        `
        INSERT INTO students (
          student_code, full_name, class_name, major, gender, dob,
          email, phone, notes, avatar_url, search_text
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `
      )
      .run(
        data.student_code,
        data.full_name,
        data.class_name,
        data.major,
        data.gender ?? null,
        data.dob ?? null,
        data.email ?? null,
        data.phone ?? null,
        data.notes ?? null,
        data.avatar_url ?? null,
        searchText
      );
    return findById(Number(info.lastInsertRowid));
  }

  function update(id, data) {
    const existing = findById(id);
    if (!existing) return null;

    const merged = {
      ...existing,
      ...data,
    };
    const searchText = buildStudentSearchText(merged);

    db.prepare(
      `
      UPDATE students
      SET
        student_code = ?,
        full_name = ?,
        class_name = ?,
        major = ?,
        gender = ?,
        dob = ?,
        email = ?,
        phone = ?,
        notes = ?,
        avatar_url = ?,
        search_text = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `
    ).run(
      merged.student_code,
      merged.full_name,
      merged.class_name,
      merged.major,
      merged.gender ?? null,
      merged.dob ?? null,
      merged.email ?? null,
      merged.phone ?? null,
      merged.notes ?? null,
      merged.avatar_url ?? null,
      searchText,
      id
    );

    return findById(id);
  }

  function remove(id) {
    const existing = findById(id);
    if (!existing) return null;
    db.prepare('DELETE FROM students WHERE id = ?').run(id);
    return existing;
  }

  function bulkDelete(ids) {
    return withTransaction(db, () => {
      const selectStmt = db.prepare(`SELECT ${PUBLIC_COLUMNS} FROM students WHERE id = ?`);
      const deleteStmt = db.prepare('DELETE FROM students WHERE id = ?');
      const deleted = [];

      for (const id of ids) {
        const row = selectStmt.get(id);
        if (!row) {
          throw new HttpError(404, `Không tìm thấy sinh viên với id = ${id}. Đã hủy toàn bộ thao tác xóa.`);
        }
        deleteStmt.run(id);
        deleted.push(row);
      }
      return deleted;
    });
  }

  function bulkCopy(ids) {
    return withTransaction(db, () => {
      const selectStmt = db.prepare(`SELECT ${PUBLIC_COLUMNS} FROM students WHERE id = ?`);
      const insertStmt = db.prepare(`
        INSERT INTO students (
          student_code, full_name, class_name, major, gender, dob,
          email, phone, notes, avatar_url, search_text
        )
        VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)
      `);

      const { codes } = findAllCodesAndEmails();
      const copied = [];

      for (const id of ids) {
        const source = selectStmt.get(id);
        if (!source) {
          throw new HttpError(
            404,
            `Không tìm thấy sinh viên với id = ${id}. Đã hủy toàn bộ thao tác sao chép.`
          );
        }

        const newCode = generateCopyCode(source.student_code, codes);
        const newName = source.full_name.endsWith('(bản sao)')
          ? source.full_name
          : `${source.full_name} (bản sao)`;

        const candidateData = {
          student_code: newCode,
          full_name: newName.slice(0, 120),
          class_name: source.class_name,
          major: source.major,
          gender: source.gender,
          dob: source.dob,
          email: null,
          phone: source.phone,
          notes: source.notes,
          avatar_url: source.avatar_url,
        };
        const searchText = buildStudentSearchText(candidateData);

        const info = insertStmt.run(
          candidateData.student_code,
          candidateData.full_name,
          candidateData.class_name,
          candidateData.major,
          candidateData.gender,
          candidateData.dob,
          candidateData.phone,
          candidateData.notes,
          candidateData.avatar_url,
          searchText
        );
        copied.push(findById(Number(info.lastInsertRowid)));
      }

      return copied;
    });
  }

  function bulkInsert(records) {
    return withTransaction(db, () => {
      const insertStmt = db.prepare(`
        INSERT INTO students (
          student_code, full_name, class_name, major, gender, dob,
          email, phone, notes, avatar_url, search_text
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
      `);
      const inserted = [];
      for (const item of records) {
        const searchText = buildStudentSearchText(item);
        const info = insertStmt.run(
          item.student_code,
          item.full_name,
          item.class_name,
          item.major,
          item.gender ?? null,
          item.dob ?? null,
          item.email ?? null,
          item.phone ?? null,
          item.notes ?? null,
          searchText
        );
        inserted.push(findById(Number(info.lastInsertRowid)));
      }
      return inserted;
    });
  }

  function countAvatarReferences(avatarUrl) {
    if (!avatarUrl) return 0;
    const row = db
      .prepare('SELECT COUNT(*) AS count FROM students WHERE avatar_url = ?')
      .get(avatarUrl);
    return row ? row.count : 0;
  }

  return {
    findAll,
    findAllForExport,
    findById,
    findByStudentCode,
    findByEmail,
    findAllCodesAndEmails,
    create,
    update,
    remove,
    bulkDelete,
    bulkCopy,
    bulkInsert,
    countAvatarReferences,
  };
}

module.exports = {
  createStudentRepository,
};
