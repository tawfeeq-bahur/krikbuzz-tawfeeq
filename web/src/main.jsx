import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/bricolage-grotesque';
import './styles.css';
import './theme.css';
import './k.css';
import App from './App.jsx';
import { AuthProvider } from './hooks/useAuth.jsx';
import { PrefsProvider } from './hooks/usePrefs.jsx';
import { NotificationsProvider } from './hooks/useNotifications.jsx';
import { ModeProvider } from './hooks/useMode.jsx';
import { ToastProvider } from './components/ui.jsx';

document.documentElement.dataset.theme = 'dark';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ToastProvider>
      <AuthProvider>
        <PrefsProvider>
          <NotificationsProvider>
            <ModeProvider>
              <App />
            </ModeProvider>
          </NotificationsProvider>
        </PrefsProvider>
      </AuthProvider>
    </ToastProvider>
  </StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
