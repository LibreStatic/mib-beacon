import { View } from 'react-native';
import { Button, Card, Field, Label, Row, SectionTitle } from '@mibbeacon/ui';
import { ResolverSourceBrowser } from '../../../components/ResolverSourceBrowser';
import { MibPackManager } from '../../../components/MibPackManager';
import { ResolverHealthDashboard } from '../../../components/ResolverHealthDashboard';
import { refreshResolverState } from '../../../actions';
import { resolverSourceCollectionStatusText } from '../../../resolver-source-collection';
import { SourceRow, styles } from '../shared';
import type { SettingsModel } from '../model';

export function SourcesSettings({ model }: { model: SettingsModel }) {
  const {
    scrollToSection,
    engine,
    ownsEngine,
    sourceCollectionController,
    sourceCollectionState,
    sourceCollectionBlocked,
    cacheSource,
    externalSources,
    openEditor,
    testModule,
    setTestModule,
  } = model;
  return (
    <>
      <View style={styles.sectionHead}>
        <View style={styles.sectionHeadCopy}>
          <SectionTitle>Source priority</SectionTitle>
          <Label tone="dim" size={11}>
            Engine cache is always checked first; configured external sources follow in this order.
          </Label>
        </View>
        <Button
          title="Add source"
          small
          disabled={sourceCollectionBlocked}
          onPress={() => openEditor('new')}
        />
      </View>
      <Card style={styles.sourcesCard}>
        <Row>
          <Field
            label="Test module"
            value={testModule}
            onChangeText={setTestModule}
            placeholder="IF-MIB"
          />
          <Button
            title="Refresh"
            small
            variant="ghost"
            onPress={() => void refreshResolverState(engine, ownsEngine).catch(() => undefined)}
          />
        </Row>
        <Label
          tone={
            ['error-reverted', 'uncertain', 'conflict'].includes(sourceCollectionState.phase) ||
            sourceCollectionState.readiness.phase === 'error'
              ? 'error'
              : sourceCollectionState.phase === 'success'
                ? 'ok'
                : 'dim'
          }
          size={11}
        >
          {resolverSourceCollectionStatusText(sourceCollectionState)}
        </Label>
        {['error-reverted', 'conflict'].includes(sourceCollectionState.phase) ? (
          <Button
            title="Acknowledge and continue"
            small
            variant="ghost"
            onPress={() => sourceCollectionController.acknowledge()}
          />
        ) : null}
        {['uncertain', 'conflict'].includes(sourceCollectionState.phase) ||
        sourceCollectionState.readiness.phase === 'error' ? (
          <Button
            title="Reconcile with engine"
            small
            variant="ghost"
            onPress={() => void sourceCollectionController.reconcile()}
          />
        ) : null}
        {cacheSource ? (
          <SourceRow
            source={cacheSource}
            first
            last
            testModule={testModule}
            onEdit={() => undefined}
          />
        ) : null}
        {externalSources.map((source, index) => (
          <SourceRow
            key={source.id}
            source={source}
            first={index === 0}
            last={index === externalSources.length - 1}
            index={index}
            count={externalSources.length}
            testModule={testModule}
            onEdit={() => openEditor(source)}
          />
        ))}
        <ResolverSourceBrowser
          sources={externalSources}
          testModule={testModule}
          onConfigureSources={() => openEditor('new')}
        />
        <ResolverHealthDashboard
          engine={engine}
          sources={externalSources}
          onConfigureSources={() => openEditor('new')}
          onOpenPrivacy={() => scrollToSection('privacy')}
        />
        <MibPackManager />
      </Card>
    </>
  );
}
