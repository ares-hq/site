import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

const HOSTS = new Set(['dot.ares-bot.com', 'ares-dot-preview-git.pages.dev', 'localhost', '127.0.0.1']);

/** Leave the static HTML neutral and enable this only on preview/dev hosts. */
export function usePreviewFeedback() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      setEnabled(HOSTS.has(window.location.hostname));
    }
  }, []);
  return enabled;
}
