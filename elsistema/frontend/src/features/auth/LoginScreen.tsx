import { FormEvent, useEffect, useState } from 'react';
import { ApiError } from '../../shared/api/client';
import { AuthStatus, loginWithPassword } from './authApi';
import './LoginScreen.css';

export interface LoginScreenProps {
  initialNotice?: string | null;
  onSubmitPassword?: (password: string) => Promise<AuthStatus>;
  onLoginSuccess: (status: AuthStatus) => void;
}

const COLD_START_NOTICE_DELAY_MS = 3000;

export function LoginScreen({
  initialNotice = null,
  onSubmitPassword = (pw) => loginWithPassword(pw),
  onLoginSuccess,
}: LoginScreenProps) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [wakingNotice, setWakingNotice] = useState(false);
  const [lockedOut, setLockedOut] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialNotice);

  useEffect(() => {
    setErrorMessage(initialNotice);
  }, [initialNotice]);

  useEffect(() => {
    if (!submitting) {
      setWakingNotice(false);
      return;
    }
    const timer = globalThis.setTimeout(() => {
      setWakingNotice(true);
    }, COLD_START_NOTICE_DELAY_MS);
    return () => {
      globalThis.clearTimeout(timer);
    };
  }, [submitting]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || lockedOut) {
      return;
    }

    const currentPassword = password || (event.currentTarget.querySelector('input')?.value ?? '');
    if (!currentPassword.trim()) {
      setErrorMessage('Ingresá la clave de acceso para continuar.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    try {
      const status = await onSubmitPassword(currentPassword);
      setPassword('');
      onLoginSuccess(status);
    } catch (error: unknown) {
      if (error instanceof ApiError) {
        if (error.status === 429) {
          setLockedOut(true);
        }
        setErrorMessage(error.message);
      } else {
        setErrorMessage('No pudimos conectar con el servidor. Intentá nuevamente en unos segundos.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="spiro-login-stage">
      <section className="spiro-login-card" aria-labelledby="spiro-login-heading">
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
          <h1 id="spiro-login-heading" className="spiro-login-title">
            Acceso al taller
          </h1>
          <p className="spiro-login-subtitle">Ingresá la clave de SpiroSystem para continuar.</p>

          {errorMessage && (
            <div className="spiro-login-alert spiro-login-alert--danger" role="alert">
              <svg
                className="spiro-login-alert-icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                {lockedOut ? (
                  <>
                    <rect x="3" y="11" width="18" height="11" rx="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </>
                ) : (
                  <>
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </>
                )}
              </svg>
              <span>{errorMessage}</span>
            </div>
          )}

          {wakingNotice && (
            <div className="spiro-login-alert spiro-login-alert--warn" role="status" aria-live="polite">
              <span className="spiro-login-spinner" aria-hidden="true" />
              <span>
                Despertando el servidor en la nube... esto puede tardar unos segundos la primera vez.
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className="spiro-login-field">
              <label className="spiro-login-label" htmlFor="spiro-access-password">
                Clave de acceso
              </label>
              <div className="spiro-login-password-wrap">
                <input
                  id="spiro-access-password"
                  className={`spiro-login-input ${errorMessage ? 'spiro-login-input--error' : ''}`}
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Ingresá tu clave"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting || lockedOut}
                />
                <button
                  type="button"
                  className="spiro-login-toggle"
                  aria-label={showPassword ? 'Ocultar clave' : 'Mostrar clave'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  disabled={submitting || lockedOut}
                >
                  {showPassword ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="spiro-login-submit"
              disabled={submitting || lockedOut}
            >
              {lockedOut
                ? 'Acceso bloqueado temporalmente'
                : submitting
                  ? 'Conectando...'
                  : 'Ingresar'}
            </button>
          </form>

          <div className="spiro-login-footer">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <rect x="3" y="11" width="18" height="11" rx="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            <span>Sesión válida por 24 horas</span>
          </div>
        </div>
      </section>
    </main>
  );
}
