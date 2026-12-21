/** The web page around the app. */
import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

// Browsers paint filled-in fields pale with dark text; keep them in the app's colours.
const CSS = `
body { background: #06070C; }
img { -webkit-user-drag: none; -webkit-touch-callout: none; }
input:-webkit-autofill, input:-webkit-autofill:focus {
  -webkit-box-shadow: 0 0 0 100px #151823 inset; -webkit-text-fill-color: #F4F5FA; caret-color: #F4F5FA;
}`;

// No "save as" on pictures and videos. This discourages saving; no website can prevent it outright.
const KEEP_IN = `
document.addEventListener('contextmenu', function (e) { if (/^(IMG|VIDEO)$/.test(e.target.tagName)) e.preventDefault(); });
document.addEventListener('loadstart', function (e) { if (e.target.tagName === 'VIDEO') e.target.setAttribute('controlsList', 'nodownload'); }, true);`;

export default function Root({ children }: PropsWithChildren) {
  // The build's own tags, including the scripts that run the app: without these the page stays blank.
  const { bodyAttributes, bodyNodes, htmlAttributes, headNodes } = useServerDocumentContext();
  return (
    <html lang="en" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="theme-color" content="#06070C" />
        <link rel="apple-touch-icon" href="/icon-192.png" />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
        <script dangerouslySetInnerHTML={{ __html: KEEP_IN }} />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
