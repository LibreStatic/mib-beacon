import { Linking, View, StyleSheet } from 'react-native';
import { useState } from 'react';
import {
  Button,
  Card,
  Dialog,
  Label,
  Mono,
  Row,
  SectionTitle,
  StatusPill,
  Text,
  useTheme,
} from '@mibbeacon/ui';
import { normalizeNumericOid } from '@mibbeacon/core/client';
import { useEngine, useEngineOwnership } from '../engine-context';
import { useAppStore } from '../store';
import { useTranslate } from '../i18n/context';
import { browseVendorMibs, loadLookupCandidate, lookupUnknownOid } from '../actions';
import { observiumSearchUrl } from '../oid-lookup';
import { shouldOfferVendorMibBrowse, vendorMibImportAction } from '../vendor-mib-browser';

/** Explicit, one-OID-at-a-time external lookup. It never starts without a user press. */
export function OidLookupPanel({ oid, compact = false }: { oid: string; compact?: boolean }) {
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const translate = useTranslate();
  const normalized = normalizeNumericOid(oid) ?? '';
  const lookup = useAppStore((s) => s.oidLookups[normalized]);
  const running = Boolean(useAppStore((s) => s.lookupHandles[normalized]));
  const vendorBrowse = useAppStore((s) => s.vendorMibBrowses[normalized]);
  const vendorBrowseRunning = Boolean(useAppStore((s) => s.vendorMibBrowseHandles[normalized]));
  const importing = useAppStore((s) => s.importBusy);
  const [vendorBrowserOpen, setVendorBrowserOpen] = useState(false);
  const [vendorBrowseStarting, setVendorBrowseStarting] = useState(false);
  const [startingCandidate, setStartingCandidate] = useState<string | null>(null);
  const valid = Boolean(normalized);
  if (!valid) return null;
  // An expired consent ends the lookup with a partial result that lists no sources.
  const answer = Array.isArray(lookup?.result?.candidates) ? lookup?.result : undefined;
  const vendorPrompt = answer ? shouldOfferVendorMibBrowse(answer) : null;
  const openVendorBrowser = () => {
    if (!vendorPrompt || !answer?.enterprise || vendorBrowseStarting) return;
    setVendorBrowserOpen(true);
    setVendorBrowseStarting(true);
    void browseVendorMibs(engine, normalized, vendorPrompt.vendor, ownsEngine).finally(() => {
      if (ownsEngine()) setVendorBrowseStarting(false);
    });
  };
  const content = (
    <>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <SectionTitle>{translate('queryUi.externalEvidence')}</SectionTitle>
          <Mono dim size={10} numberOfLines={1}>
            {normalized}
          </Mono>
        </View>
        <Button
          title={
            running
              ? translate('queryUi.lookingUp')
              : answer
                ? translate('queryUi.refresh')
                : translate('queryUi.resolve')
          }
          small
          variant="ghost"
          disabled={running}
          onPress={() => void lookupUnknownOid(engine, normalized, ownsEngine)}
        />
      </View>
      {running ? (
        <Label tone="dim" size={11}>
          {translate('queryUi.lookupWaiting')}
        </Label>
      ) : null}
      {lookup?.error ? (
        <Label tone="error" size={11}>
          {lookup.error}
        </Label>
      ) : null}
      {answer ? (
        <View style={styles.results}>
          <Row style={styles.wrap}>
            <StatusPill
              tone={answer.fromCache ? 'warning' : 'success'}
              label={translate(answer.fromCache ? 'queryUi.cachedLookup' : 'queryUi.freshLookup')}
            />
            {answer.loaded ? (
              <StatusPill
                tone="success"
                label={translate('queryUi.loadedName', { name: answer.loaded.name })}
              />
            ) : null}
            {answer.cached ? (
              <StatusPill
                tone="warning"
                label={translate('queryUi.cachedName', { name: answer.cached.name })}
              />
            ) : null}
          </Row>
          {answer.failedSources?.length ? (
            <View accessibilityRole="alert" style={styles.vendorPrompt}>
              <Label tone="warn" size={11}>
                {translate('resolverUi.partialLookup', {
                  sources: answer.failedSources.join(', '),
                })}
              </Label>
              <Button
                title={translate('resolverUi.retryLookup')}
                small
                variant="ghost"
                disabled={running}
                onPress={() => void lookupUnknownOid(engine, normalized, ownsEngine)}
              />
            </View>
          ) : null}
          {answer.cached?.module ? (
            <Row>
              <View style={{ flex: 1 }}>
                <Label tone="dim" size={10}>
                  {translate('queryUi.cachedNotLoaded')}
                </Label>
                <Mono size={10}>{answer.cached.module}</Mono>
              </View>
              <Button
                title={translate('queryUi.loadCached')}
                small
                disabled={importing}
                onPress={() =>
                  void loadLookupCandidate(
                    engine,
                    answer!.cached!.module!,
                    true,
                    undefined,
                    ownsEngine,
                  )
                }
              />
            </Row>
          ) : null}
          {answer.enterprise ? (
            <Evidence
              title={translate('queryUi.ianaEnterprise', { number: answer.enterprise.number })}
              value={answer.enterprise.organization}
            />
          ) : null}
          {vendorPrompt ? (
            <View style={styles.vendorPrompt}>
              <Label tone="dim" size={11}>
                {translate('queryUi.noSuchOid')}
              </Label>
              <Button
                title={vendorPrompt.label}
                small
                variant="ghost"
                onPress={openVendorBrowser}
              />
            </View>
          ) : null}
          {answer.oidBase ? (
            <Evidence
              title="OID-base"
              // The registry answers with backslash-escaped quotes.
              value={(
                answer.oidBase.asn1Notation ??
                answer.oidBase.description ??
                translate('queryUi.registryMatch')
              ).replace(/\\(["'])/g, '$1')}
            />
          ) : null}
          {answer.oidRef ? (
            <Evidence
              title="OIDref"
              value={
                answer.oidRef.title ??
                answer.oidRef.description ??
                translate('queryUi.referenceMatch')
              }
            />
          ) : null}
          {answer.candidates.length ? (
            <View>
              <Label tone="dim" size={10}>
                {translate('queryUi.candidateMibs')}
              </Label>
              {answer.candidates.slice(0, 12).map((candidate, index) => (
                <Row
                  key={`${candidate.sourceId}-${candidate.module}-${index}`}
                  style={styles.candidate}
                >
                  <Text style={{ color: t.text, fontSize: 11, flex: 1 }}>
                    {candidate.module} · {candidate.sourceId}
                    {candidate.location ? ` · ${candidate.location}` : ''}
                  </Text>
                  <Button
                    title={translate('queryUi.fetch')}
                    small
                    variant="ghost"
                    disabled={importing}
                    onPress={() =>
                      void loadLookupCandidate(
                        engine,
                        candidate.module,
                        false,
                        undefined,
                        ownsEngine,
                      )
                    }
                  />
                </Row>
              ))}
            </View>
          ) : null}
          <Button
            title={translate('queryUi.searchObservium')}
            small
            variant="ghost"
            onPress={() => void Linking.openURL(observiumSearchUrl(normalized))}
          />
          {!answer.loaded &&
          !answer.enterprise &&
          !answer.oidBase &&
          !answer.oidRef &&
          !answer.candidates.length &&
          !answer.failedSources?.length ? (
            <Label tone="dim" size={11}>
              {translate('queryUi.noEvidence')}
            </Label>
          ) : null}
        </View>
      ) : null}
    </>
  );
  return (
    <>
      {compact ? (
        <View style={[styles.compact, { borderColor: t.components.divider }]}>{content}</View>
      ) : (
        <Card>{content}</Card>
      )}
      <Dialog
        visible={vendorBrowserOpen}
        onRequestClose={() => setVendorBrowserOpen(false)}
        title={
          vendorPrompt
            ? translate('queryUi.vendorMibsFor', { vendor: vendorPrompt.vendor })
            : translate('queryUi.vendorMibs')
        }
        subtitle={translate('queryUi.exploreSources', { oid: normalized })}
        maxWidth={680}
      >
        {vendorBrowseRunning || vendorBrowseStarting ? (
          <Label tone="dim" size={11}>
            {translate('queryUi.searchingSources')}
          </Label>
        ) : null}
        {vendorBrowse?.error ? (
          <Label tone="error" size={11}>
            {vendorBrowse.error}
          </Label>
        ) : null}
        {vendorBrowse?.result?.fromCache ? (
          <StatusPill tone="warning" label={translate('queryUi.cachedOnly')} />
        ) : null}
        {vendorBrowse?.result?.candidates.map((candidate) => {
          const action = vendorMibImportAction(vendorBrowse.result!.fromCache, candidate);
          const candidateKey = `${candidate.sourceId}-${candidate.module}`;
          return (
            <View
              key={candidateKey}
              style={[styles.browserCandidate, { borderColor: t.components.divider }]}
            >
              <View style={styles.browserCandidateCopy}>
                <Row style={styles.wrap}>
                  <Mono size={11}>{candidate.module}</Mono>
                  <StatusPill
                    tone={candidate.verified ? 'success' : 'warning'}
                    label={translate(
                      candidate.verified ? 'queryUi.verifiedOwner' : 'queryUi.possibleModule',
                    )}
                  />
                </Row>
                <Label tone="dim" size={10}>
                  {candidate.sourceName}
                </Label>
                {candidate.matchName ? (
                  <Label tone="dim" size={10}>
                    {candidate.matchName}
                    {candidate.matchOid ? ` · ${candidate.matchOid}` : ''}
                  </Label>
                ) : null}
                {candidate.reason && !candidate.verified ? (
                  <Label tone="dim" size={10}>
                    {candidate.reason}
                  </Label>
                ) : null}
              </View>
              <Button
                title={action.label}
                small
                disabled={importing || startingCandidate !== null || action.disabled}
                onPress={() => {
                  if (action.disabled) return;
                  setStartingCandidate(candidateKey);
                  void loadLookupCandidate(
                    engine,
                    candidate.module,
                    action.mode === 'cached',
                    action.mode === 'download' ? candidate.sourceId : undefined,
                    ownsEngine,
                  ).finally(() => {
                    if (ownsEngine()) setStartingCandidate(null);
                  });
                }}
              />
            </View>
          );
        })}
        {vendorBrowse?.result &&
        vendorBrowse.result.candidates.length === 0 &&
        !vendorBrowseRunning &&
        !vendorBrowseStarting ? (
          <Label tone="dim" size={11}>
            {translate('queryUi.noCandidates')}
          </Label>
        ) : null}
      </Dialog>
    </>
  );
}

function Evidence({ title, value }: { title: string; value: string }) {
  const t = useTheme();
  return (
    <View style={[styles.evidence, { borderStartColor: t.accent }]}>
      <Text style={{ color: t.textDim, fontSize: 10, fontWeight: '800' }}>{title}</Text>
      <Text style={{ color: t.text, fontSize: 11, lineHeight: 16 }} numberOfLines={3}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  compact: { borderWidth: 1, borderRadius: 8, padding: 8, gap: 5, marginTop: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  results: { gap: 6 },
  wrap: { flexWrap: 'wrap' },
  vendorPrompt: { gap: 2, paddingVertical: 2 },
  browserCandidate: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 8,
    gap: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  browserCandidateCopy: { flex: 1, minWidth: 0, gap: 3 },
  evidence: { borderStartWidth: 2, paddingStart: 8 },
  candidate: { alignItems: 'center', gap: 6 },
});
