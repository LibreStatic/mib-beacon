import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { hostname, release, totalmem } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import {
  assessResponsiveness,
  calculateCancellationLatency,
  calculatePercentile,
  createParserBenchmarkInputs,
  summarizeHeartbeat,
  type CorpusBenchmarkSource,
  type ParserBenchmarkInput,
  type ResponsivenessAssessment,
} from '../../packages/smi/src/parse-benchmark';
import { parseModules, type ParsedBatch } from '../../packages/smi/src/parser';

const repositoryRoot = join(dirname(fileURLToPath(import.meta.url)), '../..');
const markdownPath = join(repositoryRoot, 'docs/audits/post-v1-parser-baseline.md');
const heartbeatIntervalMs = positiveInteger(process.env.PARSER_AUDIT_HEARTBEAT_MS, 25);
const repeats = boundedInteger(process.env.PARSER_AUDIT_REPEATS, 3, 1, 20);
const importHeavyLimit = boundedInteger(process.env.PARSER_AUDIT_CORPUS_LIMIT, 3, 0, 20);

interface CorpusLock {
  version: number;
  corpora: Record<string, { repository: string; revision: string; paths: string[] }>;
}

interface SelectedCorpusSource extends CorpusBenchmarkSource {
  importCount: number;
}

interface BenchmarkRun {
  inputId: string;
  kind: ParserBenchmarkInput['kind'];
  repeat: number;
  inputBytes: number;
  inputSha256: string;
  durationMs: number;
  heartbeat: ReturnType<typeof summarizeHeartbeat>;
  cancellationLatencyMs: number | null;
  cancellationMode: 'acknowledged-on-direct-parse-return';
  memory: {
    beforeBytes: number;
    sampledPeakBytes: number;
    afterBytes: number;
    sampling: 'before-and-after';
  };
  status: 'ok' | 'recovered-with-diagnostics' | 'failed' | 'exception';
  resultSha256: string;
  error?: string;
}

interface PlatformEvidence {
  target: string;
  status: 'tested-direct' | 'not-tested-external-gate';
  evidence: string;
}

interface AuditReport {
  schemaVersion: 1;
  generatedAt: string;
  host: {
    runtime: string;
    node: string;
    v8: string;
    platform: string;
    arch: string;
    osRelease: string;
    hostname: string;
    totalMemoryBytes: number;
  };
  corpus: {
    lock: CorpusLock;
    available: Record<string, boolean>;
    selectedImportHeavyFiles: { corpus: string; path: string; importCount: number }[];
  };
  inputs: {
    id: string;
    kind: ParserBenchmarkInput['kind'];
    name: string;
    corpus?: string;
    bytes: number;
    sha256: string;
  }[];
  runs: BenchmarkRun[];
  metrics: {
    sampleCount: number;
    maxMainThreadBlockMs: number | null;
    p95MainThreadBlockMs: number | null;
    largeModuleHeartbeatGapMs: number | null;
    cancellationAcknowledgementMs: number | null;
    deterministicResultHashes: boolean;
  };
  assessment: ResponsivenessAssessment;
  platformEvidence: PlatformEvidence[];
  caveats: string[];
}

const main = async (): Promise<void> => {
  const corpusLock = await readFile(
    join(repositoryRoot, 'dev/corpus/corpus-lock.json'),
    'utf8',
  ).then((content) => JSON.parse(content) as CorpusLock);
  const corpusSources = await readImportHeavySources(corpusLock, importHeavyLimit);
  const corpusAvailable = Object.fromEntries(
    await Promise.all(
      Object.keys(corpusLock.corpora).map(async (name) => [
        name,
        (await walkFiles(join(repositoryRoot, 'dev/corpus', name))).length > 0,
      ]),
    ),
  );
  const inputs = createParserBenchmarkInputs(corpusSources, importHeavyLimit);
  const runs: BenchmarkRun[] = [];

  for (const input of inputs) {
    for (let repeat = 1; repeat <= repeats; repeat += 1) {
      runs.push(await runDirectBenchmark(input, repeat));
    }
  }

  const durationSamples = runs.map(({ durationMs }) => durationMs);
  const largeHeartbeatGaps = runs
    .filter(({ kind }) => kind === 'large-valid-5mib')
    .flatMap(({ heartbeat }) => (heartbeat.maxGapMs === null ? [] : [heartbeat.maxGapMs]));
  const cancellationLatencies = runs.flatMap(({ cancellationLatencyMs }) =>
    cancellationLatencyMs === null ? [] : [cancellationLatencyMs],
  );
  const assessment = assessResponsiveness({
    maxMainThreadBlockMs: maxOrNull(durationSamples),
    p95MainThreadBlockMs: calculatePercentile(durationSamples, 95),
    largeModuleHeartbeatGapMs: maxOrNull(largeHeartbeatGaps),
    cancellationAcknowledgementMs: maxOrNull(cancellationLatencies),
  });
  const report: AuditReport = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    host: {
      runtime: process.versions.electron ? 'electron' : 'node-cli',
      node: process.version,
      v8: process.versions.v8,
      platform: process.platform,
      arch: process.arch,
      osRelease: release(),
      hostname: hostname(),
      totalMemoryBytes: totalmem(),
    },
    corpus: {
      lock: corpusLock,
      available: corpusAvailable,
      selectedImportHeavyFiles: corpusSources.map(({ corpus, path, importCount }) => ({
        corpus,
        path,
        importCount,
      })),
    },
    inputs: inputs.map((input) => ({
      id: input.id,
      kind: input.kind,
      name: input.name,
      ...(input.corpus ? { corpus: input.corpus } : {}),
      bytes: Buffer.byteLength(input.content),
      sha256: sha256(input.content),
    })),
    runs,
    metrics: {
      sampleCount: durationSamples.length,
      maxMainThreadBlockMs: roundNullable(maxOrNull(durationSamples)),
      p95MainThreadBlockMs: roundNullable(calculatePercentile(durationSamples, 95)),
      largeModuleHeartbeatGapMs: roundNullable(maxOrNull(largeHeartbeatGaps)),
      cancellationAcknowledgementMs: roundNullable(maxOrNull(cancellationLatencies)),
      deterministicResultHashes: hasDeterministicResults(runs),
    },
    assessment,
    platformEvidence: [
      {
        target: 'Node CLI',
        status: 'tested-direct',
        evidence: 'This audit executed the existing parser directly in the current Node process.',
      },
      {
        target: 'Electron renderer',
        status: 'not-tested-external-gate',
        evidence: 'No Electron renderer was launched by this local audit.',
      },
      {
        target: 'Web browser',
        status: 'not-tested-external-gate',
        evidence: 'No browser runtime was launched by this local audit.',
      },
      {
        target: 'Android',
        status: 'not-tested-external-gate',
        evidence:
          'No Android emulator or device was used; this Linux/Node run is not Android evidence.',
      },
      {
        target: 'iOS',
        status: 'not-tested-external-gate',
        evidence: 'No iOS runtime was used; no iOS evidence is claimed.',
      },
    ],
    caveats: [
      'This Task 1 audit measures only the existing direct parser; it adds no worker or offload path.',
      'The direct parser has no cancellation API, so cancellation is requested immediately before parsing and acknowledged only when synchronous parsing returns. This is not an interruptibility measurement.',
      'Heap peak is a sampled lower bound from before/after snapshots because synchronous parsing prevents in-flight polling on the same event loop.',
      'The complete machine-readable report is emitted as JSON on stdout. Only this Markdown summary is persisted in the permitted write set.',
    ],
  };

  await writeFile(markdownPath, renderMarkdown(report));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (!assessment.passed) process.exitCode = 1;
};

async function runDirectBenchmark(
  input: ParserBenchmarkInput,
  repeat: number,
): Promise<BenchmarkRun> {
  const inputSha256 = sha256(input.content);
  const inputBytes = Buffer.byteLength(input.content);
  const memoryBefore = process.memoryUsage().heapUsed;
  const startedAt = performance.now();
  const heartbeatTimestamps = [startedAt];
  const heartbeatTimer = setInterval(
    () => heartbeatTimestamps.push(performance.now()),
    heartbeatIntervalMs,
  );
  let parsed: ParsedBatch | undefined;
  let error: string | undefined;

  try {
    parsed = parseModules([{ name: input.name, content: input.content }]);
  } catch (caught) {
    error = caught instanceof Error ? caught.message : String(caught);
  }

  const acknowledgedAt = performance.now();
  heartbeatTimestamps.push(acknowledgedAt);
  const memoryAfter = process.memoryUsage().heapUsed;
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  clearInterval(heartbeatTimer);

  const status = error ? 'exception' : parserStatus(parsed!);
  return {
    inputId: input.id,
    kind: input.kind,
    repeat,
    inputBytes,
    inputSha256,
    durationMs: roundMs(acknowledgedAt - startedAt),
    heartbeat: summarizeHeartbeat(heartbeatTimestamps),
    cancellationLatencyMs: calculateCancellationLatency(startedAt, acknowledgedAt),
    cancellationMode: 'acknowledged-on-direct-parse-return',
    memory: {
      beforeBytes: memoryBefore,
      sampledPeakBytes: Math.max(memoryBefore, memoryAfter),
      afterBytes: memoryAfter,
      sampling: 'before-and-after',
    },
    status,
    resultSha256: sha256(JSON.stringify(parsed ?? { error })),
    ...(error ? { error } : {}),
  };
}

async function readImportHeavySources(
  lock: CorpusLock,
  limit: number,
): Promise<SelectedCorpusSource[]> {
  if (limit === 0) return [];
  const selected: SelectedCorpusSource[] = [];
  for (const corpus of Object.keys(lock.corpora).sort()) {
    const root = join(repositoryRoot, 'dev/corpus', corpus);
    for (const absolutePath of await walkFiles(root)) {
      const content = await readFile(absolutePath, 'utf8').catch(() => null);
      if (
        content === null ||
        !/(?:PIB-)?DEFINITIONS\s*::=\s*BEGIN/i.test(content.slice(0, 256 * 1024))
      ) {
        continue;
      }
      selected.push({
        corpus,
        path: relative(root, absolutePath),
        content,
        importCount: countImports(content),
      });
      selected.sort(compareCorpusSources);
      if (selected.length > limit) selected.pop();
    }
  }
  return selected.sort(compareCorpusSources);
}

async function walkFiles(root: string): Promise<string[]> {
  const output: string[] = [];
  for (const entry of await readdir(root, { withFileTypes: true }).catch(() => [])) {
    if (entry.name === '.git') continue;
    const path = join(root, entry.name);
    if (entry.isDirectory()) output.push(...(await walkFiles(path)));
    else if (entry.isFile()) output.push(path);
  }
  return output.sort();
}

function compareCorpusSources(left: SelectedCorpusSource, right: SelectedCorpusSource): number {
  return (
    right.importCount - left.importCount ||
    left.corpus.localeCompare(right.corpus) ||
    left.path.localeCompare(right.path)
  );
}

function countImports(content: string): number {
  return [...content.matchAll(/\bFROM\s+[A-Za-z][A-Za-z0-9-]*/gi)].length;
}

function parserStatus(parsed: ParsedBatch): BenchmarkRun['status'] {
  if (parsed.files.some(({ status }) => status === 'failed')) return 'failed';
  if (parsed.files.some(({ status }) => status === 'recovered-with-diagnostics')) {
    return 'recovered-with-diagnostics';
  }
  return 'ok';
}

function hasDeterministicResults(runs: readonly BenchmarkRun[]): boolean {
  const hashes = new Map<string, string>();
  for (const run of runs) {
    const previous = hashes.get(run.inputId);
    if (previous !== undefined && previous !== run.resultSha256) return false;
    hashes.set(run.inputId, run.resultSha256);
  }
  return true;
}

function maxOrNull(values: readonly number[]): number | null {
  return values.length === 0 ? null : Math.max(...values);
}

function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function roundMs(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundNullable(value: number | null): number | null {
  return value === null ? null : roundMs(value);
}

function positiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function boundedInteger(
  value: string | undefined,
  fallback: number,
  minimum: number,
  maximum: number,
): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isInteger(parsed) ? Math.min(maximum, Math.max(minimum, parsed)) : fallback;
}

function renderMarkdown(report: AuditReport): string {
  const checkRows = report.assessment.checks
    .map(
      ({ name, status, measuredMs, thresholdMs }) =>
        `| ${name} | ${status} | ${formatMetric(measuredMs)} | ${thresholdMs} ms |`,
    )
    .join('\n');
  const platformRows = report.platformEvidence
    .map(({ target, status, evidence }) => `| ${target} | ${status} | ${evidence} |`)
    .join('\n');
  const inputRows = report.inputs
    .map(
      ({ id, kind, bytes, sha256: inputSha256 }) =>
        `| ${id} | ${kind} | ${bytes} | \`${inputSha256}\` |`,
    )
    .join('\n');
  const corpusRows =
    report.corpus.selectedImportHeavyFiles.length === 0
      ? '| — | — | No fetched corpus files were available; run `pnpm corpus:fetch` for this optional subset. |'
      : report.corpus.selectedImportHeavyFiles
          .map(({ corpus, path, importCount }) => `| ${corpus} | ${path} | ${importCount} |`)
          .join('\n');

  return `# Post-v1 Parser Responsiveness Baseline

Generated at \`${report.generatedAt}\` on \`${report.host.runtime}\` \`${report.host.node}\` (\`${report.host.platform}\`/\`${report.host.arch}\`, \`${report.host.osRelease}\`).

## Scope

This is the Task 1 local baseline for the existing synchronous SMI parser. It runs direct parsing in one Node process and does not add or exercise a worker/offload implementation. The command emits the complete machine-readable JSON report to stdout; this Markdown file is the only persisted audit artifact in the permitted write set.

The thresholds are intentionally evaluated only for the host actually running this command. Android, iOS, browser, and Electron evidence is not inferred from this Linux/Node run.

## Host evidence

| Target | Status | Evidence |
| --- | --- | --- |
${platformRows}

## Locked inputs

| Input | Kind | Bytes | SHA-256 |
| --- | --- | --- | --- |
${inputRows}

The generated large fixture is exactly 5 MiB. The optional import-heavy inputs are selected deterministically from the locally fetched revisions in \`dev/corpus/corpus-lock.json\` by import count and path. Missing corpora are reported as missing, not substituted with unpinned network data.

### Selected corpus files

| Corpus | Path | Import references |
| --- | --- | --- |
${corpusRows}

## Direct measurements

- Samples: \`${report.metrics.sampleCount}\` (\`PARSER_AUDIT_REPEATS=${repeats}\`)
- Maximum main-thread block: **${formatMetric(report.metrics.maxMainThreadBlockMs)}**
- p95 main-thread block: **${formatMetric(report.metrics.p95MainThreadBlockMs)}**
- Maximum 5 MiB heartbeat gap: **${formatMetric(report.metrics.largeModuleHeartbeatGapMs)}**
- Maximum cancellation acknowledgement: **${formatMetric(report.metrics.cancellationAcknowledgementMs)}**
- Deterministic result hashes across repeats: **${report.metrics.deterministicResultHashes ? 'yes' : 'no'}**

| Check | Status | Measured | Threshold |
| --- | --- | ---: | ---: |
${checkRows}

**Direct threshold result: ${report.assessment.passed ? 'passed' : 'failed'}.** A failed direct threshold is evidence for a later offload decision; no offload is implemented in this slice.

## Evidence caveats

${report.caveats.map((caveat) => `- ${caveat}`).join('\n')}

## Reproduction

\`\`\`bash
pnpm audit:parser-responsiveness
\`\`\`

Optional local controls are \`PARSER_AUDIT_REPEATS\`, \`PARSER_AUDIT_HEARTBEAT_MS\`, and \`PARSER_AUDIT_CORPUS_LIMIT\`. The corpus source itself is never fetched by this audit; use \`pnpm corpus:fetch\` first when the locked import-heavy subset is desired.
`;
}

function formatMetric(value: number | null): string {
  return value === null ? 'not measured' : `${roundMs(value)} ms`;
}

await main();
