# Debian rather than Alpine: vsftpd crashes during the TLS handshake on musl.
FROM debian:bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    openssh-server vsftpd lighttpd lighttpd-mod-webdav openssl \
  && rm -rf /var/lib/apt/lists/* /etc/ssh/ssh_host_* \
  && useradd -m -d /home/mibtest -s /bin/sh mibtest \
  && echo 'mibtest:mibtest' | chpasswd \
  && mkdir -p /srv/mibs /run/sshd /var/run/vsftpd/empty

COPY mibs/ /srv/mibs/
# Hostile names that a source must tolerate: an escaping and a dangling symlink,
# markup characters, and a name that starts with a dash.
RUN ln -s /etc/passwd /srv/mibs/escape-link.mib \
  && ln -s /srv/mibs/missing /srv/mibs/dangling-link.mib \
  && cp /srv/mibs/FIXTURE-MIB.mib '/srv/mibs/a & b <c>.mib' \
  && cp /srv/mibs/FIXTURE-MIB.mib '/srv/mibs/-rf.mib' \
  && chmod -R a+rX /srv/mibs

COPY vsftpd.conf /etc/vsftpd/vsftpd.conf
COPY lighttpd.conf /etc/lighttpd/fixture.conf
COPY entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]