/**
 * Appliance backups. Creating and checksum verification run on the server; decrypting,
 * restoring, and upgrading need the private identity and are offline commands.
 */
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Field, Label, Mono } from '@mibbeacon/ui';
import type { Operations } from '@mibbeacon/appliance-client';
import type { BackupIntent } from '../../appliance-context';
import {
  Choices,
  Item,
  Loaded,
  MutationStatus,
  Panel,
  formatTime,
  styles,
  useMutations,
  useResource,
  type AdminContext,
} from './kit';

type Backup = Operations['listBackups']['response']['backups'][number];

const WHOLE = 'appliance';
const RUNNING_POLL_MS = 3_000;
const PALETTE_CLOSE_MS = 350;
const KEYGEN_COMMAND = 'age-keygen -o mibbeacon-backup-identity.txt';
const IDENTITY_MOUNT = '-v "$ID:/run/backup-identity:ro" mibbeacon-server';

export const formatBytes = (bytes: number): string => {
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  const unit = bytes > 0 ? Math.min(Math.floor(Math.log2(bytes) / 10), units.length - 1) : 0;
  return `${(bytes / 1024 ** unit).toFixed(unit ? 1 : 0)} ${units[unit]}`;
};

/** `20261222T101112123Z`, as in the archive name. */
export const archiveTime = (stamp: string): number =>
  Date.parse(
    stamp.replace(
      /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(\d{3})Z$/,
      '$1-$2-$3T$4:$5:$6.$7Z',
    ),
  ) || 0;

/** The commands of the operations guide for one archive. */
export function offlineCommands(name: string, full: boolean) {
  const identity = `--archive ${name} --identity-file /run/backup-identity`;
  const newKey = '--new-master-key-file /run/secrets/mibbeacon-server-key';
  return {
    backupCmdCopy: `compose cp mibbeacon-server:/backups/${name} ./offsite/`,
    backupCmdVerify: `offline ${IDENTITY_MOUNT} node dist/cli.cjs verify ${identity}`,
    ...(full
      ? {
          backupCmdRehearse: `compose stop mibbeacon-server\noffline ${IDENTITY_MOUNT} node dist/cli.cjs rehearse ${identity} ${newKey}\ncompose start mibbeacon-server`,
        }
      : {}),
    backupCmdRestore: `compose stop mibbeacon-server\noffline ${IDENTITY_MOUNT} node dist/cli.cjs restore ${identity}${full ? ` ${newKey}` : ''}\ncompose up -d --wait`,
  } as const;
}

const UPGRADE_COMMANDS = {
  backupCmdUpgrade: `compose stop mibbeacon-server\noffline ${IDENTITY_MOUNT} node dist/cli.cjs upgrade --identity-file /run/backup-identity\ncompose up -d --wait`,
  backupCmdRollback:
    'compose stop mibbeacon-server\noffline mibbeacon-server node dist/cli.cjs rollback',
} as const;

export function BackupsSection({
  context,
  intent,
}: {
  context: AdminContext;
  /** A Command Palette request; a new `sequence` runs it once. */
  intent?: BackupIntent | null;
}) {
  const { api, t, session } = context;
  const backups = useResource(async () => (await api.call('listBackups')).data, [api]);
  const changes = useMutations(context, () => backups.reload());
  const checks = useMutations(context, () => backups.reload());
  const [recipient, setRecipient] = useState('');
  const [scope, setScope] = useState(WHOLE);
  const [keep, setKeep] = useState('');
  const [verified, setVerified] = useState<Record<string, boolean>>({});
  const [shown, setShown] = useState<string | null>(null);
  const [focus, setFocus] = useState(0);
  const handled = useRef(0);

  const running = backups.data?.running === true;
  const { reload } = backups;
  // A backup started elsewhere (another administrator, cron) still finishes on screen.
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => void reload(), RUNNING_POLL_MS);
    return () => clearInterval(timer);
  }, [running, reload]);

  const kept = keep.trim();
  const valid = recipient.trim().startsWith('age1') && /^\d{0,4}$/.test(kept);
  const busy = changes.busy || running;
  const create = () => {
    if (!valid || busy) return;
    void changes.run(() =>
      api.call('createBackup', {
        body: {
          recipient: recipient.trim(),
          ...(scope === WHOLE ? {} : { tenantId: scope }),
          ...(kept ? { keep: Number(kept) } : {}),
        },
      }),
    );
  };
  const verify = (name: string) =>
    void checks.run(async () => {
      const result = await api.call('verifyBackup', { params: { name }, body: {} });
      setVerified((value) => ({ ...value, [name]: result.data.intact }));
    });

  const newest = backups.data?.backups[0]?.name;
  const ready = backups.data !== undefined;
  useEffect(() => {
    if (!intent || intent.sequence === handled.current) return;
    if (intent.kind === 'verify' && !ready) return;
    handled.current = intent.sequence;
    // The Command Palette restores focus while it closes, so the field takes it afterwards.
    if (intent.kind === 'create') setTimeout(() => setFocus(intent.sequence), PALETTE_CLOSE_MS);
    else if (intent.kind === 'refresh') void reload();
    else if (newest) verify(newest);
  });

  const kind = (backup: Backup) => {
    if (backup.kind === 'full') return t('backupWhole');
    const id = backup.kind.slice('tenant-'.length);
    return `${t('tenant')}: ${session.tenants.find((item) => item.id === id)?.name ?? id}`;
  };
  const commands = (entries: Record<string, string>) =>
    Object.entries(entries).map(([label, command]) => (
      <View key={label} style={styles.field}>
        <Label tone="dim" size={12}>
          {t(label as 'backupCmdCopy')}
        </Label>
        <Mono>{command}</Mono>
      </View>
    ));

  return (
    <>
      <Panel title={t('backups')} hint={t('backupsHint')}>
        <Field
          key={focus}
          autoFocus={focus > 0}
          label={t('backupRecipient')}
          value={recipient}
          onChangeText={setRecipient}
          onSubmitEditing={create}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
        />
        {recipient.trim() ? null : (
          <View style={styles.field}>
            <Label tone="dim" size={12}>
              {t('backupRecipientHelp')}
            </Label>
            <Mono>{KEYGEN_COMMAND}</Mono>
          </View>
        )}
        <Choices
          label={t('backupScope')}
          options={[
            { value: WHOLE, label: t('backupWhole') },
            ...session.tenants.map((item) => ({ value: item.id, label: item.name })),
          ]}
          selected={[scope]}
          onSelect={setScope}
        />
        <Field
          label={`${t('backupKeep')} (${t('backupKeepDefault')}: ${backups.data?.keep ?? '…'})`}
          value={keep}
          onChangeText={setKeep}
          inputMode="numeric"
        />
        <View style={styles.actions}>
          <Button
            title={t('createBackup')}
            disabled={!valid || busy}
            loading={changes.busy}
            onPress={create}
          />
        </View>
        {running && !changes.busy ? <Label tone="warn">{t('backupRunning')}</Label> : null}
        <MutationStatus context={context} state={changes.state} />
        {checks.state.phase === 'success' ? null : (
          <MutationStatus context={context} state={checks.state} />
        )}
        {backups.data ? (
          <Label tone="dim" size={12}>
            {/* The path stays left-to-right inside a right-to-left sentence. */}
            {`${t('backupFolder')}: \u2066${backups.data.directory}\u2069`}
          </Label>
        ) : null}
        <Loaded context={context} resource={backups} isEmpty={(data) => !data.backups.length}>
          {(data) =>
            data.backups.map((backup, index) => (
              <Item
                key={backup.name}
                title={backup.name}
                details={[
                  `${t('backupKind')}: ${kind(backup)}`,
                  `${t('backupCreated')}: ${formatTime(archiveTime(backup.createdAt))}`,
                  `${t('backupSize')}: ${formatBytes(backup.bytes)}`,
                  index === 0 && t('backupNewest'),
                ]}
                actions={
                  <>
                    <Button
                      small
                      variant="ghost"
                      title={t('backupVerify')}
                      disabled={checks.busy}
                      onPress={() => verify(backup.name)}
                    />
                    <Button
                      small
                      variant="ghost"
                      title={t('backupShowCopy')}
                      onPress={() =>
                        setShown((value) => (value === backup.name ? null : backup.name))
                      }
                    />
                  </>
                }
              >
                {verified[backup.name] === undefined ? null : (
                  <View accessibilityLiveRegion="polite">
                    <Label tone={verified[backup.name] ? 'ok' : 'error'}>
                      {t(verified[backup.name] ? 'backupIntact' : 'backupDamaged')}
                    </Label>
                  </View>
                )}
                {shown === backup.name
                  ? commands(offlineCommands(backup.name, backup.kind === 'full'))
                  : null}
              </Item>
            ))
          }
        </Loaded>
      </Panel>
      <Panel title={t('backupOffline')} hint={t('backupOfflineHint')}>
        <Mono>docs/APPLIANCE-OPERATIONS.md</Mono>
        {commands(UPGRADE_COMMANDS)}
      </Panel>
    </>
  );
}
