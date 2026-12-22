import { Platform, Share } from 'react-native';

/** Downloads text on the web and opens the share sheet on native hosts. */
export async function shareText(content: string, fileName: string): Promise<void> {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const extension = fileName.slice(fileName.lastIndexOf('.') + 1).toLowerCase();
    const type =
      extension === 'csv' ? 'text/csv' : extension === 'json' ? 'application/json' : 'text/plain';
    const url = URL.createObjectURL(new Blob([content], { type: `${type};charset=utf-8` }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    // Chromium starts blob downloads asynchronously; revoking at once can yield an empty file.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }
  await Share.share({ message: content, title: fileName });
}
