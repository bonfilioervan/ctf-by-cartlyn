#!/bin/sh
# Web root disalin ke tmpfs agar flag dinamis bisa disuntikkan ke dalamnya.
mkdir -p /tmp/www
cp -a /opt/lab/www/. /tmp/www/
if command -v busybox-extras >/dev/null 2>&1; then
  busybox-extras httpd -f -p 127.0.0.1:8080 -h /tmp/www &
else
  httpd -f -p 127.0.0.1:8080 -h /tmp/www &
fi
printf 'Web server berjalan di http://127.0.0.1:8080\nGunakan: wget -qO- http://127.0.0.1:8080/\n' > /home/ctf/README.txt
touch /tmp/.lab-ready
exec sleep 2147483647
