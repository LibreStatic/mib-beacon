/**
 * Renders sample monitoring exports from the bundled MIBs, exactly as the engine
 * does, so the official validators can check them.
 *
 *   tsx dev/monitoring-export-fixture/generate-sample.ts <output-directory>
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { BASE_MIBS } from '../../packages/smi/src/base-mibs.generated.ts';
import { createEngine } from '../../packages/core/src/engine.ts';
import { resolveMonitoringNode } from '../../packages/core/src/exports/resolve-node.ts';
import { createNodeTransport } from '../../packages/transport/src/node/index.ts';
import {
  buildMonitoringExportModel,
  type MonitoringExportDraft,
  type MonitoringNodeSelection,
} from '../../packages/core/src/exports/monitoring-model.ts';
import { renderPrometheusGenerator } from '../../packages/core/src/exports/prometheus.ts';
import { renderZabbixTemplate } from '../../packages/core/src/exports/zabbix.ts';

const output = resolve(process.argv[2] ?? 'monitoring-export-sample');
const data = mkdtempSync(join(tmpdir(), 'mibbeacon-export-sample-'));
const engine = createEngine(createNodeTransport({ host: 'cli-local', dataDir: data }), {
  dbPath: join(data, 'mibbeacon.db'),
});
const selectedNodes: MonitoringNodeSelection[] = [];
for (const name of [
  'sysUpTime',
  'sysName',
  'ifNumber',
  'ifTable',
  'ifDescr',
  'ifOperStatus',
  'ifInOctets',
]) {
  const node = await resolveMonitoringNode(engine.mibs, name);
  if (!node) throw new Error(`The bundled MIBs do not define ${name}.`);
  // One correction so the validators also see the override syntax.
  selectedNodes.push(
    name === 'ifInOctets' ? { node, override: { scale: 8, help: 'Inbound bits' } } : { node },
  );
}
const oid = (name: string) => selectedNodes.find(({ node }) => node.name === name)!.node.oid;

mkdirSync(join(output, 'mibs'), { recursive: true });
for (const { name, content } of BASE_MIBS) writeFileSync(join(output, 'mibs', name), content);

for (const [format, version, file] of [
  ['prometheus', '0.30.1', 'generator.yml'],
  ['zabbix', '7.4', 'template.yaml'],
] as const) {
  const draft: MonitoringExportDraft = {
    name: 'MIB Beacon interface sample',
    format,
    version,
    selectedNodes,
    includeDescriptions: true,
    intervalSeconds: 60,
    labels: { environment: 'lab' },
    lookups: [{ source: oid('ifOperStatus'), target: oid('ifDescr') }],
  };
  const { model, validation } = buildMonitoringExportModel(draft);
  if (!model) throw new Error(validation.errors.join(' '));
  const rendered =
    format === 'prometheus' ? renderPrometheusGenerator(model).yaml : renderZabbixTemplate(model).yaml;
  writeFileSync(join(output, file), rendered);
}
rmSync(data, { recursive: true, force: true });
process.exit(0);
