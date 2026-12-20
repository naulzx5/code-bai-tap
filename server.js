'use strict';

const { createApp } = require('./src/app');

const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const app = createApp();

const server = app.listen(PORT, () => {
  console.log(`[Server] Ứng dụng Quản lý sinh viên đang chạy tại http://localhost:${PORT}`);
  console.log(`[DB] SQLite sẵn sàng tại data/app.db`);
});

function shutdown(signal) {
  console.log(`\n[Server] Nhận tín hiệu ${signal}, đang dừng an toàn...`);
  server.close(() => {
    if (typeof app.locals.close === 'function') {
      app.locals.close();
    }
    console.log('[Server] Đã đóng CSDL SQLite và dừng server.');
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
