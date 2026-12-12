import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

const HOSTS = new Set(['dot.ares-bot.com', 'ares-dot-preview-git.pages.dev', 'localhost', '127.0.0.1']);

/** Leave the static HTML neutral and enable this on preview/dev or production when its inbox is ready. */
export function usePreviewFeedback() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const hostname = window.location.hostname;
      if (HOSTS.has(hostname)) {
        setEnabled(true);
      } else if (hostname === 'ares-bot.com') {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 4500);
        void fetch('/api/feedback', { method: 'HEAD', cache: 'no-store', signal: controller.signal })
          .then(response => {
            if (!controller.signal.aborted) setEnabled(response.status === 204 && response.headers.get('x-ares-feedback') === 'ready');
          })
          .catch(() => {})
          .finally(() => clearTimeout(timeout));
        return () => { clearTimeout(timeout); controller.abort(); };
      }
    }
  }, []);
  return enabled;
}
