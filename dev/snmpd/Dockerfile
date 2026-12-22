FROM debian:bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 snmpd snmp \
  && rm -rf /var/lib/apt/lists/*
COPY snmpd.conf /etc/snmp/snmpd.conf
COPY audit-snmp-fixture.py /usr/local/bin/audit-snmp-fixture.py
RUN chmod 0755 /usr/local/bin/audit-snmp-fixture.py
EXPOSE 161/udp
# -f foreground, -Lo log to stdout, read only our conf
CMD ["snmpd", "-f", "-Lo", "-C", "-c", "/etc/snmp/snmpd.conf"]
