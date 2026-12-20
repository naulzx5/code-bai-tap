'use strict';

/**
 * Remove Vietnamese diacritics and lowercase text for accent-insensitive search.
 * @param {unknown} value
 * @returns {string}
 */
function normalizeSearchText(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function buildStudentSearchText(student) {
  return normalizeSearchText(
    [
      student.student_code,
      student.full_name,
      student.class_name,
      student.major,
      student.email,
      student.phone,
      student.notes,
    ]
      .filter(Boolean)
      .join(' ')
  );
}

module.exports = {
  normalizeSearchText,
  buildStudentSearchText,
};
