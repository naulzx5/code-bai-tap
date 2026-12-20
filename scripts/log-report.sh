#!/usr/bin/env bash
set -euo pipefail

LOG_FILE="nginx/logs/access.log"
FILTER_IP=""
FILTER_USER=""
FILTER_STATUS=""
FILTER_DATE=""
FILTER_AGENT=""
RUN_GOACCESS=0
GOACCESS_OUT="nginx/logs/report.html"

usage() {
  cat <<'EOF'
Cách dùng: ./scripts/log-report.sh [tùy chọn]

Tùy chọn:
  -f <file>     Đường dẫn file access.log (mặc định: nginx/logs/access.log)
  -i <ip>       Lọc theo địa chỉ IP (vd: 192.168.1.10)
  -u <user>     Lọc theo X-User (vd: admin, giaovu, viewer)
  -s <status>   Lọc theo mã trạng thái HTTP (vd: 403, 401, 200)
  -d <pattern>  Lọc theo ngày/giờ (vd: 18/Dec/2026 hoặc 18/Dec/2026:10)
  -a <agent>    Lọc theo chuỗi User-Agent (vd: Chrome, curl, Postman)
  -g            Tạo báo cáo HTML bằng GoAccess (nếu đã cài goaccess)
  -o <htmlfile> Đường dẫn file HTML GoAccess (mặc định: nginx/logs/report.html)
  -h            Hiển thị hướng dẫn

Ví dụ:
  ./scripts/log-report.sh -f nginx/sample-logs/access.log -s 403
  ./scripts/log-report.sh -f nginx/sample-logs/access.log -u giaovu -d 18/Dec/2026
EOF
}

while getopts ":f:i:u:s:d:a:go:h" opt; do
  case "$opt" in
    f) LOG_FILE="$OPTARG" ;;
    i) FILTER_IP="$OPTARG" ;;
    u) FILTER_USER="$OPTARG" ;;
    s) FILTER_STATUS="$OPTARG" ;;
    d) FILTER_DATE="$OPTARG" ;;
    a) FILTER_AGENT="$OPTARG" ;;
    g) RUN_GOACCESS=1 ;;
    o) GOACCESS_OUT="$OPTARG" ;;
    h) usage; exit 0 ;;
    \?) echo "Tùy chọn không hợp lệ: -$OPTARG" >&2; usage; exit 1 ;;
    :) echo "Thiếu giá trị cho -$OPTARG" >&2; usage; exit 1 ;;
  esac
done

if [ ! -f "$LOG_FILE" ]; then
  echo "Không tìm thấy file log: $LOG_FILE" >&2
  exit 1
fi

FILTERED=$(awk \
  -v f_ip="$FILTER_IP" \
  -v f_user="$FILTER_USER" \
  -v f_status="$FILTER_STATUS" \
  -v f_date="$FILTER_DATE" \
  -v f_agent="$FILTER_AGENT" '
{
  ip = $1
  # Lấy phần thời gian trong [...]
  match($0, /\[[^\]]+\]/)
  time_part = (RSTART > 0) ? substr($0, RSTART + 1, RLENGTH - 2) : ""

  # Tách các trường đặt trong ngoặc kép: "request", "referer", "user_agent", "x_user"
  n = split($0, q, "\"")
  req = (n >= 2) ? q[2] : ""
  ua  = (n >= 6) ? q[6] : ""
  usr = (n >= 8) ? q[8] : ""

  # Status nằm ngay sau phần request ("...")
  after_req = (n >= 3) ? q[3] : ""
  split(after_req, a_parts, /[ \t]+/)
  status = a_parts[2]

  if (f_ip != "" && ip != f_ip) next
  if (f_user != "" && usr != f_user) next
  if (f_status != "" && status != f_status) next
  if (f_date != "" && index(time_part, f_date) == 0) next
  if (f_agent != "" && index(tolower(ua), tolower(f_agent)) == 0) next

  print $0
}' "$LOG_FILE")

echo "=== KẾT QUẢ LỌC LOG ($LOG_FILE) ==="
if [ -z "$FILTERED" ]; then
  echo "(Không có dòng log nào khớp điều kiện)"
  exit 0
fi

printf '%s\n' "$FILTERED"
echo ""
echo "=== THỐNG KÊ NHANH ==="
TOTAL=$(printf '%s\n' "$FILTERED" | wc -l | tr -d ' ')
echo "Tổng số request khớp: $TOTAL"
echo ""
echo "Theo mã HTTP status:"
printf '%s\n' "$FILTERED" | awk -F'"' '{ split($3, a, /[ \t]+/); print a[2] }' | sort | uniq -c | sort -rn
echo ""
echo "Theo người dùng (X-User):"
printf '%s\n' "$FILTERED" | awk -F'"' '{ print $8 }' | sort | uniq -c | sort -rn
echo ""
echo "Theo IP:"
printf '%s\n' "$FILTERED" | awk '{ print $1 }' | sort | uniq -c | sort -rn

if [ "$RUN_GOACCESS" -eq 1 ]; then
  if command -v goaccess >/dev/null 2>&1; then
    echo ""
    echo "Đang xuất báo cáo GoAccess ra $GOACCESS_OUT ..."
    printf '%s\n' "$FILTERED" | goaccess -p nginx/goaccess.conf - -o "$GOACCESS_OUT"
    echo "Đã tạo báo cáo: $GOACCESS_OUT"
  else
    echo "Chưa cài đặt 'goaccess' trên máy; bỏ qua bước xuất HTML." >&2
  fi
fi
