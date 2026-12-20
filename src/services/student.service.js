'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const ExcelJS = require('exceljs');
const { XMLParser, XMLBuilder } = require('fast-xml-parser');

const HttpError = require('../utils/httpError');
const { detectImageType } = require('../utils/fileSignature');
const { validateStudentFields, parsePositiveInt } = require('../utils/validator');

const EXPORT_COLUMNS = [
  { key: 'student_code', header: 'Mã SV', width: 15 },
  { key: 'full_name', header: 'Họ tên', width: 28 },
  { key: 'class_name', header: 'Lớp', width: 16 },
  { key: 'major', header: 'Ngành', width: 26 },
  { key: 'gender', header: 'Giới tính', width: 12 },
  { key: 'dob', header: 'Ngày sinh', width: 14 },
  { key: 'email', header: 'Email', width: 28 },
  { key: 'phone', header: 'SĐT', width: 16 },
  { key: 'notes', header: 'Ghi chú', width: 32 },
];

const HEADER_ALIASES = {
  student_code: 'student_code',
  masv: 'student_code',
  ma_sv: 'student_code',
  'mã sv': 'student_code',
  'ma sv': 'student_code',
  full_name: 'full_name',
  hoten: 'full_name',
  ho_ten: 'full_name',
  'họ tên': 'full_name',
  'ho ten': 'full_name',
  class_name: 'class_name',
  lop: 'class_name',
  'lớp': 'class_name',
  major: 'major',
  nganh: 'major',
  'ngành': 'major',
  gender: 'gender',
  gioi_tinh: 'gender',
  'giới tính': 'gender',
  'gioi tinh': 'gender',
  dob: 'dob',
  ngay_sinh: 'dob',
  'ngày sinh': 'dob',
  'ngay sinh': 'dob',
  email: 'email',
  phone: 'phone',
  sdt: 'phone',
  so_dien_thoai: 'phone',
  'sđt': 'phone',
  'số điện thoại': 'phone',
  notes: 'notes',
  ghi_chu: 'notes',
  'ghi chú': 'notes',
  'ghi chu': 'notes',
};

function normalizeImportRowKeys(rawRow) {
  const mapped = {};
  if (!rawRow || typeof rawRow !== 'object') return mapped;
  for (const [rawKey, rawVal] of Object.entries(rawRow)) {
    const keyLower = String(rawKey).trim().toLowerCase();
    const targetKey = HEADER_ALIASES[keyLower] || rawKey;
    if (rawVal instanceof Date) {
      mapped[targetKey] = rawVal.toISOString().slice(0, 10);
    } else if (rawVal && typeof rawVal === 'object' && 'text' in rawVal) {
      mapped[targetKey] = String(rawVal.text);
    } else {
      mapped[targetKey] = rawVal;
    }
  }
  return mapped;
}

function createStudentService(studentRepo, { uploadsDir }) {
  function saveAvatarFile(file) {
    if (!file) return null;
    const detected = detectImageType(file.buffer);
    if (!detected) {
      throw new HttpError(400, 'Tệp ảnh không hợp lệ', [
        {
          field: 'avatar',
          message: 'Chỉ chấp nhận tệp ảnh thật định dạng PNG, JPEG hoặc WebP (tối đa 5 MB)',
        },
      ]);
    }
    const filename = `${crypto.randomUUID()}${detected.ext}`;
    const fullPath = path.join(uploadsDir, filename);
    fs.mkdirSync(uploadsDir, { recursive: true });
    fs.writeFileSync(fullPath, file.buffer);
    return `/uploads/${filename}`;
  }

  function removeUnreferencedAvatar(avatarUrl) {
    if (!avatarUrl || typeof avatarUrl !== 'string' || !avatarUrl.startsWith('/uploads/')) {
      return;
    }
    if (studentRepo.countAvatarReferences(avatarUrl) > 0) {
      return;
    }
    const filename = path.basename(avatarUrl);
    const fullPath = path.join(uploadsDir, filename);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  }

  function ensureUniqueConstraints(data, excludeId = null) {
    const errors = [];
    const byCode = studentRepo.findByStudentCode(data.student_code);
    if (byCode && byCode.id !== excludeId) {
      errors.push({ field: 'student_code', message: `Mã sinh viên "${data.student_code}" đã tồn tại` });
    }
    if (data.email) {
      const byEmail = studentRepo.findByEmail(data.email);
      if (byEmail && byEmail.id !== excludeId) {
        errors.push({ field: 'email', message: `Email "${data.email}" đã được sử dụng` });
      }
    }
    if (errors.length > 0) {
      throw new HttpError(409, 'Thông tin sinh viên bị trùng lặp', errors);
    }
  }

  function list({ q = '', page = 1, pageSize = 10, sortBy = 'id', sortOrder = 'desc' } = {}) {
    const { rows, total } = studentRepo.findAll({ q, page, pageSize, sortBy, sortOrder });
    return {
      items: rows,
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  }

  function getById(id) {
    const student = studentRepo.findById(id);
    if (!student) {
      throw new HttpError(404, `Không tìm thấy sinh viên với id = ${id}`);
    }
    return student;
  }

  function create(body, file = null) {
    const data = validateStudentFields(body);
    ensureUniqueConstraints(data, null);

    let savedAvatarUrl = null;
    if (file) {
      savedAvatarUrl = saveAvatarFile(file);
    }

    try {
      return studentRepo.create({
        ...data,
        avatar_url: savedAvatarUrl,
      });
    } catch (err) {
      if (savedAvatarUrl) {
        removeUnreferencedAvatar(savedAvatarUrl);
      }
      throw err;
    }
  }

  function update(id, body, file = null) {
    const existing = studentRepo.findById(id);
    if (!existing) {
      throw new HttpError(404, `Không tìm thấy sinh viên với id = ${id}`);
    }

    const data = validateStudentFields(body);
    ensureUniqueConstraints(data, id);

    let nextAvatarUrl = existing.avatar_url;
    let newUploadedUrl = null;
    if (file) {
      newUploadedUrl = saveAvatarFile(file);
      nextAvatarUrl = newUploadedUrl;
    } else if (body.remove_avatar === 'true' || body.remove_avatar === true) {
      nextAvatarUrl = null;
    }

    try {
      const updated = studentRepo.update(id, {
        ...data,
        avatar_url: nextAvatarUrl,
      });

      if (existing.avatar_url && existing.avatar_url !== nextAvatarUrl) {
        removeUnreferencedAvatar(existing.avatar_url);
      }
      return updated;
    } catch (err) {
      if (newUploadedUrl) {
        removeUnreferencedAvatar(newUploadedUrl);
      }
      throw err;
    }
  }

  function remove(id) {
    const deleted = studentRepo.remove(id);
    if (!deleted) {
      throw new HttpError(404, `Không tìm thấy sinh viên với id = ${id}`);
    }
    removeUnreferencedAvatar(deleted.avatar_url);
    return deleted;
  }

  function parseIdList(rawIds) {
    if (!Array.isArray(rawIds) || rawIds.length === 0) {
      throw new HttpError(400, 'Cần chọn ít nhất một sinh viên (mảng ids không được rỗng)');
    }
    const unique = [...new Set(rawIds.map((item) => parsePositiveInt(item, 'ids')))];
    return unique;
  }

  function bulkDelete(rawIds) {
    const ids = parseIdList(rawIds);
    const deleted = studentRepo.bulkDelete(ids);
    for (const item of deleted) {
      removeUnreferencedAvatar(item.avatar_url);
    }
    return deleted;
  }

  function bulkCopy(rawIds) {
    const ids = parseIdList(rawIds);
    return studentRepo.bulkCopy(ids);
  }

  async function buildWorkbookBuffer(rows) {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('SinhVien');
    sheet.columns = EXPORT_COLUMNS;

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1D4ED8' },
    };

    for (const row of rows) {
      sheet.addRow({
        student_code: row.student_code || '',
        full_name: row.full_name || '',
        class_name: row.class_name || '',
        major: row.major || '',
        gender: row.gender || '',
        dob: row.dob || '',
        email: row.email || '',
        phone: row.phone || '',
        notes: row.notes || '',
      });
    }

    const arrayBuffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(arrayBuffer);
  }

  function buildXmlBuffer(rows) {
    const builder = new XMLBuilder({
      ignoreAttributes: false,
      format: true,
      suppressEmptyNode: false,
    });
    const cleanRows = rows.map((row) => ({
      student_code: row.student_code || '',
      full_name: row.full_name || '',
      class_name: row.class_name || '',
      major: row.major || '',
      gender: row.gender || '',
      dob: row.dob || '',
      email: row.email || '',
      phone: row.phone || '',
      notes: row.notes || '',
    }));
    const xmlStr = `<?xml version="1.0" encoding="UTF-8"?>\n${builder.build({
      students: { student: cleanRows },
    })}`;
    return Buffer.from(xmlStr, 'utf8');
  }

  async function exportStudents({ format = 'xlsx', q = '' } = {}) {
    const fmt = String(format || 'xlsx').toLowerCase().trim();
    const rows = studentRepo.findAllForExport({ q });

    if (fmt === 'xlsx') {
      return {
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: 'danh-sach-sinh-vien.xlsx',
        buffer: await buildWorkbookBuffer(rows),
      };
    }

    if (fmt === 'json') {
      const payload = rows.map((r) => ({
        student_code: r.student_code,
        full_name: r.full_name,
        class_name: r.class_name,
        major: r.major,
        gender: r.gender,
        dob: r.dob,
        email: r.email,
        phone: r.phone,
        notes: r.notes,
      }));
      return {
        contentType: 'application/json; charset=utf-8',
        filename: 'danh-sach-sinh-vien.json',
        buffer: Buffer.from(JSON.stringify(payload, null, 2), 'utf8'),
      };
    }

    if (fmt === 'xml') {
      return {
        contentType: 'application/xml; charset=utf-8',
        filename: 'danh-sach-sinh-vien.xml',
        buffer: buildXmlBuffer(rows),
      };
    }

    throw new HttpError(400, 'Định dạng xuất file không hợp lệ (chỉ hỗ trợ xlsx, json, xml)');
  }

  async function buildTemplate({ format = 'xlsx' } = {}) {
    const fmt = String(format || 'xlsx').toLowerCase().trim();
    const sampleRows = [
      {
        student_code: 'SV101',
        full_name: 'Nguyễn Văn Mẫu',
        class_name: 'CNTT-K19A',
        major: 'Công nghệ thông tin',
        gender: 'Nam',
        dob: '2006-05-10',
        email: 'mau.nv101@student.edu.vn',
        phone: '0909123456',
        notes: 'Sinh viên mẫu 1',
      },
      {
        student_code: 'SV102',
        full_name: 'Trần Thị Hoa',
        class_name: 'KTPM-K19A',
        major: 'Kỹ thuật phần mềm',
        gender: 'Nữ',
        dob: '2006-09-20',
        email: 'hoa.tt102@student.edu.vn',
        phone: '0909654321',
        notes: 'Sinh viên mẫu 2',
      },
    ];

    if (fmt === 'xlsx') {
      return {
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: 'mau-nhap-sinh-vien.xlsx',
        buffer: await buildWorkbookBuffer(sampleRows),
      };
    }
    if (fmt === 'json') {
      return {
        contentType: 'application/json; charset=utf-8',
        filename: 'mau-nhap-sinh-vien.json',
        buffer: Buffer.from(JSON.stringify(sampleRows, null, 2), 'utf8'),
      };
    }
    if (fmt === 'xml') {
      return {
        contentType: 'application/xml; charset=utf-8',
        filename: 'mau-nhap-sinh-vien.xml',
        buffer: buildXmlBuffer(sampleRows),
      };
    }

    throw new HttpError(400, 'Định dạng file mẫu không hợp lệ (chỉ hỗ trợ xlsx, json, xml)');
  }

  async function parseImportBuffer(file) {
    if (!file || !file.buffer) {
      throw new HttpError(400, 'Vui lòng chọn tệp để nhập (.xlsx, .json hoặc .xml)');
    }
    const ext = path.extname(file.originalname || '').toLowerCase();

    if (ext === '.xlsx') {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(file.buffer);
      const sheet = workbook.worksheets[0];
      if (!sheet) {
        throw new HttpError(400, 'Tệp Excel không có trang tính (worksheet) nào');
      }

      const headerRow = sheet.getRow(1);
      const headers = [];
      headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        headers[colNumber] = String(cell.value ?? '').trim();
      });

      const items = [];
      sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        if (rowNumber === 1) return;
        const rawObj = {};
        let hasValue = false;
        row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          const header = headers[colNumber];
          if (!header) return;
          const val = cell.value;
          if (val !== null && val !== undefined && String(val).trim() !== '') {
            hasValue = true;
          }
          rawObj[header] = val;
        });
        if (hasValue) {
          items.push({ rowNumber, raw: normalizeImportRowKeys(rawObj) });
        }
      });
      return items;
    }

    if (ext === '.json') {
      let parsed;
      try {
        parsed = JSON.parse(file.buffer.toString('utf8'));
      } catch {
        throw new HttpError(400, 'Tệp JSON không đúng cú pháp');
      }
      const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.students) ? parsed.students : null;
      if (!list) {
        throw new HttpError(400, 'Tệp JSON phải là một mảng danh sách sinh viên');
      }
      return list.map((item, idx) => ({
        rowNumber: idx + 1,
        raw: normalizeImportRowKeys(item),
      }));
    }

    if (ext === '.xml') {
      let parsed;
      try {
        const parser = new XMLParser({
          ignoreAttributes: false,
          trimValues: true,
          parseTagValue: false,
        });
        parsed = parser.parse(file.buffer.toString('utf8'));
      } catch {
        throw new HttpError(400, 'Tệp XML không đúng cú pháp');
      }
      const rawNode = parsed?.students?.student;
      if (!rawNode) {
        return [];
      }
      const list = Array.isArray(rawNode) ? rawNode : [rawNode];
      return list.map((item, idx) => ({
        rowNumber: idx + 1,
        raw: normalizeImportRowKeys(item),
      }));
    }

    throw new HttpError(400, 'Định dạng tệp nhập không được hỗ trợ (chỉ nhận .xlsx, .json, .xml)');
  }

  async function importStudents(file) {
    const rawEntries = await parseImportBuffer(file);
    if (rawEntries.length === 0) {
      throw new HttpError(400, 'Tệp tải lên không có dữ liệu sinh viên nào');
    }

    const { codes: dbCodes, emails: dbEmails } = studentRepo.findAllCodesAndEmails();
    const fileCodes = new Set();
    const fileEmails = new Set();
    const allErrors = [];
    const validRecords = [];

    for (const entry of rawEntries) {
      const { rowNumber, raw } = entry;
      const { data, errors } = validateStudentFields(raw, { collectErrors: true });

      for (const err of errors) {
        allErrors.push({ row: rowNumber, field: err.field, message: err.message });
      }

      if (data.student_code) {
        const codeKey = data.student_code.toLowerCase();
        if (dbCodes.has(codeKey)) {
          allErrors.push({
            row: rowNumber,
            field: 'student_code',
            message: `Mã sinh viên "${data.student_code}" đã tồn tại trong CSDL`,
          });
        } else if (fileCodes.has(codeKey)) {
          allErrors.push({
            row: rowNumber,
            field: 'student_code',
            message: `Mã sinh viên "${data.student_code}" bị trùng trong tệp nhập`,
          });
        } else {
          fileCodes.add(codeKey);
        }
      }

      if (data.email) {
        const emailKey = data.email.toLowerCase();
        if (dbEmails.has(emailKey)) {
          allErrors.push({
            row: rowNumber,
            field: 'email',
            message: `Email "${data.email}" đã tồn tại trong CSDL`,
          });
        } else if (fileEmails.has(emailKey)) {
          allErrors.push({
            row: rowNumber,
            field: 'email',
            message: `Email "${data.email}" bị trùng trong tệp nhập`,
          });
        } else {
          fileEmails.add(emailKey);
        }
      }

      if (errors.length === 0) {
        validRecords.push(data);
      }
    }

    if (allErrors.length > 0) {
      throw new HttpError(
        400,
        `Phát hiện ${allErrors.length} lỗi trong tệp nhập; chưa bản ghi nào được thêm`,
        allErrors
      );
    }

    const inserted = studentRepo.bulkInsert(validRecords);
    return {
      importedCount: inserted.length,
      items: inserted,
    };
  }

  return {
    list,
    getById,
    create,
    update,
    remove,
    bulkDelete,
    bulkCopy,
    exportStudents,
    buildTemplate,
    importStudents,
  };
}

module.exports = {
  createStudentService,
};
