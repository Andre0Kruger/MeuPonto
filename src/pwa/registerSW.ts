/**
 * Registra o Service Worker do PWA sem bloquear a inicialização do app.
 */
export function registerServiceWorker(): void {
  try {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    const doRegister = () => {
      try {
        void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
          // Falha silenciosa: app continua operando normalmente sem SW.
        });
      } catch {
        // Ignora erro síncrono em navegadores restritos.
      }
    };

    if (document.readyState === 'complete') {
      doRegister();
    } else {
      window.addEventListener('load', doRegister, { once: true });
    }
  } catch {
    // Nunca impede o carregamento da aplicação web.
  }
}
