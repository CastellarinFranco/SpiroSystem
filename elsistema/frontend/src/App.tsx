import { useEffect, useState } from 'react';
import { AuthStatus, fetchAuthStatus, logoutSession } from './features/auth/authApi';
import { LoginScreen } from './features/auth/LoginScreen';
import { onUnauthorized } from './shared/api/client';
import { ErrorBoundary } from './shared/components/ErrorBoundary';
import { AppShell } from './shared/layout/AppShell';

type AuthGateState =
  | { phase: 'checking' }
  | { phase: 'login'; notice: string | null }
  | { phase: 'ready'; authEnabled: boolean };

const COLD_START_DELAY_MS = 3000;

export function App() {
  const [gate, setGate] = useState<AuthGateState>({ phase: 'checking' });
  const [waking, setWaking] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const wakeTimer = globalThis.setTimeout(() => {
      if (active) {
        setWaking(true);
      }
    }, COLD_START_DELAY_MS);

    const checkSession = async () => {
      try {
        const status: AuthStatus = await fetchAuthStatus(controller.signal);
        if (!active) return;
        if (status.authEnabled && !status.authenticated) {
          setGate({ phase: 'login', notice: null });
        } else {
          setGate({ phase: 'ready', authEnabled: status.authEnabled });
        }
      } catch (error: unknown) {
        if (!active || (error instanceof DOMException && error.name === 'AbortError')) {
          return;
        }
        setGate({
          phase: 'login',
          notice: 'No pudimos verificar la sesión con el servidor. Intentá ingresar nuevamente.',
        });
      } finally {
        globalThis.clearTimeout(wakeTimer);
        if (active) {
          setWaking(false);
        }
      }
    };

    void checkSession();

    return () => {
      active = false;
      globalThis.clearTimeout(wakeTimer);
      controller.abort();
    };
  }, []);

  useEffect(() => {
    return onUnauthorized(() => {
      setGate((current) => {
        if (current.phase === 'login') {
          return current;
        }
        return {
          phase: 'login',
          notice: 'Tu sesión venció. Ingresá la clave nuevamente para continuar.',
        };
      });
    });
  }, []);

  const handleLogout = async () => {
    try {
      await logoutSession();
    } catch {
      // Aunque falle la red, limpiamos el estado visual hacia login
    }
    setGate({ phase: 'login', notice: null });
  };

  if (gate.phase === 'checking') {
    return (
      <main className="spiro-login-stage">
        <section className="spiro-login-card" aria-busy="true" aria-live="polite">
          <div className="spiro-login-brand-band">
            <img
              className="spiro-login-logo"
              src="/assets/logo-wordmark-dark.jpg"
              alt="Logo de Spiro"
            />
            <div>
              <strong className="spiro-login-brand-name">SpiroSystem</strong>
              <span className="spiro-login-brand-tagline">Taller de Impresión 3D</span>
            </div>
          </div>
          <div className="spiro-login-body">
            <p className="spiro-login-subtitle">Verificando acceso...</p>
            {waking && (
              <div className="spiro-login-alert spiro-login-alert--warn" role="status">
                <span className="spiro-login-spinner" aria-hidden="true" />
                <span>
                  Despertando el servidor en la nube... esto puede tardar unos segundos la primera vez.
                </span>
              </div>
            )}
          </div>
        </section>
      </main>
    );
  }

  if (gate.phase === 'login') {
    return (
      <ErrorBoundary>
        <LoginScreen
          initialNotice={gate.notice}
          onLoginSuccess={(status) => setGate({ phase: 'ready', authEnabled: status.authEnabled })}
        />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <AppShell authEnabled={gate.authEnabled} onLogout={handleLogout} />
    </ErrorBoundary>
  );
}

export default App;
