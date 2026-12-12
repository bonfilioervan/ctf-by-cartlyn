# CTF by Cartlyn — Lab "Log Forensics"
ARG BASE_IMAGE=alpine:3.20
FROM ${BASE_IMAGE}

RUN if command -v apk >/dev/null 2>&1; then apk add --no-cache bash less; fi \
 && addgroup -g 1000 ctf \
 && adduser -D -u 1000 -G ctf -h /home/ctf -s /bin/sh ctf

COPY gen-log.sh /tmp/gen-log.sh
RUN mkdir -p /var/log/cartlyn \
 && sh /tmp/gen-log.sh > /var/log/cartlyn/access.log \
 && rm /tmp/gen-log.sh \
 && chmod -R a+rX /var/log/cartlyn

COPY entrypoint.sh /usr/local/bin/lab-entrypoint
RUN chmod 0755 /usr/local/bin/lab-entrypoint

LABEL cartlyn.lab="true" \
      org.opencontainers.image.title="cartlyn-lab-log-forensics"

USER 1000:1000
WORKDIR /home/ctf
ENTRYPOINT ["/usr/local/bin/lab-entrypoint"]
