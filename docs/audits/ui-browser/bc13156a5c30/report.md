# Browser UI audit

Status: **fail**
Tested commit: `bc13156a5c306a88e87caf47d7f4a319bad21916`
Tested worktree: **clean** (0 changed paths)
Base URL: `http://127.0.0.1:8899`
Execution policy: **continue-through-all-defects**
Fixture mode: **programmable**
Defects: **1** · fixture blocks: **0**

| Scenario                         | Viewport      | Theme | Status |
| -------------------------------- | ------------- | ----- | ------ |
| route-browse-phone-light         | phone         | light | pass   |
| route-live-mibs-phone-light      | phone         | light | pass   |
| route-results-phone-light        | phone         | light | pass   |
| route-agents-phone-light         | phone         | light | pass   |
| route-traps-phone-light          | phone         | light | pass   |
| route-tools-phone-light          | phone         | light | pass   |
| route-mibs-phone-light           | phone         | light | pass   |
| route-settings-phone-light       | phone         | light | pass   |
| route-browse-phone-dark          | phone         | dark  | pass   |
| route-live-mibs-phone-dark       | phone         | dark  | pass   |
| route-results-phone-dark         | phone         | dark  | pass   |
| route-agents-phone-dark          | phone         | dark  | pass   |
| route-traps-phone-dark           | phone         | dark  | pass   |
| route-tools-phone-dark           | phone         | dark  | pass   |
| route-mibs-phone-dark            | phone         | dark  | pass   |
| route-settings-phone-dark        | phone         | dark  | pass   |
| route-browse-tablet-light        | tablet        | light | pass   |
| route-live-mibs-tablet-light     | tablet        | light | pass   |
| route-results-tablet-light       | tablet        | light | pass   |
| route-agents-tablet-light        | tablet        | light | pass   |
| route-traps-tablet-light         | tablet        | light | pass   |
| route-tools-tablet-light         | tablet        | light | pass   |
| route-mibs-tablet-light          | tablet        | light | pass   |
| route-settings-tablet-light      | tablet        | light | pass   |
| route-browse-tablet-dark         | tablet        | dark  | pass   |
| route-live-mibs-tablet-dark      | tablet        | dark  | pass   |
| route-results-tablet-dark        | tablet        | dark  | pass   |
| route-agents-tablet-dark         | tablet        | dark  | pass   |
| route-traps-tablet-dark          | tablet        | dark  | pass   |
| route-tools-tablet-dark          | tablet        | dark  | pass   |
| route-mibs-tablet-dark           | tablet        | dark  | pass   |
| route-settings-tablet-dark       | tablet        | dark  | pass   |
| route-browse-desktop-light       | desktop       | light | pass   |
| route-live-mibs-desktop-light    | desktop       | light | pass   |
| route-results-desktop-light      | desktop       | light | pass   |
| route-agents-desktop-light       | desktop       | light | pass   |
| route-traps-desktop-light        | desktop       | light | pass   |
| route-tools-desktop-light        | desktop       | light | pass   |
| route-mibs-desktop-light         | desktop       | light | pass   |
| route-settings-desktop-light     | desktop       | light | pass   |
| route-browse-desktop-dark        | desktop       | dark  | pass   |
| route-live-mibs-desktop-dark     | desktop       | dark  | pass   |
| route-results-desktop-dark       | desktop       | dark  | pass   |
| route-agents-desktop-dark        | desktop       | dark  | pass   |
| route-traps-desktop-dark         | desktop       | dark  | pass   |
| route-tools-desktop-dark         | desktop       | dark  | pass   |
| route-mibs-desktop-dark          | desktop       | dark  | pass   |
| route-settings-desktop-dark      | desktop       | dark  | pass   |
| phone-more-success               | phone         | light | pass   |
| phone-more-cancel                | phone         | dark  | pass   |
| palette-fallback                 | desktop       | light | pass   |
| palette-keyboard                 | desktop       | dark  | pass   |
| palette-cancel                   | phone         | light | pass   |
| shortcuts-button                 | phone         | light | pass   |
| shortcuts-keyboard               | desktop       | dark  | pass   |
| shortcuts-cancel                 | desktop       | light | pass   |
| pane-resize-pointer              | desktop       | light | pass   |
| pane-resize-keyboard             | desktop       | dark  | pass   |
| packet-console-workflow          | desktop       | dark  | pass   |
| packet-console-collapse          | phone         | light | pass   |
| packet-console-pcapng            | desktop       | light | pass   |
| query-layout-portrait-fold       | portrait-fold | light | pass   |
| query-layout-square-fold         | square-fold   | dark  | pass   |
| browse-search                    | desktop       | light | pass   |
| browse-search-validation         | phone         | dark  | pass   |
| browse-tree-keyboard             | desktop       | light | pass   |
| browse-action-get                | desktop       | dark  | pass   |
| browse-action-cancel             | phone         | light | pass   |
| live-mibs-scan                   | desktop       | light | pass   |
| live-mibs-validation             | phone         | dark  | pass   |
| live-mibs-cancel                 | phone         | light | pass   |
| query-read-operations            | desktop       | light | pass   |
| query-unreachable-agent          | desktop       | dark  | pass   |
| query-walk-cancel                | desktop       | light | pass   |
| query-set-success                | desktop       | dark  | pass   |
| query-set-validation             | phone         | light | pass   |
| query-set-cancel                 | desktop       | light | pass   |
| query-table-view                 | desktop       | light | pass   |
| query-saved-work                 | desktop       | dark  | pass   |
| query-saved-work-cancel          | phone         | light | pass   |
| query-downloads                  | desktop       | light | pass   |
| agent-profile-success            | desktop       | light | pass   |
| agent-profile-validation         | phone         | dark  | pass   |
| agent-profile-cancel             | phone         | light | pass   |
| agent-group-success              | desktop       | dark  | pass   |
| agent-group-cancel               | phone         | light | pass   |
| trap-receiver-success            | desktop       | light | pass   |
| trap-receiver-failure            | desktop       | dark  | fail   |
| trap-receiver-cancel             | phone         | light | pass   |
| trap-sender-capture              | desktop       | light | pass   |
| trap-sender-validation           | phone         | dark  | pass   |
| trap-sender-cancel               | phone         | light | pass   |
| trap-persistence                 | desktop       | dark  | pass   |
| trap-persistence-cancel          | desktop       | light | pass   |
| trap-exports                     | desktop       | light | pass   |
| tools-navigation                 | phone         | dark  | pass   |
| tools-graph-success              | desktop       | light | pass   |
| tools-graph-validation           | desktop       | dark  | pass   |
| tools-graph-cancel               | phone         | light | pass   |
| tools-graph-download             | desktop       | light | pass   |
| tools-watch-success              | desktop       | dark  | pass   |
| tools-watch-validation           | phone         | light | pass   |
| tools-discovery-success          | desktop       | light | pass   |
| tools-discovery-validation       | phone         | dark  | pass   |
| tools-discovery-cancel           | desktop       | light | pass   |
| tools-compare-success            | desktop       | light | pass   |
| tools-compare-validation         | phone         | dark  | pass   |
| tools-compare-export             | desktop       | dark  | pass   |
| tools-ports-success              | desktop       | light | pass   |
| tools-ports-cancel               | desktop       | dark  | pass   |
| tools-switch-map-success         | desktop       | light | pass   |
| tools-switch-map-cancel          | phone         | light | pass   |
| tools-cisco-success              | desktop       | dark  | pass   |
| tools-cisco-cancel               | phone         | dark  | pass   |
| tools-reachability-success       | desktop       | light | pass   |
| tools-reachability-failure       | desktop       | dark  | pass   |
| tools-reachability-cancel        | desktop       | light | pass   |
| monitoring-export-success        | desktop       | light | pass   |
| monitoring-export-validation     | phone         | dark  | pass   |
| monitoring-export-download       | desktop       | dark  | pass   |
| mib-import-success               | desktop       | light | pass   |
| mib-import-validation            | phone         | dark  | pass   |
| mib-import-cancel                | phone         | light | pass   |
| mib-workspace-success            | desktop       | light | pass   |
| mib-workspace-validation         | desktop       | dark  | pass   |
| mib-workspace-cancel             | phone         | light | pass   |
| mib-workspace-download           | desktop       | light | pass   |
| settings-all-sections            | desktop       | light | pass   |
| settings-appearance-validation   | phone         | dark  | pass   |
| settings-language-revert         | desktop       | light | pass   |
| settings-live-cancel             | desktop       | dark  | pass   |
| settings-tools-validation        | desktop       | light | pass   |
| settings-notification-validation | desktop       | dark  | pass   |
| settings-layout-cancel           | desktop       | light | pass   |
| settings-privacy-cancel          | desktop       | dark  | pass   |
| settings-cache-validation        | desktop       | light | pass   |
| settings-source-success          | desktop       | dark  | pass   |
| settings-source-validation       | desktop       | light | pass   |
| settings-source-cancel           | phone         | light | pass   |
| settings-transfer-validation     | desktop       | dark  | pass   |
| settings-diagnostics-download    | desktop       | light | pass   |
| websocket-inflight-failure       | desktop       | dark  | pass   |
| login-success                    | phone         | light | pass   |
| login-failure                    | desktop       | dark  | pass   |

## Required feature paths

| Feature                 | Path       | Status |
| ----------------------- | ---------- | ------ |
| route-browse            | matrix     | pass   |
| route-live-mibs         | matrix     | pass   |
| route-query             | matrix     | pass   |
| route-agents            | matrix     | pass   |
| route-traps             | matrix     | pass   |
| route-tools             | matrix     | pass   |
| route-mib-catalog       | matrix     | pass   |
| route-settings          | matrix     | pass   |
| responsive-layout       | matrix     | pass   |
| theme-rendering         | matrix     | pass   |
| accessibility-names     | matrix     | pass   |
| scrolling-and-overflow  | matrix     | pass   |
| phone-more-navigation   | success    | pass   |
| phone-more-navigation   | cancel     | pass   |
| command-palette         | success    | pass   |
| command-palette         | keyboard   | pass   |
| command-palette         | cancel     | pass   |
| keyboard-shortcuts      | success    | pass   |
| keyboard-shortcuts      | keyboard   | pass   |
| keyboard-shortcuts      | cancel     | pass   |
| pane-resizing           | success    | pass   |
| pane-resizing           | keyboard   | pass   |
| packet-console          | success    | pass   |
| packet-console          | cancel     | pass   |
| packet-console          | download   | pass   |
| browse-search           | success    | pass   |
| browse-search           | validation | pass   |
| browse-tree             | success    | pass   |
| browse-tree             | keyboard   | pass   |
| browse-actions          | success    | pass   |
| browse-actions          | cancel     | pass   |
| live-mibs               | success    | pass   |
| live-mibs               | validation | pass   |
| live-mibs               | cancel     | pass   |
| query-get               | success    | pass   |
| query-get               | failure    | pass   |
| query-get-next          | success    | pass   |
| query-get-bulk          | success    | pass   |
| query-walk              | success    | pass   |
| query-walk              | cancel     | pass   |
| query-set               | success    | pass   |
| query-set               | validation | pass   |
| query-set               | cancel     | pass   |
| query-table-view        | success    | pass   |
| query-saved-work        | success    | pass   |
| query-saved-work        | cancel     | pass   |
| query-exports           | download   | pass   |
| agent-profiles          | success    | pass   |
| agent-profiles          | validation | pass   |
| agent-profiles          | cancel     | pass   |
| agent-groups            | success    | pass   |
| agent-groups            | cancel     | pass   |
| traps-receiver          | success    | pass   |
| traps-receiver          | failure    | fail   |
| traps-receiver          | cancel     | pass   |
| traps-sender            | success    | pass   |
| traps-sender            | validation | pass   |
| traps-sender            | cancel     | pass   |
| traps-capture           | success    | pass   |
| traps-persistence       | success    | pass   |
| traps-persistence       | cancel     | pass   |
| traps-exports           | download   | pass   |
| tools-navigation        | success    | pass   |
| tools-graphs            | success    | pass   |
| tools-graphs            | validation | pass   |
| tools-graphs            | cancel     | pass   |
| tools-graphs            | download   | pass   |
| tools-watches           | success    | pass   |
| tools-watches           | validation | pass   |
| tools-discovery         | success    | pass   |
| tools-discovery         | validation | pass   |
| tools-discovery         | cancel     | pass   |
| tools-compare           | success    | pass   |
| tools-compare           | validation | pass   |
| tools-compare           | download   | pass   |
| tools-ports             | success    | pass   |
| tools-ports             | cancel     | pass   |
| tools-switch-map        | success    | pass   |
| tools-switch-map        | cancel     | pass   |
| tools-cisco-snapshot    | success    | pass   |
| tools-cisco-snapshot    | cancel     | pass   |
| tools-reachability      | success    | pass   |
| tools-reachability      | failure    | pass   |
| tools-reachability      | cancel     | pass   |
| monitoring-exports      | success    | pass   |
| monitoring-exports      | validation | pass   |
| monitoring-exports      | download   | pass   |
| mib-import              | success    | pass   |
| mib-import              | validation | pass   |
| mib-import              | cancel     | pass   |
| mib-workspace           | success    | pass   |
| mib-workspace           | validation | pass   |
| mib-workspace           | cancel     | pass   |
| mib-workspace           | download   | pass   |
| settings-appearance     | success    | pass   |
| settings-appearance     | validation | pass   |
| settings-language       | success    | pass   |
| settings-language       | cancel     | pass   |
| settings-runtime        | success    | pass   |
| settings-live-mibs      | success    | pass   |
| settings-live-mibs      | cancel     | pass   |
| settings-tools          | success    | pass   |
| settings-tools          | validation | pass   |
| settings-updates        | success    | pass   |
| settings-notifications  | success    | pass   |
| settings-notifications  | validation | pass   |
| settings-layout         | success    | pass   |
| settings-layout         | cancel     | pass   |
| settings-privacy        | success    | pass   |
| settings-privacy        | cancel     | pass   |
| settings-cache          | success    | pass   |
| settings-cache          | validation | pass   |
| settings-sources        | success    | pass   |
| settings-sources        | validation | pass   |
| settings-sources        | cancel     | pass   |
| settings-transfer       | success    | pass   |
| settings-transfer       | validation | pass   |
| settings-activity-about | success    | pass   |
| settings-diagnostics    | download   | pass   |
| websocket-failure       | failure    | pass   |
| login                   | success    | pass   |
| login                   | failure    | pass   |

## First defect

- **Scenario:** `trap-receiver-failure`
- **Observed:** Locator.wait_for: Timeout 10000ms exceeded.
  Call log:
  - waiting for get_by_text("Enter a listen port from 1 to 65535.").first to be visible

- **Evidence:** [raw/trap-receiver-failure-reproduction.md](raw/trap-receiver-failure-reproduction.md)
- Later scenarios continued in isolated browser contexts.
