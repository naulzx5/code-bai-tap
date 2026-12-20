'use strict';

const fs = require('node:fs');
const path = require('node:path');

const SAMPLE_ENTRIES = [
  '192.168.1.10 - - [18/Dec/2026:08:15:12 +0700] "POST /api/auth/login HTTP/1.1" 200 542 "http://localhost:8081/login.html" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0" "admin" rt=0.042 urt=0.040',
  '192.168.1.10 - - [18/Dec/2026:08:15:14 +0700] "GET /api/students?page=1&pageSize=10 HTTP/1.1" 200 3210 "http://localhost:8081/" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0" "admin" rt=0.008 urt=0.007',
  '192.168.1.10 - - [18/Dec/2026:08:16:02 +0700] "POST /api/students HTTP/1.1" 201 412 "http://localhost:8081/" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0" "admin" rt=0.025 urt=0.024',
  '192.168.1.22 - - [18/Dec/2026:09:05:33 +0700] "POST /api/auth/login HTTP/1.1" 200 498 "http://localhost:8081/login.html" "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1" "giaovu" rt=0.039 urt=0.038',
  '192.168.1.22 - - [18/Dec/2026:09:06:11 +0700] "POST /api/students/import HTTP/1.1" 201 890 "http://localhost:8081/" "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1" "giaovu" rt=0.068 urt=0.066',
  '192.168.1.22 - - [18/Dec/2026:09:10:45 +0700] "PUT /api/roles/2 HTTP/1.1" 403 128 "http://localhost:8081/" "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1" "giaovu" rt=0.004 urt=0.004',
  '10.0.0.15 - - [18/Dec/2026:10:20:01 +0700] "POST /api/auth/login HTTP/1.1" 200 465 "http://localhost:8081/login.html" "Mozilla/5.0 (X11; Linux x86_64) Firefox/132.0" "giangvien" rt=0.036 urt=0.035',
  '10.0.0.15 - - [18/Dec/2026:10:21:19 +0700] "GET /api/students/export?format=xlsx HTTP/1.1" 200 8420 "http://localhost:8081/" "Mozilla/5.0 (X11; Linux x86_64) Firefox/132.0" "giangvien" rt=0.055 urt=0.053',
  '10.0.0.15 - - [18/Dec/2026:10:22:08 +0700] "DELETE /api/students/5 HTTP/1.1" 403 135 "-" "Mozilla/5.0 (X11; Linux x86_64) Firefox/132.0" "giangvien" rt=0.003 urt=0.003',
  '172.16.0.44 - - [18/Dec/2026:11:30:10 +0700] "POST /api/auth/login HTTP/1.1" 200 440 "http://localhost:8081/login.html" "PostmanRuntime/7.43.0" "viewer" rt=0.035 urt=0.034',
  '172.16.0.44 - - [18/Dec/2026:11:30:40 +0700] "GET /api/students?q=nguyen HTTP/1.1" 200 1850 "-" "PostmanRuntime/7.43.0" "viewer" rt=0.006 urt=0.006',
  '172.16.0.44 - - [18/Dec/2026:11:31:02 +0700] "POST /api/students HTTP/1.1" 403 134 "-" "PostmanRuntime/7.43.0" "viewer" rt=0.003 urt=0.003',
  '172.16.0.44 - - [18/Dec/2026:11:31:15 +0700] "POST /api/students/bulk-delete HTTP/1.1" 403 134 "-" "PostmanRuntime/7.43.0" "viewer" rt=0.002 urt=0.002',
  '203.0.113.99 - - [18/Dec/2026:14:02:55 +0700] "GET /api/students HTTP/1.1" 401 112 "-" "curl/8.7.1" "-" rt=0.002 urt=0.002',
  '203.0.113.99 - - [18/Dec/2026:14:03:11 +0700] "POST /api/auth/login HTTP/1.1" 401 118 "-" "curl/8.7.1" "admin" rt=0.038 urt=0.037',
  '192.168.1.10 - - [18/Dec/2026:15:40:20 +0700] "POST /api/students/bulk-copy HTTP/1.1" 201 760 "http://localhost:8081/" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0" "admin" rt=0.015 urt=0.014',
  '192.168.1.10 - - [18/Dec/2026:15:45:09 +0700] "PUT /api/roles/1 HTTP/1.1" 403 146 "http://localhost:8081/" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0" "admin" rt=0.004 urt=0.003',
  '192.168.1.10 - - [18/Dec/2026:16:00:05 +0700] "GET /api/non-existent HTTP/1.1" 404 114 "-" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0" "admin" rt=0.002 urt=0.002',
];

const targetPath = path.join(__dirname, '..', 'nginx', 'sample-logs', 'access.log');
fs.mkdirSync(path.dirname(targetPath), { recursive: true });
fs.writeFileSync(targetPath, `${SAMPLE_ENTRIES.join('\n')}\n`, 'utf8');
console.log(`[logs:seed] Đã tạo ${SAMPLE_ENTRIES.length} dòng log mẫu tại ${targetPath}`);
