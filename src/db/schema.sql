-- =============================================================================
-- Schema SQLite: Hệ thống Quản lý sinh viên + Phân quyền RBAC
-- =============================================================================

CREATE TABLE IF NOT EXISTS roles (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  code        TEXT    NOT NULL UNIQUE,
  name        TEXT    NOT NULL,
  description TEXT    DEFAULT '',
  is_system   INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS permissions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  code        TEXT    NOT NULL UNIQUE,
  module      TEXT    NOT NULL,
  action      TEXT    NOT NULL,
  name        TEXT    NOT NULL,
  description TEXT    DEFAULT ''
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id       INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id INTEGER NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT    NOT NULL UNIQUE,
  password_hash TEXT    NOT NULL,
  full_name     TEXT    NOT NULL,
  email         TEXT    DEFAULT NULL,
  role_id       INTEGER NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
  is_active     INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS students (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  student_code TEXT    NOT NULL UNIQUE,
  full_name    TEXT    NOT NULL,
  class_name   TEXT    NOT NULL,
  major        TEXT    NOT NULL,
  gender       TEXT    CHECK (gender IS NULL OR gender IN ('Nam', 'Nữ', 'Khác')),
  dob          TEXT    DEFAULT NULL,
  email        TEXT    UNIQUE,
  phone        TEXT    DEFAULT NULL,
  notes        TEXT    DEFAULT NULL,
  avatar_url   TEXT    DEFAULT NULL,
  search_text  TEXT    NOT NULL DEFAULT '',
  created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_users_role_id        ON users(role_id);
CREATE INDEX IF NOT EXISTS idx_students_search_text ON students(search_text);
CREATE INDEX IF NOT EXISTS idx_students_class_name  ON students(class_name);
CREATE INDEX IF NOT EXISTS idx_students_major       ON students(major);
