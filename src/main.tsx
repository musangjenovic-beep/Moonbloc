import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (import.meta.env.DEV) {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((r) => r.unregister());
    }).catch(() => {});
  }
} else {
  const SW_RELOAD_KEY = 'neobloc_sw_reloaded_v1';
  let refreshing = false;
  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing) return;
      if (sessionStorage.getItem(SW_RELOAD_KEY)) return;
      refreshing = true;
      sessionStorage.setItem(SW_RELOAD_KEY, '1');
      window.location.reload();
    });
  }
  registerSW({
    immediate: true,
    onRegisteredSW() {
      try {
        sessionStorage.removeItem(SW_RELOAD_KEY);
      } catch {}
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
