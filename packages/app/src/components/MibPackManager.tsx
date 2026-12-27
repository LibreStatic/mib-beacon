import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import type {
  ResolverPackConsentPreview,
  ResolverPackOperationHandle,
  ResolverPackOperationStatus,
  ResolverPackPublisher,
  ResolverPackSettings,
  ResolverPackSummary,
} from '@mibbeacon/core/client';
import {
  FocusPressable,
  a11yState,
  Button,
  Chip,
  Dialog,
  Field,
  Label,
  Mono,
  Pill,
  Row,
  SectionTitle,
  Text,
  useTheme,
  rovingProps,
} from '@mibbeacon/ui';
import { useEngine } from '../engine-context';
import { useTranslate } from '../i18n/context';
import { followPackOperation, formatPackBytes } from '../mib-pack-operation';
import { copyOrShareText } from '../share-text';
import { parseHostList } from '../resolver-hosts';
import { useResolverUiCommands, type MibPackCommands } from '../resolver-ui-commands';
import { usePublishedCommands } from '../use-published-commands';

const EMPTY_DRAFT = { publisher: '', keyId: '', manifestUrl: '', publicKey: '', origins: '' };

type Confirmation =
  | { kind: 'remove-pack'; pack: ResolverPackSummary }
  | { kind: 'revoke' | 'remove-publisher'; publisher: ResolverPackPublisher };

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** On-demand vendor MIB packs: trust publishers, review consent, install, update, remove. */
export function MibPackManager() {
  const engine = useEngine();
  const packsApi = engine.resolver.packs;
  const t = useTheme();
  const translate = useTranslate();
  const publish = useResolverUiCommands((state) => state.publish);
  const publishPacks = useCallback(
    (commands: MibPackCommands | null) => publish('packs', commands),
    [publish],
  );

  const [publishers, setPublishers] = useState<ResolverPackPublisher[]>([]);
  const [packs, setPacks] = useState<ResolverPackSummary[]>([]);
  const [settings, setSettings] = useState<ResolverPackSettings | null>(null);
  const [quotaDraft, setQuotaDraft] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error' | 'warn'; text: string } | null>(
    null,
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<typeof EMPTY_DRAFT | null>(null);
  const [trustFingerprint, setTrustFingerprint] = useState<string | null>(null);
  const [preview, setPreview] = useState<ResolverPackConsentPreview | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [consentHosts, setConsentHosts] = useState<string[] | null>(null);
  const [operation, setOperation] = useState<ResolverPackOperationStatus | null>(null);
  const loadRevision = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    const revision = ++loadRevision.current;
    try {
      const [nextPublishers, nextPacks, nextSettings] = await Promise.all([
        packsApi.publishers(),
        packsApi.list(),
        packsApi.settings(),
      ]);
      // A slower, older answer never overwrites a newer one.
      if (revision !== loadRevision.current) return;
      setPublishers(nextPublishers);
      setPacks(nextPacks);
      setSettings(nextSettings);
      setQuotaDraft(String(nextSettings.quotaMb));
      setLoadError(null);
    } catch (error) {
      if (revision === loadRevision.current) setLoadError(errorText(error));
    } finally {
      if (revision === loadRevision.current) setLoading(false);
    }
  }, [packsApi]);

  useEffect(() => {
    void load();
    return () => abortRef.current?.abort();
  }, [load]);

  const busy = operation?.state === 'queued' || operation?.state === 'running';

  const run = useCallback(
    async (start: () => Promise<ResolverPackOperationHandle>) => {
      setMessage(null);
      setConsentHosts(null);
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const handle = await start();
        setOperation({ ...handle, state: 'queued' });
        const final = await followPackOperation(packsApi, handle, setOperation, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setOperation(final);
        if (final.state === 'awaiting-consent') setConsentHosts(final.hosts ?? []);
        else if (final.state === 'done')
          setMessage({
            tone: 'ok',
            text: final.diagnostic ?? translate('resolverUi.operationDone'),
          });
        else if (final.state === 'cancelled')
          setMessage({ tone: 'warn', text: translate('resolverUi.operationCancelled') });
        else if (final.state === 'uncertain')
          setMessage({ tone: 'warn', text: translate('resolverUi.operationUncertain') });
        else
          setMessage({
            tone: 'error',
            text: translate('resolverUi.operationFailed', { reason: final.diagnostic ?? '' }),
          });
      } catch (error) {
        setMessage({
          tone: 'error',
          text: translate('resolverUi.operationFailed', { reason: errorText(error) }),
        });
      }
      // Whatever happened, show what the engine now says.
      await load();
    },
    [load, packsApi, translate],
  );

  const checkPublishers = useCallback(
    (allowExternal = false) => void run(() => packsApi.refresh({ allowExternal })),
    [packsApi, run],
  );

  const openConsent = useCallback(
    async (id: string) => {
      setAccepted(false);
      setMessage(null);
      try {
        setPreview(await packsApi.previewConsent(id));
      } catch (error) {
        setMessage({ tone: 'error', text: errorText(error) });
      }
    },
    [packsApi],
  );

  const confirmInstall = () => {
    if (!preview || !accepted) return;
    const consent = {
      confirmed: true as const,
      version: preview.version,
      licenseName: preview.license.name,
      licenseUrl: preview.license.url,
      licenseHash: preview.license.hash,
      downloadBytes: preview.downloadBytes,
      installedBytes: preview.installedBytes,
      ...(preview.downgrade ? { confirmDowngrade: true } : {}),
    };
    const { id, installedVersion } = preview;
    setPreview(null);
    void run(() =>
      installedVersion ? packsApi.update(id, consent) : packsApi.install(id, consent),
    );
  };

  const reviewDraft = async () => {
    if (!draft) return;
    setMessage(null);
    try {
      setTrustFingerprint(await packsApi.fingerprint(draft.publicKey));
    } catch (error) {
      setMessage({ tone: 'error', text: errorText(error) });
    }
  };

  const trustPublisher = async () => {
    if (!draft || !trustFingerprint) return;
    const keyFingerprint = trustFingerprint;
    setTrustFingerprint(null);
    try {
      await packsApi.addPublisher({
        publisher: draft.publisher,
        keyId: draft.keyId,
        manifestUrl: draft.manifestUrl,
        publicKey: draft.publicKey,
        keyFingerprint,
        allowedOrigins: parseHostList(draft.origins),
      });
      setDraft(null);
    } catch (error) {
      setMessage({ tone: 'error', text: errorText(error) });
    }
    await load();
  };

  const runConfirmation = async () => {
    const action = confirmation;
    setConfirmation(null);
    if (!action) return;
    if (action.kind === 'remove-pack') {
      void run(() => packsApi.remove(action.pack.id));
      return;
    }
    try {
      const { publisher, keyId } = action.publisher;
      if (action.kind === 'revoke') await packsApi.revokePublisher(publisher, keyId);
      else await packsApi.removePublisher(publisher, keyId);
    } catch (error) {
      setMessage({ tone: 'error', text: errorText(error) });
    }
    await load();
  };

  const saveSettings = async (patch: Partial<ResolverPackSettings>) => {
    setSavingSettings(true);
    setMessage(null);
    try {
      const next = await packsApi.updateSettings(patch);
      setSettings(next);
      setQuotaDraft(String(next.quotaMb));
    } catch (error) {
      // Drop the draft: the last confirmed value stays on screen.
      setQuotaDraft(String(settings?.quotaMb ?? ''));
      setMessage({ tone: 'error', text: errorText(error) });
    } finally {
      setSavingSettings(false);
    }
  };

  const cancelOperation = useCallback(() => {
    if (operation) void packsApi.cancel(operation.handleId, operation.generation);
  }, [operation, packsApi]);

  const selected = packs.find((pack) => pack.id === selectedId) ?? null;
  const copyFingerprint = useCallback(
    async (fingerprint: string) => {
      try {
        await copyOrShareText(fingerprint);
      } catch {
        setMessage({ tone: 'error', text: translate('resolverUi.copyUnavailable') });
      }
    },
    [translate],
  );

  const fingerprint = selected?.keyFingerprint ?? publishers[0]?.keyFingerprint;
  const installable = selected && !busy && !selected.expired && selected.version;
  usePublishedCommands<MibPackCommands>(
    {
      packName: selected?.displayName,
      checkPublishers: () => checkPublishers(),
      install:
        installable && !selected.installedVersion ? () => void openConsent(selected.id) : undefined,
      update:
        installable && selected.updateAvailable ? () => void openConsent(selected.id) : undefined,
      remove:
        selected?.installedVersion && !busy
          ? () => setConfirmation({ kind: 'remove-pack', pack: selected })
          : undefined,
      cancel: busy ? cancelOperation : undefined,
      copyFingerprint: fingerprint ? () => void copyFingerprint(fingerprint) : undefined,
    },
    publishPacks,
  );

  const trusted = publishers.filter((publisher) => publisher.state === 'trusted');

  return (
    <View style={{ gap: 8 }}>
      <SectionTitle>{translate('resolverUi.packsTitle')}</SectionTitle>
      <Label tone="dim" size={11}>
        {translate('resolverUi.packsIntro')}
      </Label>
      {loading ? <Label tone="dim">{translate('resolverUi.loading')}</Label> : null}
      {loadError ? (
        <View accessibilityRole="alert" style={styles.block}>
          <Label tone="error">
            {translate('resolverUi.packsUnavailable', { reason: loadError })}
          </Label>
          <Button
            variant="ghost"
            title={translate('resolverUi.retry')}
            small
            onPress={() => void load()}
          />
        </View>
      ) : null}
      {message ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="polite">
          <Label tone={message.tone} size={11}>
            {message.text}
          </Label>
        </View>
      ) : null}
      {consentHosts ? (
        <View accessibilityRole="alert" style={styles.block}>
          <Label tone="warn">
            {translate('resolverUi.contactHosts', { hosts: consentHosts.join(', ') })}
          </Label>
          <Row style={styles.wrap}>
            <Button
              title={translate('resolverUi.allow')}
              small
              onPress={() => checkPublishers(true)}
            />
            <Button
              title={translate('resolverUi.deny')}
              small
              variant="ghost"
              onPress={() => setConsentHosts(null)}
            />
          </Row>
        </View>
      ) : null}
      {busy ? (
        <View accessibilityLiveRegion="polite" style={styles.block}>
          <Label tone="dim">
            {translate('resolverUi.working', {
              completed: String(operation?.progress?.completed ?? 0),
              total: String(operation?.progress?.total ?? '?'),
            })}
          </Label>
          <Button
            title={translate('resolverUi.cancel')}
            small
            variant="ghost"
            onPress={cancelOperation}
          />
        </View>
      ) : null}

      <Text style={[styles.heading, { color: t.text }]}>{translate('resolverUi.publishers')}</Text>
      {!loading && publishers.length === 0 ? (
        <Label>{translate('resolverUi.noPublishers')}</Label>
      ) : null}
      {publishers.map((publisher) => (
        <View
          key={`${publisher.publisher}/${publisher.keyId}`}
          style={[styles.item, { borderColor: t.components.divider }]}
        >
          <Row style={styles.wrap}>
            <Text style={{ color: t.text, fontWeight: '700' }}>{publisher.publisher}</Text>
            <Pill text={publisher.keyId} color={t.textDim} />
            {publisher.state === 'revoked' ? (
              <Pill text={translate('resolverUi.revoked')} color={t.warn} />
            ) : null}
          </Row>
          <Mono size={10}>{publisher.keyFingerprint}</Mono>
          {publisher.diagnostic ? (
            <Label tone="error" size={11}>
              {publisher.diagnostic}
            </Label>
          ) : null}
          <Row style={styles.wrap}>
            <Button
              title={translate('resolverUi.copyFingerprint')}
              small
              variant="ghost"
              onPress={() => void copyFingerprint(publisher.keyFingerprint)}
            />
            {publisher.origin === 'custom' && publisher.state === 'trusted' ? (
              <Button
                title={translate('resolverUi.revoke')}
                small
                variant="ghost"
                disabled={busy}
                onPress={() => setConfirmation({ kind: 'revoke', publisher })}
              />
            ) : null}
            {publisher.origin === 'custom' ? (
              <Button
                title={translate('resolverUi.removePublisher')}
                small
                variant="ghost"
                disabled={busy}
                onPress={() => setConfirmation({ kind: 'remove-publisher', publisher })}
              />
            ) : null}
          </Row>
        </View>
      ))}
      <Row style={styles.wrap}>
        <Button
          title={translate('resolverUi.addPublisher')}
          small
          variant="ghost"
          onPress={() => setDraft(EMPTY_DRAFT)}
        />
        {trusted.length ? (
          <Button
            variant="ghost"
            title={translate('resolverUi.checkPublishers')}
            small
            disabled={busy}
            onPress={() => checkPublishers()}
          />
        ) : null}
      </Row>

      {!loading && trusted.length > 0 && packs.length === 0 ? (
        <Label tone="dim">{translate('resolverUi.noPacks')}</Label>
      ) : null}
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={translate('resolverUi.packsTitle')}
        style={styles.packs}
      >
        {packs.map((pack) => (
          <View
            key={pack.id}
            style={[
              styles.item,
              { borderColor: pack.id === selectedId ? t.accent : t.components.divider },
            ]}
          >
            <FocusPressable
              accessibilityRole="radio"
              {...rovingProps(
                pack.id === selectedId ||
                  (pack === packs[0] && !packs.some((item) => item.id === selectedId)),
              )}
              {...a11yState({ checked: pack.id === selectedId }, 'radio')}
              accessibilityLabel={`${pack.displayName}, ${pack.publisher}`}
              onPress={() => setSelectedId(pack.id)}
              style={styles.block}
            >
              <Row style={styles.wrap}>
                <Text style={{ color: t.text, fontWeight: '700' }}>{pack.displayName}</Text>
                <Pill text={pack.publisher} color={t.textDim} />
                {pack.installedVersion ? (
                  <Pill
                    text={translate('resolverUi.installedVersion', {
                      version: pack.installedVersion,
                    })}
                    color={t.ok}
                  />
                ) : null}
                {pack.updateAvailable ? (
                  <Pill text={translate('resolverUi.updateAvailable')} color={t.warn} />
                ) : null}
              </Row>
              <Label tone="dim" size={11}>
                {translate('resolverUi.packMeta', {
                  version: pack.version ?? pack.installedVersion ?? '',
                  files: String(pack.fileCount),
                  download: formatPackBytes(pack.downloadBytes),
                  installed: formatPackBytes(pack.installedBytes),
                })}
              </Label>
            </FocusPressable>
            {pack.expired ? (
              <Label tone="warn" size={11}>
                {translate('resolverUi.expired')}
              </Label>
            ) : null}
            {pack.diagnostic ? (
              <Label tone="warn" size={11}>
                {pack.diagnostic}
              </Label>
            ) : null}
            <Row style={styles.wrap}>
              {pack.version && !pack.installedVersion ? (
                <Button
                  variant="ghost"
                  title={translate('resolverUi.install')}
                  small
                  disabled={busy || pack.expired}
                  onPress={() => void openConsent(pack.id)}
                />
              ) : null}
              {pack.updateAvailable ? (
                <Button
                  title={translate('resolverUi.update')}
                  small
                  disabled={busy || pack.expired}
                  onPress={() => void openConsent(pack.id)}
                />
              ) : null}
              {pack.installedVersion ? (
                <Button
                  title={translate('resolverUi.removePack')}
                  small
                  variant="ghost"
                  disabled={busy}
                  onPress={() => setConfirmation({ kind: 'remove-pack', pack })}
                />
              ) : null}
            </Row>
          </View>
        ))}
      </View>

      {settings ? (
        <View style={styles.block}>
          <Chip
            label={translate('resolverUi.updateCheck')}
            active={settings.updateCheck}
            onPress={() => {
              if (!savingSettings) void saveSettings({ updateCheck: !settings.updateCheck });
            }}
          />
          <Field
            label={translate('resolverUi.quota')}
            value={quotaDraft}
            onChangeText={setQuotaDraft}
            keyboardType="number-pad"
          />
          {quotaDraft !== String(settings.quotaMb) ? (
            <Button
              title={translate('resolverUi.save')}
              small
              loading={savingSettings}
              loadingTitle={translate('resolverUi.loading')}
              onPress={() => void saveSettings({ quotaMb: Number(quotaDraft) })}
            />
          ) : null}
        </View>
      ) : null}

      <Dialog
        visible={draft !== null}
        onRequestClose={() => setDraft(null)}
        title={translate('resolverUi.addPublisher')}
      >
        {draft ? (
          <View style={styles.dialog}>
            {(
              [
                ['publisher', 'resolverUi.publisherId'],
                ['keyId', 'resolverUi.keyId'],
                ['manifestUrl', 'resolverUi.manifestUrl'],
                ['publicKey', 'resolverUi.publicKey'],
                ['origins', 'resolverUi.extraOrigins'],
              ] as const
            ).map(([field, label]) => (
              <Field
                key={field}
                label={translate(label)}
                value={draft[field]}
                autoCapitalize="none"
                onChangeText={(value) => {
                  setTrustFingerprint(null);
                  setDraft({ ...draft, [field]: value });
                }}
              />
            ))}
            {message?.tone === 'error' ? <Label tone="error">{message.text}</Label> : null}
            {trustFingerprint ? (
              <View accessibilityRole="alert" style={styles.block}>
                <SectionTitle>{translate('resolverUi.trustTitle')}</SectionTitle>
                <Label>{translate('resolverUi.trustBody')}</Label>
                <Mono size={11}>{trustFingerprint}</Mono>
                <Button
                  title={translate('resolverUi.trust')}
                  small
                  onPress={() => void trustPublisher()}
                />
              </View>
            ) : (
              <Button
                variant="ghost"
                title={translate('resolverUi.reviewKey')}
                small
                disabled={
                  !draft.publisher || !draft.keyId || !draft.manifestUrl || !draft.publicKey
                }
                onPress={() => void reviewDraft()}
              />
            )}
          </View>
        ) : null}
      </Dialog>

      <Dialog
        visible={preview !== null}
        onRequestClose={() => setPreview(null)}
        title={translate('resolverUi.consentTitle')}
      >
        {preview ? (
          <View style={styles.dialog}>
            <Label>
              {translate('resolverUi.packMeta', {
                version: preview.version,
                files: String(preview.fileCount),
                download: formatPackBytes(preview.downloadBytes),
                installed: formatPackBytes(preview.installedBytes),
              })}
            </Label>
            <Label>{translate('resolverUi.licenseLine', { license: preview.license.name })}</Label>
            <Label tone="dim" size={11}>
              {translate(
                preview.license.redistributable
                  ? 'resolverUi.redistributable'
                  : 'resolverUi.notRedistributable',
              )}
            </Label>
            <Button
              title={translate('resolverUi.openLicense')}
              small
              variant="ghost"
              onPress={() => void Linking.openURL(preview.license.url)}
            />
            <Mono size={10}>{preview.license.url}</Mono>
            <Label tone="dim" size={10}>
              {translate('resolverUi.licenseHash', { hash: preview.license.hash })}
            </Label>
            <Label size={11}>
              {translate('resolverUi.hostsLine', { hosts: preview.hosts.join(', ') })}
            </Label>
            <Mono size={11}>
              {translate('resolverUi.fingerprintLine', { fingerprint: preview.keyFingerprint })}
            </Mono>
            <Mono size={10}>{preview.modules.join(', ')}</Mono>
            {preview.downgrade ? (
              <Label tone="warn">{translate('resolverUi.downgrade')}</Label>
            ) : null}
            <Chip
              label={translate('resolverUi.acceptLicense', { version: preview.version })}
              active={accepted}
              onPress={() => setAccepted((value) => !value)}
            />
            <Button
              title={translate('resolverUi.confirmInstall')}
              disabled={!accepted}
              onPress={confirmInstall}
            />
          </View>
        ) : null}
      </Dialog>

      <Dialog
        visible={confirmation !== null}
        onRequestClose={() => setConfirmation(null)}
        title={
          confirmation
            ? translate(
                confirmation.kind === 'remove-pack'
                  ? 'resolverUi.removeTitle'
                  : confirmation.kind === 'revoke'
                    ? 'resolverUi.revokeTitle'
                    : 'resolverUi.removePublisherTitle',
              )
            : ''
        }
      >
        {confirmation ? (
          <View style={styles.dialog}>
            <Label>
              {confirmation.kind === 'remove-pack'
                ? translate('resolverUi.removeBody')
                : translate(
                    confirmation.kind === 'revoke'
                      ? 'resolverUi.revokeBody'
                      : 'resolverUi.removePublisherBody',
                  )}
            </Label>
            <Mono size={11}>
              {confirmation.kind === 'remove-pack'
                ? confirmation.pack.id
                : confirmation.publisher.keyFingerprint}
            </Mono>
            <Row style={styles.wrap}>
              <Button
                title={translate('resolverUi.confirm')}
                onPress={() => void runConfirmation()}
              />
              <Button
                title={translate('resolverUi.cancel')}
                variant="ghost"
                onPress={() => setConfirmation(null)}
              />
            </Row>
          </View>
        ) : null}
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8, alignItems: 'flex-start' },
  // Stretched, so long fingerprints and addresses wrap inside the sheet.
  dialog: { gap: 8, minWidth: 0 },
  wrap: { flexWrap: 'wrap', gap: 8 },
  heading: { fontSize: 13, fontWeight: '700' },
  packs: { gap: 8 },
  item: { borderTopWidth: 1, paddingVertical: 10, gap: 6, minWidth: 0 },
});
