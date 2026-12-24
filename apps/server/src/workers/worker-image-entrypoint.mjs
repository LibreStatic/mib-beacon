#!/usr/bin/env node

if (process.env.MIB_BEACON_WORKER_RUN !== 'true') {
  console.error(
    'MIB Beacon worker image is fail-closed: explicit worker execution is not enabled.',
  );
  process.exitCode = 78;
} else {
  try {
    const worker = await import('/app/worker-process.cjs');
    await worker.runWorkerProcessFromEnvironment();
  } catch {
    // Never print configuration, argv, environment, or crypto errors.
    console.error(
      'MIB Beacon worker image refused to start because its authenticated runtime configuration is invalid.',
    );
    process.exitCode = 78;
  }
}
