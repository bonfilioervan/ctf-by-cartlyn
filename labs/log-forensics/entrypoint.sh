#!/bin/sh
printf 'Log insiden: /var/log/cartlyn/access.log\nTips: grep, awk, sort, uniq -c, base64 -d\n' > /home/ctf/README.txt
touch /tmp/.lab-ready
exec sleep 2147483647
