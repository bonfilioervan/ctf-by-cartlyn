#!/bin/sh
# Menyiapkan home (tmpfs) lalu menandai lab siap. Flag dinamis disuntikkan platform via docker exec (stdin).
cp -a /opt/lab/home-template/. /home/ctf/ 2>/dev/null || true
mkdir -p /home/ctf/.cache/.trash
touch /tmp/.lab-ready
exec sleep 2147483647
