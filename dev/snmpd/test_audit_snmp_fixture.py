"""Contract tests for the deterministic net-snmp pass_persist fixture."""

from __future__ import annotations

import os
import subprocess
import tempfile
import unittest
from pathlib import Path


SCRIPT = Path(__file__).with_name("audit-snmp-fixture.py")


class AuditSnmpFixtureTests(unittest.TestCase):
    def run_fixture(self, root: str, requests: str, state: Path) -> list[str]:
        environment = {
            **os.environ,
            "MIB_BEACON_AUDIT_SNMP_STATE": str(state),
        }
        completed = subprocess.run(
            ["python3", str(SCRIPT), root],
            input=requests,
            text=True,
            capture_output=True,
            check=True,
            env=environment,
        )
        self.assertEqual(completed.stderr, "")
        return completed.stdout.splitlines()

    def test_get_getnext_and_single_line_set_protocol(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            state = Path(directory) / "state.json"
            output = self.run_fixture(
                "1.3.6.1.4.1.55555",
                "\n".join(
                    [
                        "PING",
                        "get",
                        ".1.3.6.1.4.1.55555.1.0",
                        "getnext",
                        ".1.3.6.1.4.1.55555.1.0",
                        "set",
                        ".1.3.6.1.4.1.55555.1.0",
                        "integer 73",
                        "get",
                        ".1.3.6.1.4.1.55555.1.0",
                        "",
                    ]
                ),
                state,
            )

            self.assertEqual(output[0], "PONG")
            self.assertEqual(output[1:4], [".1.3.6.1.4.1.55555.1.0", "integer", "42"])
            self.assertEqual(
                output[4:7], [".1.3.6.1.4.1.55555.2.1.1.1", "integer", "1"]
            )
            self.assertEqual(output[7], "DONE")
            self.assertEqual(output[8:11], [".1.3.6.1.4.1.55555.1.0", "integer", "73"])

    def test_getnext_never_leaks_outside_registered_subtree(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            output = self.run_fixture(
                "1.3.6.1.2.1.17",
                "getnext\n.1.3.6.1.2.1.17.999999\n",
                Path(directory) / "state.json",
            )
            self.assertEqual(output, ["NONE"])


if __name__ == "__main__":
    unittest.main()
