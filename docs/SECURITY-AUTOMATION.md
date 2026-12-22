# Automation security boundaries

The Settings screen only manages EngineAPI automation profiles and run
operations. Secrets are write-only: the UI clears secret drafts after save and
never renders returned profile configuration as credentials or includes secrets
in run summaries.

Queue concurrency, per-rule rate limiting, and retention remain engine-owned
defaults until EngineAPI exposes a settings seam. The UI must not offer controls
that imply those values were changed when they were not.

Direct commands require an administrator-allowlisted template. Shell scripts
are a separate appliance-admin capability and are intentionally unavailable from
desktop/mobile local Settings. These gates prevent a shared local UI from
creating or enabling arbitrary process execution.
