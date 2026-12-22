import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Field, Label, SectionTitle } from '@mibbeacon/ui';
import { useTranslate } from '../../i18n/context';
import {
  MAX_QUERY_RESULT_LIMIT,
  MIN_QUERY_RESULT_LIMIT,
  parseQueryResultLimit,
} from '../../query-results';
import { useAppStore } from '../../store';

/** Settings control for the number of rows a walk may return and Query keeps. */
export function QueryResultLimitSetting() {
  const translate = useTranslate();
  const limit = useAppStore((s) => s.queryResultLimit);
  const [draft, setDraft] = useState(String(limit));
  useEffect(() => setDraft(String(limit)), [limit]);
  const save = () => {
    const next = parseQueryResultLimit(draft);
    useAppStore.getState().setQueryResultLimit(next);
    setDraft(String(next));
  };
  return (
    <Card>
      <SectionTitle>{translate('snmp.resultLimitTitle')}</SectionTitle>
      <Label tone="dim" size={11}>
        {translate('snmp.resultLimitHelp', {
          min: MIN_QUERY_RESULT_LIMIT,
          max: MAX_QUERY_RESULT_LIMIT,
        })}
      </Label>
      <View style={{ gap: 8 }}>
        <Field
          label={translate('snmp.resultLimitTitle')}
          value={draft}
          keyboardType="number-pad"
          onChangeText={setDraft}
          onBlur={save}
          onSubmitEditing={save}
        />
        <Button
          title={translate('snmp.save')}
          small
          disabled={draft === String(limit)}
          onPress={save}
        />
      </View>
    </Card>
  );
}
