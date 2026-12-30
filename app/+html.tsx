/** The web page around the app. */
import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

// Browsers paint filled-in fields pale with dark text; keep them in the app's colours.
const CSS = `
@font-face { font-family: 'Inter'; font-weight: 400; font-display: swap; src: url(/fonts/Inter-400.ttf) format('truetype'); }
@font-face { font-family: 'Inter'; font-weight: 500; font-display: swap; src: url(/fonts/Inter-500.ttf) format('truetype'); }
@font-face { font-family: 'Inter'; font-weight: 600; font-display: swap; src: url(/fonts/Inter-600.ttf) format('truetype'); }
@font-face { font-family: 'Inter'; font-weight: 700; font-display: swap; src: url(/fonts/Inter-700.ttf) format('truetype'); }
@font-face { font-family: 'Inter'; font-weight: 800; font-display: swap; src: url(/fonts/Inter-800.ttf) format('truetype'); }
@font-face { font-family: 'JetBrains Mono'; font-weight: 400; font-display: swap; src: url(/fonts/JetBrainsMono-400.ttf) format('truetype'); }
@font-face { font-family: 'JetBrains Mono'; font-weight: 700; font-display: swap; src: url(/fonts/JetBrainsMono-700.ttf) format('truetype'); }
body, input, textarea, button, select { font-family: Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
body { background: #06070C; }
img { -webkit-user-drag: none; -webkit-touch-callout: none; }
input:-webkit-autofill, input:-webkit-autofill:focus {
  -webkit-box-shadow: 0 0 0 100px #151823 inset; -webkit-text-fill-color: #F4F5FA; caret-color: #F4F5FA;
}`;

// No "save as" on pictures and videos. This discourages saving; no website can prevent it outright.
const KEEP_IN = `
document.addEventListener('contextmenu', function (e) { if (/^(IMG|VIDEO)$/.test(e.target.tagName)) e.preventDefault(); });
document.addEventListener('loadstart', function (e) { if (e.target.tagName === 'VIDEO') e.target.setAttribute('controlsList', 'nodownload'); }, true);`;

// The saved choice, read before anything paints: Light and System (on a light device) get the light page colour straight away.
const EARLY = `(function(){try{var m=localStorage.getItem('immerzap.theme');var l=m==='light'||(m==='system'&&matchMedia('(prefers-color-scheme: light)').matches);if(l){var d=document.documentElement;d.style.background='#F6F7FB';d.style.colorScheme='light';var s=document.createElement('style');s.textContent='body{background:#F6F7FB !important}';document.head.appendChild(s);var t=document.querySelector('meta[name=theme-color]');if(t)t.setAttribute('content','#F6F7FB');}}catch(e){}})();`;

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
        <script dangerouslySetInnerHTML={{ __html: EARLY }} />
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
