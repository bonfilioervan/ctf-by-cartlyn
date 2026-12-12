# CTF by Cartlyn — Lab "Linux Basics"
# Dijalankan oleh platform dengan: user 1000, rootfs read-only, cap drop ALL, no-new-privileges, jaringan internal.
ARG BASE_IMAGE=alpine:3.20
FROM ${BASE_IMAGE}

RUN if command -v apk >/dev/null 2>&1; then apk add --no-cache bash file less nano; fi \
 && addgroup -g 1000 ctf \
 && adduser -D -u 1000 -G ctf -h /home/ctf -s /bin/sh ctf

# Template home (disalin ke tmpfs /home/ctf saat start)
COPY home/ /opt/lab/home-template/

# Challenge "Grep the Haystack": ratusan file konfigurasi, satu berisi flag statis.
RUN mkdir -p /opt/archive \
 && for i in $(seq 1 320); do \
      d=/opt/archive/svc-$((i % 12)); mkdir -p "$d"; \
      printf 'service=app-%s\nport=%s\nlog_level=info\ntoken=tok_%s_disabled\n' "$i" "$((8000 + i))" "$i" > "$d/app-$i.conf"; \
    done \
 && printf 'service=legacy-backup\nport=9173\n# TODO hapus sebelum produksi!\nbackup_secret=cartlyn{gr3p_th3_h4yst4ck}\n' > /opt/archive/svc-5/app-173.conf

COPY entrypoint.sh /usr/local/bin/lab-entrypoint
RUN chmod 0755 /usr/local/bin/lab-entrypoint \
 && chmod -R a+rX /opt/lab /opt/archive \
 && rm -f /etc/motd

LABEL cartlyn.lab="true" \
      cartlyn.flag.path="/home/ctf/.cache/.trash/.flag" \
      org.opencontainers.image.title="cartlyn-lab-linux-basics"

USER 1000:1000
WORKDIR /home/ctf
ENTRYPOINT ["/usr/local/bin/lab-entrypoint"]
