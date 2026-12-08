import { ScrollViewStyleReset } from 'expo-router/html';
import { type PropsWithChildren } from 'react';

const SITE_URL = 'https://ares-bot.com';
const TITLE = 'ARES — FTC Scouting Intelligence Platform';
const DESCRIPTION =
  'ARES turns raw FTC match data into a winning alliance strategy: real-time analytics, OPR breakdowns, event history and predictive insights for every team.';

/**
 * Wraps every web page during static rendering. This runs in Node and has no
 * access to the DOM or window. Route-level <title>/theme-color updates still
 * happen at runtime in app/_layout.tsx.
 */
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1"
        />

        <title>{TITLE}</title>
        <meta name="description" content={DESCRIPTION} />
        <link rel="canonical" href={SITE_URL} />

        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="ARES" />
        <meta name="mobile-web-app-capable" content="yes" />

        <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#2a2a2a" media="(prefers-color-scheme: dark)" />

        {/* Open Graph */}
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="ARES" />
        <meta property="og:title" content={TITLE} />
        <meta property="og:description" content={DESCRIPTION} />
        <meta property="og:url" content={SITE_URL} />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={TITLE} />
        <meta name="twitter:description" content={DESCRIPTION} />

        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: baseStyles }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

const baseStyles = `
/* Match React Native Web’s text stack for the document, including during
   boot and for plain HTML controls that do not use React Native Text. */
:root { color-scheme: light dark; }
* { -webkit-tap-highlight-color: transparent; }
html { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; scroll-behavior: smooth; text-rendering: optimizeLegibility; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
body { overscroll-behavior-y: none; }
button, input, select, textarea { font-family: inherit; }
/* Home sizes against its content pane, not the viewport (the sidebar can
   change that width). Apply breakpoints on the first paint, before hydration. */
#ares-home-width { container: ares-home / inline-size; }
#ares-home-stage, #ares-home-body { padding-inline: 16px; }
#ares-home-title { font-size: 43px; line-height: 47px; }
#ares-home-note, #ares-home-field-diagram { display: none; }
@container ares-home (min-width: 540px) {
  #ares-home-stage, #ares-home-body { padding-inline: 23px; }
}
@container ares-home (min-width: 640px) {
  #ares-home-title { font-size: 55px; line-height: 60px; }
  #ares-home-workflows { flex-direction: row; gap: 22px; }
  #ares-home-workflows > a { flex: 1 1 0%; }
}
@container ares-home (min-width: 830px) {
  #ares-home-stage { min-height: 420px; margin-top: 12px; padding: 49px 30px; justify-content: center; }
  #ares-home-body { padding-inline: 30px; }
  #ares-home-intro { width: 48%; max-width: 590px; }
  #ares-home-art { height: auto; left: 0; opacity: 1; }
  #ares-home-note, #ares-home-field-diagram { display: flex; }
  #ares-home-lower { flex-direction: row; align-items: flex-start; gap: 40px; }
  #ares-home-rankings { flex: 1.65 1 0%; min-width: 0; width: auto; }
  #ares-home-about { flex: 1 1 0%; min-width: 0; margin-top: 32px; }
  #ares-home-field { flex-direction: row; align-items: center; justify-content: space-between; padding-inline: 24px; }
}
@container ares-home (min-width: 1030px) {
  #ares-home-title { font-size: 66px; line-height: 68px; }
}
/* A keyboard stop gets one edge marker. Text fields clicked or tapped keep
   just their caret and normal border, even when the browser marks them focus-visible. */
a[href]:focus-visible, button:focus-visible, select:focus-visible,
 [role="button"]:focus-visible, [role="link"]:focus-visible {
  outline: none;
  box-shadow: inset 0 -2px currentColor;
}
input:focus, textarea:focus { outline: none; }
html[data-keyboard-nav] input:focus-visible, html[data-keyboard-nav] textarea:focus-visible {
  box-shadow: inset 0 -1px currentColor;
}
@media (forced-colors: active) {
  a[href]:focus-visible, button:focus-visible, input:focus-visible,
  select:focus-visible, textarea:focus-visible, [role="button"]:focus-visible, [role="link"]:focus-visible {
    border-bottom: 2px solid Highlight;
  }
}
::selection { background: rgba(59, 130, 246, 0.25); }
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; }
}
`;
