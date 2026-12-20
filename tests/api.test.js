'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');

const { createApp } = require('../src/app');

// Minimal valid 1x1 PNG buffer (magic bytes 89 50 4E 47 0D 0A 1A 0A + IHDR/IDAT/IEND)
const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

async function loginAs(baseUrl, username, password) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const body = await res.json();
  return { res, body };
}

describe('Hệ thống Quản lý Sinh viên — Kiểm thử toàn diện API, RBAC, Import/Export & Upload', () => {
  let tempDir;
  let app;
  let server;
  let baseUrl;
  let tokens = {};

  before(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qlsv-test-'));
    app = createApp({
      dbPath: path.join(tempDir, 'app.db'),
      uploadsDir: path.join(tempDir, 'uploads'),
      jwtSecret: 'test-jwt-secret-key-for-automated-suite',
    });

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });

    for (const [user, pass] of [
      ['admin', 'Admin@123'],
      ['giaovu', 'Giaovu@123'],
      ['giangvien', 'Giangvien@123'],
      ['viewer', 'Viewer@123'],
    ]) {
      const { res, body } = await loginAs(baseUrl, user, pass);
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('x-user'), user);
      tokens[user] = body.data.token;
    }
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (app && typeof app.locals.close === 'function') {
      app.locals.close();
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('Tự động seed 4 vai trò, 4 tài khoản và 36 sinh viên mẫu', async () => {
    const res = await fetch(`${baseUrl}/api/students?page=1&pageSize=10`, {
      headers: { Authorization: `Bearer ${tokens.admin}` },
    });
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-user'), 'admin');
    assert.equal(body.data.length, 10);
    assert.equal(body.meta.total, 36);
    assert.equal(body.meta.totalPages, 4);

    const res15 = await fetch(`${baseUrl}/api/students?page=1&pageSize=15`, {
      headers: { Authorization: `Bearer ${tokens.admin}` },
    });
    const body15 = await res15.json();
    assert.equal(body15.data.length, 15);
    assert.equal(body15.meta.totalPages, 3);
  });

  it('Chặn chưa đăng nhập (401) và chặn sai quyền (403 FORBIDDEN)', async () => {
    const noAuth = await fetch(`${baseUrl}/api/students`);
    assert.equal(noAuth.status, 401);

    const viewerCreate = await fetch(`${baseUrl}/api/students`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokens.viewer}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        student_code: 'SV999',
        full_name: 'Không được phép',
        class_name: 'CNTT',
        major: 'CNTT',
      }),
    });
    const viewerBody = await viewerCreate.json();
    assert.equal(viewerCreate.status, 403);
    assert.equal(viewerBody.code, 'FORBIDDEN');

    const gvDelete = await fetch(`${baseUrl}/api/students/1`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokens.giangvien}` },
    });
    assert.equal(gvDelete.status, 403);

    const giaovuEditRole = await fetch(`${baseUrl}/api/roles/2`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${tokens.giaovu}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: 'Bị chặn', permissions: ['student.read'] }),
    });
    assert.equal(giaovuEditRole.status, 403);
  });

  it('Tìm kiếm không phân biệt hoa/thường và dấu tiếng Việt trên nhiều trường', async () => {
    const res = await fetch(`${baseUrl}/api/students?q=${encodeURIComponent('nguyen minh tuan')}`, {
      headers: { Authorization: `Bearer ${tokens.viewer}` },
    });
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.ok(body.data.some((s) => s.student_code === 'SV001'));

    const resNotes = await fetch(`${baseUrl}/api/students?q=${encodeURIComponent('olympic tin hoc')}`, {
      headers: { Authorization: `Bearer ${tokens.viewer}` },
    });
    const bodyNotes = await resNotes.json();
    assert.equal(bodyNotes.data.length, 1);
    assert.equal(bodyNotes.data[0].student_code, 'SV005');
  });

  it('Upload ảnh hợp lệ, giữ ảnh cũ khi sửa, chặn ảnh giả mạo (magic bytes)', async () => {
    // 1. Chặn file giả mạo PNG nhưng nội dung text
    const badForm = new FormData();
    badForm.append('student_code', 'SV901');
    badForm.append('full_name', 'Ảnh Giả Mạo');
    badForm.append('class_name', 'CNTT-K18A');
    badForm.append('major', 'Công nghệ thông tin');
    badForm.append('avatar', new Blob([Buffer.from('not-a-real-png')], { type: 'image/png' }), 'fake.png');

    const badRes = await fetch(`${baseUrl}/api/students`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokens.admin}` },
      body: badForm,
    });
    assert.equal(badRes.status, 400);

    // 2. Tạo mới với ảnh PNG thật
    const goodForm = new FormData();
    goodForm.append('student_code', 'SV901');
    goodForm.append('full_name', 'Nguyễn Ảnh Thật');
    goodForm.append('class_name', 'CNTT-K18A');
    goodForm.append('major', 'Công nghệ thông tin');
    goodForm.append('email', 'anhthat@student.edu.vn');
    goodForm.append('avatar', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'avatar.png');

    const createRes = await fetch(`${baseUrl}/api/students`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokens.admin}` },
      body: goodForm,
    });
    const created = await createRes.json();
    assert.equal(createRes.status, 201);
    assert.ok(created.data.avatar_url.startsWith('/uploads/'));

    const imgRes = await fetch(`${baseUrl}${created.data.avatar_url}`);
    assert.equal(imgRes.status, 200);

    // 3. Sửa mà không chọn ảnh mới -> giữ nguyên ảnh cũ
    const editForm = new FormData();
    editForm.append('student_code', 'SV901');
    editForm.append('full_name', 'Nguyễn Ảnh Thật Đã Sửa');
    editForm.append('class_name', 'CNTT-K18A');
    editForm.append('major', 'Công nghệ thông tin');
    editForm.append('email', 'anhthat@student.edu.vn');

    const editRes = await fetch(`${baseUrl}/api/students/${created.data.id}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${tokens.admin}` },
      body: editForm,
    });
    const edited = await editRes.json();
    assert.equal(editRes.status, 200);
    assert.equal(edited.data.full_name, 'Nguyễn Ảnh Thật Đã Sửa');
    assert.equal(edited.data.avatar_url, created.data.avatar_url);

    // Dọn dẹp
    await fetch(`${baseUrl}/api/students/${created.data.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokens.admin}` },
    });
  });

  it('Sao chép một/nhiều và Xóa nhiều chạy trong giao dịch toàn phần (all-or-nothing)', async () => {
    // 1. Bulk copy thất bại khi có 1 ID không tồn tại -> không thêm bản ghi nào
    const failCopy = await fetch(`${baseUrl}/api/students/bulk-copy`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokens.admin}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ids: [1, 999999] }),
    });
    assert.equal(failCopy.status, 404);

    // 2. Bulk copy thành công 2 sinh viên
    const okCopy = await fetch(`${baseUrl}/api/students/bulk-copy`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokens.admin}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ids: [1, 2] }),
    });
    const copyBody = await okCopy.json();
    assert.equal(okCopy.status, 201);
    assert.equal(copyBody.data.copiedCount, 2);
    assert.ok(copyBody.data.items[0].full_name.endsWith('(bản sao)'));
    assert.notEqual(copyBody.data.items[0].student_code, 'SV001');

    const copiedIds = copyBody.data.items.map((item) => item.id);

    // 3. Bulk delete thất bại nếu có 1 ID không tồn tại -> bản ghi còn lại vẫn nguyên
    const failDel = await fetch(`${baseUrl}/api/students/bulk-delete`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokens.admin}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ids: [copiedIds[0], 999999] }),
    });
    assert.equal(failDel.status, 404);

    const stillExists = await fetch(`${baseUrl}/api/students/${copiedIds[0]}`, {
      headers: { Authorization: `Bearer ${tokens.admin}` },
    });
    assert.equal(stillExists.status, 200);

    // 4. Bulk delete thành công
    const okDel = await fetch(`${baseUrl}/api/students/bulk-delete`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokens.admin}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ids: copiedIds }),
    });
    assert.equal(okDel.status, 200);
  });

  it('Xuất & Nhập Excel (.xlsx), JSON (.json), XML (.xml) và báo lỗi chi tiết theo dòng/trường', async () => {
    // 1. Export & Template check
    for (const fmt of ['xlsx', 'json', 'xml']) {
      const expRes = await fetch(`${baseUrl}/api/students/export?format=${fmt}&q=SV001`, {
        headers: { Authorization: `Bearer ${tokens.giangvien}` },
      });
      assert.equal(expRes.status, 200);
      const buf = Buffer.from(await expRes.arrayBuffer());
      assert.ok(buf.length > 20);

      const tplRes = await fetch(`${baseUrl}/api/students/template?format=${fmt}`, {
        headers: { Authorization: `Bearer ${tokens.giaovu}` },
      });
      assert.equal(tplRes.status, 200);
    }

    // 2. Import JSON lỗi -> báo lỗi theo dòng/trường và không thêm bản ghi nào
    const badJsonFile = JSON.stringify([
      { student_code: 'SV801', full_name: 'Hợp lệ tạm', class_name: 'CNTT', major: 'CNTT' },
      { student_code: '', full_name: 'Thiếu mã', class_name: 'CNTT', major: 'CNTT', email: 'bad-email' },
    ]);
    const badImportForm = new FormData();
    badImportForm.append('file', new Blob([badJsonFile], { type: 'application/json' }), 'bad.json');

    const badImportRes = await fetch(`${baseUrl}/api/students/import`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokens.giaovu}` },
      body: badImportForm,
    });
    const badImportBody = await badImportRes.json();
    assert.equal(badImportRes.status, 400);
    assert.ok(badImportBody.errors.some((e) => e.row === 2 && e.field === 'student_code'));
    assert.ok(badImportBody.errors.some((e) => e.row === 2 && e.field === 'email'));

    // Xác nhận SV801 không bị chèn lọt (rollback toàn phần)
    const check801 = await fetch(`${baseUrl}/api/students?q=SV801`, {
      headers: { Authorization: `Bearer ${tokens.admin}` },
    });
    const check801Body = await check801.json();
    assert.equal(check801Body.data.length, 0);

    // 3. Import Excel (.xlsx) thành công
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet('SinhVien');
    sheet.addRow(['Mã SV', 'Họ tên', 'Lớp', 'Ngành', 'Giới tính', 'Ngày sinh', 'Email', 'SĐT', 'Ghi chú']);
    sheet.addRow(['SV802', 'Nguyễn Excel', 'CNTT-K19A', 'Công nghệ thông tin', 'Nam', '2006-05-01', 'sv802@student.edu.vn', '0908888802', 'Import XLSX']);
    const xlsxBuf = Buffer.from(await wb.xlsx.writeBuffer());

    const goodImportForm = new FormData();
    goodImportForm.append(
      'file',
      new Blob([xlsxBuf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
      'students.xlsx'
    );
    const goodImportRes = await fetch(`${baseUrl}/api/students/import`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokens.giaovu}` },
      body: goodImportForm,
    });
    const goodImportBody = await goodImportRes.json();
    assert.equal(goodImportRes.status, 201);
    assert.equal(goodImportBody.data.importedCount, 1);
    const importedId = goodImportBody.data.items[0].id;

    // 4. Import XML thành công
    const xmlStr = `<?xml version="1.0" encoding="UTF-8"?>
      <students>
        <student>
          <student_code>SV803</student_code>
          <full_name>Trần XML</full_name>
          <class_name>KTPM-K19A</class_name>
          <major>Kỹ thuật phần mềm</major>
          <gender>Nữ</gender>
          <dob>2006-06-15</dob>
          <email>sv803@student.edu.vn</email>
        </student>
      </students>`;
    const xmlForm = new FormData();
    xmlForm.append('file', new Blob([xmlStr], { type: 'application/xml' }), 'students.xml');
    const xmlRes = await fetch(`${baseUrl}/api/students/import`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokens.giaovu}` },
      body: xmlForm,
    });
    const xmlBody = await xmlRes.json();
    assert.equal(xmlRes.status, 201);
    const xmlId = xmlBody.data.items[0].id;

    await fetch(`${baseUrl}/api/students/bulk-delete`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokens.admin}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ids: [importedId, xmlId] }),
    });
  });

  it('Phân quyền RBAC có hiệu lực ngay không cần đăng nhập lại + khóa vai trò admin + khóa user', async () => {
    const rolesRes = await fetch(`${baseUrl}/api/roles`, {
      headers: { Authorization: `Bearer ${tokens.admin}` },
    });
    const roles = (await rolesRes.json()).data;
    const adminRole = roles.find((r) => r.code === 'admin');
    const viewerRole = roles.find((r) => r.code === 'viewer');

    // 1. Vai trò admin bị khóa sửa/xóa
    const lockCheck = await fetch(`${baseUrl}/api/roles/${adminRole.id}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${tokens.admin}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: 'Thử sửa admin', permissions: ['student.read'] }),
    });
    assert.equal(lockCheck.status, 403);

    // 2. Cấp thêm quyền student.create cho viewer -> token cũ của viewer có hiệu lực ngay
    await fetch(`${baseUrl}/api/roles/${viewerRole.id}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${tokens.admin}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ permissions: ['student.read', 'student.create'] }),
    });

    const viewerNowCanCreate = await fetch(`${baseUrl}/api/students`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokens.viewer}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        student_code: 'SV950',
        full_name: 'Viewer Vừa Được Cấp Quyền',
        class_name: 'CNTT-K18A',
        major: 'Công nghệ thông tin',
      }),
    });
    assert.equal(viewerNowCanCreate.status, 201);
    const createdByViewer = (await viewerNowCanCreate.json()).data;

    // Thu hồi lại quyền của viewer -> lập tức bị chặn 403
    await fetch(`${baseUrl}/api/roles/${viewerRole.id}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${tokens.admin}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ permissions: ['student.read'] }),
    });

    const viewerBlockedAgain = await fetch(`${baseUrl}/api/students`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokens.viewer}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        student_code: 'SV951',
        full_name: 'Bị Thu Hồi Quyền',
        class_name: 'CNTT-K18A',
        major: 'Công nghệ thông tin',
      }),
    });
    assert.equal(viewerBlockedAgain.status, 403);

    await fetch(`${baseUrl}/api/students/${createdByViewer.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokens.admin}` },
    });

    // 3. Tạo user mới, khóa tài khoản, mở khóa, đổi mật khẩu và xóa
    const createUserRes = await fetch(`${baseUrl}/api/users`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokens.admin}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        username: 'tester01',
        password: 'Password@123',
        full_name: 'Người dùng Test',
        role_id: viewerRole.id,
      }),
    });
    assert.equal(createUserRes.status, 201);
    const testUser = (await createUserRes.json()).data;

    const testerLogin = await loginAs(baseUrl, 'tester01', 'Password@123');
    assert.equal(testerLogin.res.status, 200);
    const testerToken = testerLogin.body.data.token;

    // Khóa tài khoản -> token hiện tại bị chặn ngay lập tức
    await fetch(`${baseUrl}/api/users/${testUser.id}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${tokens.admin}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ is_active: false }),
    });
    const blockedRes = await fetch(`${baseUrl}/api/students`, {
      headers: { Authorization: `Bearer ${testerToken}` },
    });
    assert.equal(blockedRes.status, 403);

    // Mở khóa và đặt lại mật khẩu
    await fetch(`${baseUrl}/api/users/${testUser.id}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${tokens.admin}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ is_active: true, password: 'NewPassword@123' }),
    });
    const newLogin = await loginAs(baseUrl, 'tester01', 'NewPassword@123');
    assert.equal(newLogin.res.status, 200);

    // Xóa user test
    const delUserRes = await fetch(`${baseUrl}/api/users/${testUser.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokens.admin}` },
    });
    assert.equal(delUserRes.status, 200);
  });
});
