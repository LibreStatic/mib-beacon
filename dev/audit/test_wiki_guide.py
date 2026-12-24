from __future__ import annotations

import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image


MODULE_PATH = Path(__file__).with_name("wiki-guide.py")
AUDIT_MODULE_PATH = Path(__file__).with_name("ui-browser-audit.py")
SPEC = importlib.util.spec_from_file_location("mib_beacon_wiki_guide", MODULE_PATH)
assert SPEC is not None and SPEC.loader is not None
wiki_guide = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = wiki_guide
SPEC.loader.exec_module(wiki_guide)


def _write_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(value, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )


def make_synthetic_repository(root: Path) -> tuple[Path, Path, Path]:
    readme = root / "README.md"
    readme.write_text(
        "\n".join(
            (
                "# Synthetic project",
                "",
                "## Quick links",
                "",
                "- **Source:** <https://example.test/project>",
                "- **License:** [`LICENSE`](LICENSE)",
                "",
                "## Notes",
                "",
                "Synthetic fixture.",
                "",
            )
        ),
        encoding="utf-8",
    )
    (root / "LICENSE").write_text("Synthetic license\n", encoding="utf-8")

    audit = root / "docs/audits/ui-browser"
    passes = audit / "raw/passes"
    passes.mkdir(parents=True)
    scenarios: dict[str, dict[str, object]] = {}

    def add_scenario(scenario_id: str) -> dict[str, object]:
        return scenarios.setdefault(scenario_id, {"id": scenario_id, "status": "pass"})

    feature_coverage: dict[str, dict[str, object]] = {}
    for feature, required_paths in wiki_guide.REQUIRED_FEATURE_MANIFEST.items():
        path_entries: dict[str, object] = {}
        for path_kind in required_paths:
            scenario_id = f"manifest-{feature}-{path_kind}"
            add_scenario(scenario_id)
            path_entries[path_kind] = {
                "plannedScenarios": [scenario_id],
                "scenarioStatuses": ["pass"],
                "status": "pass",
            }
        feature_coverage[feature] = {"paths": path_entries}

    matrix_coverage: dict[str, dict[str, str]] = {}
    for route in wiki_guide.ROUTES:
        matrix_coverage[route] = {}
        for viewport in wiki_guide.VIEWPORTS:
            for theme in wiki_guide.THEMES:
                matrix_coverage[route][f"{viewport}/{theme}"] = "pass"
                add_scenario(f"route-{route}-{viewport}-{theme}")

    for index, page in enumerate(wiki_guide.PAGE_SPECS, 1):
        screenshot = passes / f"{page.scenario_id}.png"
        Image.new(
            "RGB",
            (640, 360),
            ((index * 31) % 220 + 20, (index * 47) % 220 + 20, (index * 61) % 220 + 20),
        ).save(screenshot, format="PNG", compress_level=9)
        scenario = add_scenario(page.scenario_id)
        scenario["evidence"] = {
            "screenshot": screenshot.relative_to(audit).as_posix()
        }

    scenario_list = [scenarios[key] for key in sorted(scenarios)]
    coverage = {
        "coverageGaps": [],
        "defects": [],
        "featureCoverage": feature_coverage,
        "firstDefect": None,
        "fixtureBlocks": [],
        "matrixCoverage": matrix_coverage,
        "planFingerprint": "a" * 64,
        "plannedScenarioCount": len(scenario_list),
        "scenarios": scenario_list,
        "schemaVersion": 3,
        "status": "pass",
        "testedCommit": "b" * 40,
    }
    coverage_path = audit / "coverage.json"
    _write_json(coverage_path, coverage)
    return coverage_path, root / "docs/wiki", readme


def tree_bytes(root: Path) -> dict[str, bytes]:
    return {
        path.relative_to(root).as_posix(): path.read_bytes()
        for path in sorted(root.rglob("*"))
        if path.is_file()
    }


class WikiGuideTests(unittest.TestCase):
    def test_publication_contract_matches_browser_audit_runner(self) -> None:
        spec = importlib.util.spec_from_file_location(
            "mib_beacon_ui_browser_audit_for_wiki", AUDIT_MODULE_PATH
        )
        assert spec is not None and spec.loader is not None
        audit = importlib.util.module_from_spec(spec)
        sys.modules[spec.name] = audit
        spec.loader.exec_module(audit)

        self.assertEqual(
            dict(wiki_guide.REQUIRED_FEATURE_MANIFEST),
            {key: tuple(value) for key, value in audit.FEATURE_REQUIREMENTS.items()},
        )
        self.assertEqual(
            set(wiki_guide.required_matrix_scenario_ids()),
            {
                scenario.id
                for scenario in audit.route_scenarios("http://example.test")
            },
        )
        scenarios = {
            scenario.id: scenario
            for scenario in audit.scenarios(
                "http://example.test", audit.FixtureConfig()
            )
        }
        for page in wiki_guide.PAGE_SPECS:
            self.assertIn(page.scenario_id, scenarios)
            self.assertTrue(scenarios[page.scenario_id].capture_pass)

    def test_dry_run_is_deterministic_and_does_not_publish(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            coverage, wiki, readme = make_synthetic_repository(root)
            original_readme = readme.read_bytes()

            result = wiki_guide.dry_run(
                root, coverage, final=True, readme=readme
            )

            self.assertEqual(result.page_count, len(wiki_guide.PAGE_SPECS) + 1)
            self.assertEqual(result.asset_count, len(wiki_guide.PAGE_SPECS))
            self.assertFalse(wiki.exists())
            self.assertEqual(readme.read_bytes(), original_readme)

            state = wiki_guide.validate_coverage_gate(coverage)
            first = root / "first-stage"
            second = root / "second-stage"
            wiki_guide.build_wiki(first, state)
            wiki_guide.build_wiki(second, state)
            self.assertEqual(tree_bytes(first), tree_bytes(second))

    def test_coverage_gate_requires_overall_and_feature_path_passes(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            coverage, _wiki, _readme = make_synthetic_repository(root)
            data = json.loads(coverage.read_text(encoding="utf-8"))
            data["status"] = "fail"
            missing_feature = next(iter(wiki_guide.REQUIRED_FEATURE_MANIFEST))
            del data["featureCoverage"][missing_feature]
            _write_json(coverage, data)

            with self.assertRaises(wiki_guide.CoverageGateError) as raised:
                wiki_guide.validate_coverage_gate(coverage)

            message = str(raised.exception)
            self.assertIn("overall status", message)
            self.assertIn(missing_feature, message)

    def test_final_publish_adds_one_readme_link_and_validates_assets(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            coverage, wiki, readme = make_synthetic_repository(root)

            result = wiki_guide.publish(
                root,
                coverage,
                wiki,
                final=True,
                readme=readme,
            )
            state = wiki_guide.validate_coverage_gate(coverage)
            validated = wiki_guide.validate_wiki(
                root, wiki, state, final=True, readme=readme
            )
            self.assertEqual(result, validated)
            self.assertEqual(
                readme.read_text(encoding="utf-8").splitlines().count(
                    wiki_guide.README_QUICK_LINK
                ),
                1,
            )

            page = wiki_guide.PAGE_SPECS[0]
            asset = wiki / "assets" / f"{page.slug}.png"
            self.assertTrue(asset.read_bytes().startswith(wiki_guide.PNG_SIGNATURE))
            with Image.open(asset) as image:
                self.assertEqual(image.size, (640, 360))
                self.assertEqual(image.info["wiki-guide-page"], page.slug)
                self.assertEqual(
                    image.info["wiki-guide-callouts"],
                    ",".join(str(number) for number in range(1, len(page.steps) + 1)),
                )

            before = tree_bytes(wiki)
            readme_before = readme.read_bytes()
            wiki_guide.publish(root, coverage, wiki, final=True, readme=readme)
            self.assertEqual(tree_bytes(wiki), before)
            self.assertEqual(readme.read_bytes(), readme_before)

    def test_default_coverage_is_the_only_per_commit_report(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            with self.assertRaises(wiki_guide.ValidationError):
                wiki_guide.default_coverage(root)
            first = wiki_guide.COVERAGE_ROOT / "aaaaaaaaaaaa" / "coverage.json"
            _write_json(root / first, {})
            self.assertEqual(wiki_guide.default_coverage(root), first)
            _write_json(root / wiki_guide.COVERAGE_ROOT / "bbbbbbbbbbbb" / "coverage.json", {})
            with self.assertRaises(wiki_guide.ValidationError):
                wiki_guide.default_coverage(root)

    def test_broken_markdown_and_image_signature_are_rejected(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            coverage, wiki, readme = make_synthetic_repository(root)
            wiki_guide.publish(root, coverage, wiki, final=True, readme=readme)
            state = wiki_guide.validate_coverage_gate(coverage)

            index = wiki / "index.md"
            index.write_text(
                index.read_text(encoding="utf-8") + "\n[Broken](missing.md)\n",
                encoding="utf-8",
            )
            with self.assertRaises(wiki_guide.ValidationError):
                wiki_guide.validate_wiki(root, wiki, state, final=True, readme=readme)

        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            coverage, wiki, readme = make_synthetic_repository(root)
            wiki_guide.publish(root, coverage, wiki, final=True, readme=readme)
            state = wiki_guide.validate_coverage_gate(coverage)
            asset = wiki / "assets" / f"{wiki_guide.PAGE_SPECS[0].slug}.png"
            asset.write_bytes(b"not a png")
            with self.assertRaises(wiki_guide.ValidationError):
                wiki_guide.validate_wiki(root, wiki, state, final=True, readme=readme)

    def test_failed_staging_preserves_existing_wiki_and_readme(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            coverage, wiki, readme = make_synthetic_repository(root)
            wiki.mkdir(parents=True)
            sentinel = wiki / "sentinel.txt"
            sentinel.write_text("keep me\n", encoding="utf-8")
            readme_before = readme.read_bytes()
            page = wiki_guide.PAGE_SPECS[-1]
            scenario = json.loads(coverage.read_text(encoding="utf-8"))["scenarios"]
            evidence = next(item for item in scenario if item["id"] == page.scenario_id)[
                "evidence"
            ]["screenshot"]
            (coverage.parent / evidence).unlink()

            with self.assertRaises(wiki_guide.ValidationError):
                wiki_guide.publish(
                    root,
                    coverage,
                    wiki,
                    final=True,
                    readme=readme,
                )

            self.assertEqual(sentinel.read_text(encoding="utf-8"), "keep me\n")
            self.assertEqual(readme.read_bytes(), readme_before)
            self.assertEqual(tree_bytes(wiki), {"sentinel.txt": b"keep me\n"})


if __name__ == "__main__":
    unittest.main()
