import type { SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';

type Context = 'layout' | 'match' | 'heat';

export function FieldFrame({ seasonYear, title, context, payload }: {
  seasonYear: SupportedYear;
  title: string;
  context: Context;
  payload?: object | null;
}) {
  const t = useTheme();
  const href = `/field/biobuzz.html?year=${seasonYear}&theme=${t.isDark ? 'dark' : 'light'}&embed=1${context === 'layout' ? '' : `&context=${context}`}`;
  return <SizedFrame key={href} {...{ href, title, seasonYear, context, payload }} />;
}

function SizedFrame({ href, seasonYear, title, context, payload }: {
  href: string; seasonYear: SupportedYear; title: string; context: Context; payload?: object | null;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  const { width } = useWindowDimensions();
  const encoded = payload ? JSON.stringify(payload) : '';
  const send = useCallback(() => {
    if (!encoded || !frame.current?.contentWindow) return;
    frame.current.contentWindow.postMessage(JSON.parse(encoded), window.location.origin);
  }, [encoded]);
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || event.origin !== window.location.origin) return;
      const data = event.data;
      if (data?.type === 'ares:field-height:v1' && (context === 'layout' || data.season === seasonYear)
          && Number.isSafeInteger(data.height) && data.height >= 145 && data.height <= 4096) {
        const pixels = data.height;
        setHeight((previous) => previous === pixels ? previous : pixels);
      } else if (data?.type === 'ares:field-ready:v1' && data.season === seasonYear) {
        send();
      }
    };
    window.addEventListener('message', receive);
    send();
    return () => window.removeEventListener('message', receive);
  }, [context, seasonYear, send]);

  return <iframe ref={frame} title={title} src={href} onLoad={send} loading="lazy"
    scrolling="no" style={{ display: 'block', width: '100%', height: height ?? (width < 430 ? 575 : 535), border: 0 }} />;
}
