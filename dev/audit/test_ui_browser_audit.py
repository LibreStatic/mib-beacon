"""Focused contract tests for ui-browser-audit.py; no browser/server required."""

from __future__ import annotations

import importlib.util
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


SCRIPT = Path(__file__).with_name("ui-browser-audit.py")
SPEC = importlib.util.spec_from_file_location("ui_browser_audit", SCRIPT)
assert SPEC and SPEC.loader
audit = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = audit
SPEC.loader.exec_module(audit)


class BrowserAuditContractTests(unittest.TestCase):
    def test_dirty_snapshot_is_explicit_and_cannot_attest_expected_commit(self) -> None:
        with patch.object(
            audit.subprocess,
            "check_output",
            side_effect=["abc123\n", " M packages/app/src/AppRoot.tsx\n?? generated.txt\n"],
        ):
            snapshot = audit.git_snapshot()

        self.assertEqual(snapshot["commit"], "abc123")
        self.assertEqual(snapshot["state"], "dirty")
        self.assertEqual(snapshot["changedPathCount"], 2)
        self.assertRegex(str(snapshot["statusFingerprint"]), r"^[0-9a-f]{64}$")
        with patch.dict(os.environ, {"MIB_BEACON_AUDIT_COMMIT": "abc123"}, clear=True):
            with self.assertRaisesRegex(audit.AuditFailure, "dirty worktree"):
                audit.assert_commit_freshness(snapshot)

    def test_complete_inventory_plans_every_required_feature_path(self) -> None:
        planned = audit.scenarios("http://example.test", audit.FixtureConfig())
        planned_paths = {
            (feature, scenario.path)
            for scenario in planned
            for feature in scenario.features
        }
        required_paths = {
            (feature, path)
            for feature, paths in audit.FEATURE_REQUIREMENTS.items()
            for path in paths
        }
        self.assertEqual(planned_paths, required_paths)
        self.assertEqual(len({scenario.id for scenario in planned}), len(planned))

    def test_existing_output_requires_explicit_overwrite(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "audit"
            output.mkdir()
            (output / "coverage.json").write_text("stale\n")
            with self.assertRaisesRegex(RuntimeError, "already exists"):
                audit.Audit("http://127.0.0.1:8899", output, audit.FixtureConfig())

    def test_expected_commit_rejection_preserves_existing_output(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "audit"
            output.mkdir()
            marker = output / "coverage.json"
            marker.write_text("preserve me\n")
            with patch.object(audit, "git_snapshot", return_value={"commit": "abc", "state": "dirty"}):
                with patch.dict(os.environ, {"MIB_BEACON_AUDIT_COMMIT": "abc"}, clear=True):
                    with self.assertRaisesRegex(audit.AuditFailure, "dirty worktree"):
                        audit.Audit(
                            "http://127.0.0.1:8899",
                            output,
                            audit.FixtureConfig(),
                            overwrite=True,
                        )
            self.assertEqual(marker.read_text(), "preserve me\n")

    def test_route_matrix_includes_all_required_routes_and_modes(self) -> None:
        routes = audit.route_scenarios("http://example.test")
        self.assertEqual(len(routes), len(audit.ROUTES) * len(audit.VIEWPORTS) * len(audit.THEMES))
        self.assertEqual(
            {item.route for item in routes},
            {route for route, _identity in audit.ROUTES},
        )
        self.assertIn("mibs", {item.route for item in routes})

    def test_command_palette_scenario_exercises_off_route_handoff(self) -> None:
        scenario = next(
            item
            for item in audit.interaction_scenarios(
                "http://example.test", audit.FixtureConfig()
            )
            if item.id == "palette-fallback"
        )
        self.assertIn("route", scenario.expected.lower())
        self.assertIn("command-palette", scenario.features)

    def test_reports_are_stored_per_commit_and_dirty_runs_are_kept_apart(self) -> None:
        clean = audit.default_output({"commit": "a" * 40, "state": "clean"})
        dirty = audit.default_output({"commit": "a" * 40, "state": "dirty"})
        self.assertEqual(clean, audit.OUTPUT_ROOT / ("a" * 12))
        self.assertEqual(dirty.name, "a" * 12 + "-dirty")


if __name__ == "__main__":
    unittest.main()
