'use strict';

const HttpError = require('./httpError');

const ALLOWED_GENDERS = ['Nam', 'Nữ', 'Khác'];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const USERNAME_REGEX = /^[a-zA-Z0-9_.-]{3,40}$/;
const ROLE_CODE_REGEX = /^[a-z0-9_-]{2,40}$/;
const PHONE_REGEX = /^[0-9+\-.\s]{8,20}$/;

function isValidIsoDate(value) {
  const match = DATE_REGEX.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function cleanOptionalString(value) {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed === '' ? null : trimmed;
}

function parsePositiveInt(value, fieldName = 'id') {
  const str = String(value ?? '').trim();
  if (!/^\d+$/.test(str)) {
    throw new HttpError(400, `${fieldName} phải là số nguyên dương hợp lệ`);
  }
  const num = Number.parseInt(str, 10);
  if (!Number.isSafeInteger(num) || num <= 0) {
    throw new HttpError(400, `${fieldName} phải là số nguyên dương hợp lệ`);
  }
  return num;
}

function parsePagination(query = {}) {
  let page = 1;
  let pageSize = 10;

  if (query.page !== undefined && query.page !== '') {
    page = parsePositiveInt(query.page, 'page');
  }
  const rawSize = query.pageSize !== undefined ? query.pageSize : query.limit;
  if (rawSize !== undefined && rawSize !== '') {
    pageSize = parsePositiveInt(rawSize, 'pageSize');
    if (pageSize > 100) {
      pageSize = 100;
    }
  }

  return {
    page,
    pageSize,
    offset: (page - 1) * pageSize,
  };
}

function validateStudentFields(body, { collectErrors = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Dữ liệu sinh viên không hợp lệ');
  }

  const errors = [];
  const data = {};

  const studentCode =
    body.student_code !== undefined && body.student_code !== null
      ? String(body.student_code).trim()
      : '';
  if (!studentCode) {
    errors.push({ field: 'student_code', message: 'Mã sinh viên không được để trống' });
  } else if (studentCode.length > 30) {
    errors.push({ field: 'student_code', message: 'Mã sinh viên tối đa 30 ký tự' });
  } else if (/\s/.test(studentCode)) {
    errors.push({ field: 'student_code', message: 'Mã sinh viên không được chứa khoảng trắng' });
  } else {
    data.student_code = studentCode;
  }

  const fullName =
    body.full_name !== undefined && body.full_name !== null ? String(body.full_name).trim() : '';
  if (!fullName) {
    errors.push({ field: 'full_name', message: 'Họ tên không được để trống' });
  } else if (fullName.length > 120) {
    errors.push({ field: 'full_name', message: 'Họ tên tối đa 120 ký tự' });
  } else {
    data.full_name = fullName;
  }

  const className =
    body.class_name !== undefined && body.class_name !== null
      ? String(body.class_name).trim()
      : '';
  if (!className) {
    errors.push({ field: 'class_name', message: 'Lớp không được để trống' });
  } else if (className.length > 60) {
    errors.push({ field: 'class_name', message: 'Lớp tối đa 60 ký tự' });
  } else {
    data.class_name = className;
  }

  const major =
    body.major !== undefined && body.major !== null ? String(body.major).trim() : '';
  if (!major) {
    errors.push({ field: 'major', message: 'Ngành học không được để trống' });
  } else if (major.length > 100) {
    errors.push({ field: 'major', message: 'Ngành học tối đa 100 ký tự' });
  } else {
    data.major = major;
  }

  const gender = cleanOptionalString(body.gender);
  if (gender !== null && !ALLOWED_GENDERS.includes(gender)) {
    errors.push({
      field: 'gender',
      message: `Giới tính phải thuộc một trong: ${ALLOWED_GENDERS.join(', ')}`,
    });
  } else {
    data.gender = gender;
  }

  const dob = cleanOptionalString(body.dob);
  if (dob !== null && !isValidIsoDate(dob)) {
    errors.push({ field: 'dob', message: 'Ngày sinh phải đúng định dạng YYYY-MM-DD' });
  } else {
    data.dob = dob;
  }

  const email = cleanOptionalString(body.email);
  if (email !== null) {
    if (email.length > 120 || !EMAIL_REGEX.test(email)) {
      errors.push({ field: 'email', message: 'Email không đúng định dạng hoặc vượt quá 120 ký tự' });
    } else {
      data.email = email.toLowerCase();
    }
  } else {
    data.email = null;
  }

  const phone = cleanOptionalString(body.phone);
  if (phone !== null && !PHONE_REGEX.test(phone)) {
    errors.push({ field: 'phone', message: 'Số điện thoại không hợp lệ (8–20 ký tự số)' });
  } else {
    data.phone = phone;
  }

  const notes = cleanOptionalString(body.notes);
  if (notes !== null && notes.length > 500) {
    errors.push({ field: 'notes', message: 'Ghi chú tối đa 500 ký tự' });
  } else {
    data.notes = notes;
  }

  if (collectErrors) {
    return { data, errors };
  }

  if (errors.length > 0) {
    throw new HttpError(400, 'Dữ liệu sinh viên không hợp lệ', errors);
  }
  return data;
}

function validateUserPayload(body, { isCreate = true } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Body request phải là JSON object');
  }

  const errors = [];
  const data = {};

  if (isCreate || body.username !== undefined) {
    const username =
      body.username !== undefined && body.username !== null ? String(body.username).trim() : '';
    if (!username) {
      errors.push({ field: 'username', message: 'Tên đăng nhập không được để trống' });
    } else if (!USERNAME_REGEX.test(username)) {
      errors.push({
        field: 'username',
        message: 'Tên đăng nhập từ 3–40 ký tự (chữ, số, ., _, -)',
      });
    } else {
      data.username = username.toLowerCase();
    }
  }

  if (isCreate || (body.password !== undefined && String(body.password) !== '')) {
    const password = body.password !== undefined && body.password !== null ? String(body.password) : '';
    if (password.length < 6) {
      errors.push({ field: 'password', message: 'Mật khẩu tối thiểu 6 ký tự' });
    } else {
      data.password = password;
    }
  }

  if (isCreate || body.full_name !== undefined) {
    const fullName =
      body.full_name !== undefined && body.full_name !== null ? String(body.full_name).trim() : '';
    if (!fullName) {
      errors.push({ field: 'full_name', message: 'Họ tên không được để trống' });
    } else if (fullName.length > 120) {
      errors.push({ field: 'full_name', message: 'Họ tên tối đa 120 ký tự' });
    } else {
      data.full_name = fullName;
    }
  }

  if (isCreate || body.email !== undefined) {
    const email = cleanOptionalString(body.email);
    if (email !== null && (email.length > 120 || !EMAIL_REGEX.test(email))) {
      errors.push({ field: 'email', message: 'Email không hợp lệ' });
    } else {
      data.email = email ? email.toLowerCase() : null;
    }
  }

  if (isCreate || body.role_id !== undefined) {
    const rawRole = String(body.role_id ?? '').trim();
    const roleId = Number.parseInt(rawRole, 10);
    if (!/^\d+$/.test(rawRole) || !Number.isSafeInteger(roleId) || roleId <= 0) {
      errors.push({ field: 'role_id', message: 'Vai trò không hợp lệ' });
    } else {
      data.role_id = roleId;
    }
  }

  if (body.is_active !== undefined) {
    data.is_active = body.is_active === false || body.is_active === 0 || body.is_active === '0' ? 0 : 1;
  } else if (isCreate) {
    data.is_active = 1;
  }

  if (errors.length > 0) {
    throw new HttpError(400, 'Dữ liệu người dùng không hợp lệ', errors);
  }
  return data;
}

function validateRolePayload(body, { isCreate = true } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Body request phải là JSON object');
  }

  const errors = [];
  const data = {};

  if (isCreate || body.code !== undefined) {
    const code = body.code !== undefined && body.code !== null ? String(body.code).trim().toLowerCase() : '';
    if (!code) {
      errors.push({ field: 'code', message: 'Mã vai trò không được để trống' });
    } else if (!ROLE_CODE_REGEX.test(code)) {
      errors.push({
        field: 'code',
        message: 'Mã vai trò từ 2–40 ký tự thường, số, gạch dưới hoặc gạch ngang',
      });
    } else {
      data.code = code;
    }
  }

  if (isCreate || body.name !== undefined) {
    const name = body.name !== undefined && body.name !== null ? String(body.name).trim() : '';
    if (!name) {
      errors.push({ field: 'name', message: 'Tên vai trò không được để trống' });
    } else if (name.length > 80) {
      errors.push({ field: 'name', message: 'Tên vai trò tối đa 80 ký tự' });
    } else {
      data.name = name;
    }
  }

  if (isCreate || body.description !== undefined) {
    data.description = cleanOptionalString(body.description) || '';
  }

  if (body.permissions !== undefined) {
    if (!Array.isArray(body.permissions)) {
      errors.push({ field: 'permissions', message: 'Danh sách quyền phải là mảng' });
    } else {
      data.permissions = [...new Set(body.permissions.map((item) => String(item).trim()).filter(Boolean))];
    }
  } else if (isCreate) {
    data.permissions = [];
  }

  if (errors.length > 0) {
    throw new HttpError(400, 'Dữ liệu vai trò không hợp lệ', errors);
  }
  return data;
}

module.exports = {
  ALLOWED_GENDERS,
  isValidIsoDate,
  cleanOptionalString,
  parsePositiveInt,
  parsePagination,
  validateStudentFields,
  validateUserPayload,
  validateRolePayload,
};
