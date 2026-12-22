#!/bin/sh
# Test-only server: keys and certificates are generated at every start.
set -eu
case "${1:-}" in
  sftp)
    ssh-keygen -A
    ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
    exec /usr/sbin/sshd -D -e -o PasswordAuthentication=yes
    ;;
  webdav)
    printf 'mibtest:mibtest\n' > /etc/lighttpd/users
    exec lighttpd -D -f /etc/lighttpd/fixture.conf
    ;;
  ftp)
    openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj '/CN=localhost' \
      -keyout /etc/vsftpd/key.pem -out /etc/vsftpd/cert.pem 2>/dev/null
    printf 'pasv_min_port=%s\npasv_max_port=%s\n' "${PASV_MIN}" "${PASV_MAX}" >> /etc/vsftpd/vsftpd.conf
    exec /usr/sbin/vsftpd /etc/vsftpd/vsftpd.conf
    ;;
  *)
    echo "usage: entrypoint.sh sftp|webdav|ftp" >&2
    exit 64
    ;;
esac
