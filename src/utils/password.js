'use strict';

const crypto = require('node:crypto');

const SCRYPT_KEYLEN = 64;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 };

/**
 * Hash a plaintext password with a random 16-byte salt using scrypt.
 * @param {string} plainPassword
 * @returns {string} Stored format "<saltHex>:<hashHex>"
 */
function hashPassword(plainPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(plainPassword), salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS);
  return `${salt}:${derived.toString('hex')}`;
}

/**
 * Verify a plaintext password against a stored "<saltHex>:<hashHex>" digest.
 * @param {string} plainPassword
 * @param {string} storedHash
 * @returns {boolean}
 */
function verifyPassword(plainPassword, storedHash) {
  if (!storedHash || typeof storedHash !== 'string' || !storedHash.includes(':')) {
    return false;
  }
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;

  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(String(plainPassword), salt, expected.length, SCRYPT_OPTIONS);
  if (expected.length !== actual.length) {
    return false;
  }
  return crypto.timingSafeEqual(expected, actual);
}

module.exports = {
  hashPassword,
  verifyPassword,
};
