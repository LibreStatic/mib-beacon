import { Platform } from 'react-native';

/**
 * Makes a view one item for the screen reader, without making it a control. On Android
 * `accessible` also adds a Tab stop, where the keyboard has nothing to do and nothing shows the
 * focus. Android 8 and earlier have only `accessible`.
 */
export const readerGroup = () =>
  Platform.OS === 'android' && Number(Platform.Version) >= 28
    ? { screenReaderFocusable: true }
    : { accessible: true };
