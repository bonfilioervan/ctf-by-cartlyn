#!/bin/sh
# Membangkitkan access.log deterministik (~1500 baris) dengan jejak serangan tersembunyi.
paths="/ /index.html /login /api/products /api/cart /static/app.js /static/style.css /about /contact /api/search?q=shoes"
agents="Mozilla/5.0 curl/8.5.0 Googlebot/2.1 python-requests/2.31"
i=0
while [ $i -lt 1500 ]; do
  a=$((i % 23 + 10)); b=$((i * 7 % 250 + 1)); c=$((i * 13 % 250 + 1))
  p=$(echo $paths | cut -d' ' -f$((i % 10 + 1)))
  ag=$(echo $agents | cut -d' ' -f$((i % 4 + 1)))
  st=200; [ $((i % 17)) -eq 0 ] && st=404
  h=$((i / 60 % 24)); m=$((i % 60))
  printf '10.%s.%s.%s - - [11/Dec/2026:%02d:%02d:07 +0700] "GET %s HTTP/1.1" %s %s "-" "%s"\n' "$a" "$b" "$c" "$h" "$m" "$p" "$st" "$((i * 31 % 5000 + 200))" "$ag"
  if [ $i -eq 400 ]; then
    echo '203.0.113.66 - - [11/Dec/2026:06:41:12 +0700] "GET /api/search?q=%27%20OR%201=1--%20 HTTP/1.1" 403 128 "-" "sqlmap/1.8"'
    echo '203.0.113.66 - - [11/Dec/2026:06:41:13 +0700] "GET /api/export?data=Y2FydGx5bntuMWMzX3RyeV9kM2MweX0= HTTP/1.1" 403 128 "-" "sqlmap/1.8"'
  fi
  if [ $i -eq 977 ]; then
    echo '203.0.113.66 - - [11/Dec/2026:16:17:44 +0700] "GET /api/export?data=Y2FydGx5bntsMGdzX24zdjNyX2YwcmczdH0= HTTP/1.1" 200 5120 "-" "python-requests/2.31"'
  fi
  i=$((i + 1))
done
