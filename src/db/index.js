'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { openDatabase } = require('./connection');
const { seedDatabase } = require('./seed');

function resolveJwtSecret(dbPath) {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim()) {
    return process.env.JWT_SECRET.trim();
  }
  if (dbPath === ':memory:') {
    return crypto.randomBytes(32).toString('hex');
  }
  const secretFile = path.join(path.dirname(dbPath), '.jwt-secret');
  if (fs.existsSync(secretFile)) {
    const existing = fs.readFileSync(secretFile, 'utf8').trim();
    if (existing) return existing;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.mkdirSync(path.dirname(secretFile), { recursive: true });
  fs.writeFileSync(secretFile, generated, 'utf8');
  return generated;
}

function initDatabase({
  dbPath = path.join(process.cwd(), 'data', 'app.db'),
  uploadsDir = path.join(process.cwd(), 'data', 'uploads'),
} = {}) {
  fs.mkdirSync(uploadsDir, { recursive: true });

  const db = openDatabase(dbPath);
  const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  db.exec(schemaSql);
  seedDatabase(db);

  const jwtSecret = resolveJwtSecret(dbPath);
  return {
    db,
    dbPath,
    uploadsDir,
    jwtSecret,
  };
}

module.exports = {
  initDatabase,
};
