# Automation security boundaries

The Settings screen manages automation profiles, execution switches, limits and
run history through EngineAPI. Secrets are write-only: the UI clears secret
drafts after save, never renders them back, and never includes them in run
summaries.

Command execution is off by default. Two separate switches control it:

- Command actions run an administrator-defined template: an absolute executable
  path plus fixed arguments. Desktop, desktop daemon and appliance hosts can
  enable them.
- Shell script actions run a stored script and exist only on the appliance.

A switch is checked when a profile or action is saved and again when the run
executes. Arguments are passed as separate process arguments, never
concatenated into a command line. Processes get a minimal environment
(`PATH` plus the explicitly allowed variables), and the whole process group is
terminated on timeout or cancellation. Mobile hosts cannot run commands.

Each trap rule or watch can queue a limited number of runs per minute (10 by
default); runs over the limit are recorded as failed. Finished runs and their
events are deleted after the retention period (30 days by default), checked at
start and hourly. Both values are editable in Settings. Four runs execute at
once.

Failures that happen before a destination accepts anything are retried after 5,
30 and 120 seconds. Outcomes that cannot be determined are recorded as
`uncertain` and are never retried automatically.
