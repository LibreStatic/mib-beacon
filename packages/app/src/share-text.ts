import { Platform, Share } from 'react-native';

/** Downloads text on the web and opens the share sheet on native hosts. */
export async function shareText(content: string, fileName: string): Promise<void> {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    URL.revokeObjectURL(url);
    return;
  }
  await Share.share({ message: content, title: fileName });
}
