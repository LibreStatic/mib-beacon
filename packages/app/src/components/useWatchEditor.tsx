import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import type { PollWatch } from '@mibbeacon/core/client';
import { Button, Label, Row } from '@mibbeacon/ui';
import { useAutomationUiCommands } from '../automation-ui-commands';
import { watchConflict } from '../automation/watch-conflict';
import { useTranslate } from '../i18n/context';

/**
 * Conflict handling and Command Palette requests for the watch editor. The screen
 * owns the draft fields; `load` fills them from a stored watch and `reset` clears them.
 */
export function useWatchEditor({
  watches,
  ready,
  saving,
  show,
  load,
  reset,
}: {
  watches: readonly PollWatch[];
  ready: boolean;
  /** The draft is being written, so the stored watch is expected to change. */
  saving: boolean;
  show: () => void;
  load: (watch: PollWatch) => void;
  reset: () => void;
}) {
  const translate = useTranslate();
  const [baseline, setBaseline] = useState<PollWatch | null>(null);
  const conflict = saving ? 'none' : watchConflict(baseline, watches);
  const begin = (watch: PollWatch) => {
    setBaseline(watch);
    load(watch);
  };
  const end = () => setBaseline(null);
  const current = watches.find((item) => item.id === baseline?.id);

  const request = useAutomationUiCommands((state) => state.editor);
  useEffect(() => {
    if (request?.target !== 'watch' || !ready) return;
    show();
    // With several watches the list is shown, and each card opens its editor.
    if (request.action === 'edit' && watches.length === 1) begin(watches[0]!);
    else if (request.action === 'create') {
      end();
      reset();
    }
    useAutomationUiCommands.getState().editorDone();
    // Only a new request or readiness may run this; the callbacks change every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request, ready]);

  return {
    begin,
    end,
    /** Saving now would overwrite a change the user has not seen. */
    blocked: conflict !== 'none',
    notice:
      conflict === 'none' ? null : (
        <Row style={styles.notice}>
          <Label tone="warn">
            {translate(conflict === 'removed' ? 'trapsUi.watchRemoved' : 'trapsUi.watchChanged')}
          </Label>
          {current ? (
            <>
              <Button
                title={translate('trapsUi.watchReload')}
                small
                variant="ghost"
                onPress={() => begin(current)}
              />
              <Button
                title={translate('trapsUi.watchReapply')}
                small
                variant="ghost"
                onPress={() => setBaseline(current)}
              />
            </>
          ) : null}
        </Row>
      ),
  };
}

const styles = StyleSheet.create({ notice: { flexWrap: 'wrap', gap: 8 } });
