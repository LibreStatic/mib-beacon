#!/usr/bin/env python3
"""Small deterministic net-snmp pass_persist backend for browser audits.

This fixture deliberately contains synthetic, non-production data.  It gives
the UI safe writable state plus enough BRIDGE/LLDP/ENTITY/Cisco rows to drive
success, cancellation, comparison, and export workflows without real network
hardware.
"""

from __future__ import annotations

import json
import os
import sys
from dataclasses import dataclass
from pathlib import Path


STATE_FILE = Path(os.environ.get("MIB_BEACON_AUDIT_SNMP_STATE", "/tmp/mibbeacon-audit-snmp.json"))


@dataclass(frozen=True)
class Value:
    kind: str
    value: str
    writable: bool = False


MAC = "0.17.34.51.68.85"
DATA: dict[str, Value] = {
    # Private writable scalar and a deterministic table with enough rows for
    # polling/graph/cancellation scenarios.
    "1.3.6.1.4.1.55555.1.0": Value("integer", "42", True),
    **{
        f"1.3.6.1.4.1.55555.2.1.1.{index}": Value("integer", str(index))
        for index in range(1, 257)
    },
    # BRIDGE-MIB and Q-BRIDGE-MIB.
    "1.3.6.1.2.1.17.1.4.1.2.1": Value("integer", "1"),
    "1.3.6.1.2.1.17.1.4.1.2.2": Value("integer", "2"),
    f"1.3.6.1.2.1.17.4.3.1.1.{MAC}": Value("string", "00:11:22:33:44:55"),
    f"1.3.6.1.2.1.17.4.3.1.2.{MAC}": Value("integer", "1"),
    f"1.3.6.1.2.1.17.4.3.1.3.{MAC}": Value("integer", "3"),
    "1.3.6.1.2.1.17.7.1.4.2.1.3.10": Value("integer", "10"),
    f"1.3.6.1.2.1.17.7.1.2.2.1.1.10.{MAC}": Value("string", "00:11:22:33:44:55"),
    f"1.3.6.1.2.1.17.7.1.2.2.1.2.10.{MAC}": Value("integer", "1"),
    f"1.3.6.1.2.1.17.7.1.2.2.1.3.10.{MAC}": Value("integer", "3"),
    # IP-MIB neighbor evidence.
    "1.3.6.1.2.1.4.35.1.4.1.1.192.0.2.10": Value("string", "00:11:22:33:44:55"),
    # LLDP remote system evidence (timeMark.localPort.remIndex).
    "1.0.8802.1.1.2.1.4.1.1.4.1.1.1": Value("integer", "4"),
    "1.0.8802.1.1.2.1.4.1.1.5.1.1.1": Value("string", "00:aa:bb:cc:dd:ee"),
    "1.0.8802.1.1.2.1.4.1.1.7.1.1.1": Value("string", "Gi1/0/24"),
    "1.0.8802.1.1.2.1.4.1.1.9.1.1.1": Value("string", "audit-neighbor"),
    "1.0.8802.1.1.2.1.4.1.1.10.1.1.1": Value("string", "Synthetic LLDP neighbor"),
    # ENTITY-MIB inventory.
    "1.3.6.1.2.1.47.1.1.1.1.2.1": Value("string", "MIB Beacon audit chassis"),
    "1.3.6.1.2.1.47.1.1.1.1.5.1": Value("integer", "3"),
    "1.3.6.1.2.1.47.1.1.1.1.7.1": Value("string", "audit-switch"),
    "1.3.6.1.2.1.47.1.1.1.1.11.1": Value("string", "AUDIT0001"),
    "1.3.6.1.2.1.47.1.1.1.1.13.1": Value("string", "C9300-AUDIT"),
    # ENTITY-SENSOR-MIB.
    "1.3.6.1.2.1.99.1.1.1.1.1": Value("integer", "8"),
    "1.3.6.1.2.1.99.1.1.1.4.1": Value("integer", "31"),
    "1.3.6.1.2.1.99.1.1.1.5.1": Value("integer", "1"),
    "1.3.6.1.2.1.99.1.1.1.6.1": Value("integer", "1"),
    # Cisco CPU, memory, environmental, image, CDP, and StackWise probes.
    "1.3.6.1.4.1.9.9.109.1.1.1.1.6.1": Value("gauge", "12"),
    "1.3.6.1.4.1.9.9.221.1.1.1.1.6.1": Value("gauge", "1048576"),
    "1.3.6.1.4.1.9.9.221.1.1.1.1.7.1": Value("gauge", "524288"),
    "1.3.6.1.4.1.9.9.13.1.3.1.3.1": Value("integer", "1"),
    "1.3.6.1.4.1.9.9.43.1.1.1.0": Value("string", "flash:c9300-audit.bin"),
    "1.3.6.1.4.1.9.9.23.1.2.1.1.6.1": Value("string", "audit-neighbor"),
    "1.3.6.1.4.1.9.9.500.1.2.1.1.1.1": Value("integer", "1"),
}


def arcs(oid: str) -> tuple[int, ...]:
    return tuple(int(part) for part in oid.strip().lstrip(".").split(".") if part)


def emit(*lines: str) -> None:
    sys.stdout.write("\n".join(lines) + "\n")
    sys.stdout.flush()


def load_state() -> dict[str, str]:
    try:
        data = json.loads(STATE_FILE.read_text())
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def save_state(state: dict[str, str]) -> None:
    temporary = STATE_FILE.with_suffix(".tmp")
    temporary.write_text(json.dumps(state, sort_keys=True))
    temporary.replace(STATE_FILE)


def visible_values(root: str, state: dict[str, str]) -> dict[str, Value]:
    prefix = root.rstrip(".") + "."
    return {
        oid: Value(value.kind, state.get(oid, value.value), value.writable)
        for oid, value in DATA.items()
        if oid == root or oid.startswith(prefix)
    }


def main() -> int:
    if len(sys.argv) != 2:
        return 2
    root = sys.argv[1].strip().lstrip(".")
    state = load_state()
    values = visible_values(root, state)
    ordered = sorted(values, key=arcs)

    while command := sys.stdin.readline():
        command = command.strip().lower()
        if command == "ping":
            emit("PONG")
            continue
        if command in {"get", "getnext"}:
            oid = sys.stdin.readline().strip().lstrip(".")
            selected = oid if command == "get" and oid in values else None
            if command == "getnext":
                requested = arcs(oid)
                selected = next((candidate for candidate in ordered if arcs(candidate) > requested), None)
            if not selected:
                emit("NONE")
                continue
            value = Value(
                values[selected].kind,
                state.get(selected, values[selected].value),
                values[selected].writable,
            )
            emit(f".{selected}", value.kind, value.value)
            continue
        if command == "set":
            oid = sys.stdin.readline().strip().lstrip(".")
            # pass_persist sends TYPE and VALUE together on its third line.
            # Split once so OCTET STRING values and other values containing
            # spaces remain intact.
            assignment = sys.stdin.readline().strip()
            requested_kind, separator, requested_value = assignment.partition(" ")
            requested_kind = requested_kind.lower()
            current = values.get(oid)
            if not current or not current.writable:
                emit("not-writable")
            elif not separator:
                emit("wrong-value")
            elif requested_kind not in {current.kind, "integer" if current.kind == "gauge" else current.kind}:
                emit("wrong-type")
            else:
                state[oid] = requested_value
                save_state(state)
                emit("DONE")
            continue
        emit("NONE")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
