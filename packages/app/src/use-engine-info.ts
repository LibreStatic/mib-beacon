import type { EngineAPI, EngineInfo } from '@mibbeacon/core/client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createEngineInfoSnapshot,
  isUncertainFailure,
  type EngineInfoStatus,
} from './capabilities';

export const ENGINE_INFO_RECONCILE_MS = 5_000;

/**
 * Host information with its confirmed value kept across refreshes and failures.
 * A failure with an unknown outcome is asked again until the host answers.
 */
export function useEngineInfo(engine: EngineAPI) {
  const [info, setInfo] = useState<EngineInfo | null>(null);
  const controller = useMemo(() => {
    void engine;
    return createEngineInfoSnapshot<EngineInfo>();
  }, [engine]);
  const [infoStatus, setInfoStatus] = useState<EngineInfoStatus>({ phase: 'updating' });
  const publishInfo = useCallback(() => {
    const next = controller.snapshot();
    setInfo(next.confirmed);
    setInfoStatus({ phase: next.phase, error: next.error });
  }, [controller]);
  const infoSnapshot = useMemo(
    () => ({
      ...controller,
      reject: (revision: number, error: unknown) =>
        isUncertainFailure(error)
          ? controller.uncertain(revision, error)
          : controller.reject(revision, error),
    }),
    [controller],
  );
  const refreshInfo = useCallback(() => {
    const revision = infoSnapshot.begin();
    publishInfo();
    void engine.system.info().then(
      (value) => infoSnapshot.confirm(revision, value) && publishInfo(),
      (error: unknown) => infoSnapshot.reject(revision, error) && publishInfo(),
    );
  }, [engine, infoSnapshot, publishInfo]);
  useEffect(() => {
    if (infoStatus.phase !== 'uncertain') return;
    const timer = setTimeout(refreshInfo, ENGINE_INFO_RECONCILE_MS);
    return () => clearTimeout(timer);
  }, [infoStatus, refreshInfo]);
  return { info, setInfo, infoStatus, infoSnapshot, publishInfo, refreshInfo };
}
