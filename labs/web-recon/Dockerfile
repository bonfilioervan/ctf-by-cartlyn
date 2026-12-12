# CTF by Cartlyn — Lab "Web Recon"
# Web server lokal di 127.0.0.1:8080 di dalam container (tidak di-publish ke host).
ARG BASE_IMAGE=alpine:3.20
FROM ${BASE_IMAGE}

RUN if command -v apk >/dev/null 2>&1; then apk add --no-cache busybox-extras curl; fi \
 && addgroup -g 1000 ctf \
 && adduser -D -u 1000 -G ctf -h /home/ctf -s /bin/sh ctf

COPY www/ /opt/lab/www/
COPY entrypoint.sh /usr/local/bin/lab-entrypoint
RUN chmod 0755 /usr/local/bin/lab-entrypoint && chmod -R a+rX /opt/lab

LABEL cartlyn.lab="true" \
      cartlyn.flag.path="/tmp/www/s3cr3t-admin-panel/flag.txt" \
      org.opencontainers.image.title="cartlyn-lab-web-recon"

USER 1000:1000
WORKDIR /home/ctf
ENTRYPOINT ["/usr/local/bin/lab-entrypoint"]
