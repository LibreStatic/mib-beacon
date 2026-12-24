import { useEffect, useState } from 'react';
import { useTranslate } from '../../i18n/context';
import {
  MAX_QUERY_RESULT_LIMIT,
  MIN_QUERY_RESULT_LIMIT,
  parseQueryResultLimit,
} from '../../query-results';
import { SettingActions, SettingField, SettingsBlock } from '../../screens/settings/setting-row';
import { useAppStore } from '../../store';
import { Button } from '@mibbeacon/ui';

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
    <SettingsBlock>
      <SettingField
        label={translate('snmp.resultLimitTitle')}
        hint={translate('snmp.resultLimitHelp', {
          min: MIN_QUERY_RESULT_LIMIT,
          max: MAX_QUERY_RESULT_LIMIT,
        })}
        value={draft}
        keyboardType="number-pad"
        onChangeText={setDraft}
        onBlur={save}
        onSubmitEditing={save}
      />
      {draft === String(limit) ? null : (
        <SettingActions>
          <Button title={translate('snmp.save')} small onPress={save} />
        </SettingActions>
      )}
    </SettingsBlock>
  );
}
