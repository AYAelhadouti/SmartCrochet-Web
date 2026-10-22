import { Platform } from 'react-native';
import { installWebDialogs } from './WebDialog';
import { colors } from './theme';

const CSS = `
  html, body, #root { height: 100%; background: ${colors.bg}; }
  body { -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
  ::selection { background: ${colors.primarySoft}; color: ${colors.text}; }

  input, textarea { outline: none !important; }
  input:focus, textarea:focus { border-color: ${colors.primary} !important; }
  div:has(> input:focus), div:has(> textarea:focus) { border-color: ${colors.primary} !important; transition: border-color .15s ease; }
  input::placeholder, textarea::placeholder { color: ${colors.textFaint} !important; opacity: 1; }

  [role="button"]:focus-visible, [role="link"]:focus-visible, [tabindex]:focus-visible {
    outline: 2px solid ${colors.primary}; outline-offset: 2px; border-radius: 10px;
  }
  [role="button"]:focus:not(:focus-visible) { outline: none; }

  * { scrollbar-width: thin; scrollbar-color: ${colors.borderStrong} transparent; }
  *::-webkit-scrollbar { width: 10px; height: 10px; }
  *::-webkit-scrollbar-thumb { background: ${colors.borderStrong}; border-radius: 10px; border: 3px solid transparent; background-clip: content-box; }
  *::-webkit-scrollbar-track { background: transparent; }

  @media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }
`;

export function setupWeb() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  installWebDialogs();
  if (!document.getElementById('smartcrochet-web-css')) {
    const style = document.createElement('style');
    style.id = 'smartcrochet-web-css';
    style.textContent = CSS;
    document.head.appendChild(style);
  }
  document.title = 'SmartCrochet';
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.content = colors.primary;
}
