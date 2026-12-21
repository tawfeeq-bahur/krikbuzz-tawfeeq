import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/playfair-display/wght-italic.css';
import '@fontsource-variable/playfair-display/wght.css';
import './styles.css';
import './theme.css';
import App from './App.jsx';
import { AuthProvider } from './hooks/useAuth.jsx';
import { PrefsProvider } from './hooks/usePrefs.jsx';
import { NotificationsProvider } from './hooks/useNotifications.jsx';
import { ToastProvider } from './components/ui.jsx';

// Apply the saved theme before first paint to avoid a flash.
document.documentElement.dataset.theme = localStorage.getItem('kb.theme') || 'dark';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ToastProvider>
      <AuthProvider>
        <PrefsProvider>
          <NotificationsProvider>
            <App />
          </NotificationsProvider>
        </PrefsProvider>
      </AuthProvider>
    </ToastProvider>
  </StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
