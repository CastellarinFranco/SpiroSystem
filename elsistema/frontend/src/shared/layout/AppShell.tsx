import { useEffect, useState } from 'react';
import { ClientesView } from '../../features/clientes/ClientesView';
import { ModelosView } from '../../features/modelos/ModelosView';
import { PedidosView } from '../../features/pedidos/PedidosView';
import { ReportesView } from '../../features/reportes/ReportesView';
import { TrabajosView } from '../../features/trabajos/TrabajosView';
import { fetchHealthStatus } from '../api/client';
import '../styles/ui-primitives.css';
import './AppShell.css';

export type ModuleId =
  | 'pedidos'
  | 'clientes'
  | 'modelos'
  | 'trabajos'
  | 'reportes';

interface ModuleConfig {
  id: ModuleId;
  label: string;
}

const MODULES: readonly ModuleConfig[] = [
  { id: 'pedidos', label: 'Pedidos' },
  { id: 'clientes', label: 'Clientes' },
  { id: 'modelos', label: 'Modelos' },
  { id: 'trabajos', label: 'Trabajos' },
  { id: 'reportes', label: 'Reportes' },
];

type ConnectionState = 'checking' | 'up' | 'down';

export interface AppShellProps {
  healthRetryDelayMs?: number;
  authEnabled?: boolean;
  onLogout?: () => void;
}

function waitWithAbort(delayMs: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = globalThis.setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, delayMs);
    const onAbort = () => {
      globalThis.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export function AppShell({
  healthRetryDelayMs = 250,
  authEnabled = false,
  onLogout,
}: AppShellProps = {}) {
  const [activeModule, setActiveModule] = useState<ModuleId>('pedidos');
  const [connectionState, setConnectionState] = useState<ConnectionState>('checking');
  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setConnectionState('checking');

    const checkOnce = async (): Promise<boolean> => {
      const res = await fetchHealthStatus(controller.signal);
      return res.status === 'UP';
    };

    const runHealthCheck = async () => {
      try {
        if (await checkOnce()) {
          setConnectionState('up');
          return;
        }
      } catch (error: unknown) {
        if (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
          return;
        }
      }

      try {
        await waitWithAbort(healthRetryDelayMs, controller.signal);
        const up = await checkOnce();
        setConnectionState(up ? 'up' : 'down');
      } catch (error: unknown) {
        if (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
          return;
        }
        setConnectionState('down');
      }
    };

    void runHealthCheck();

    return () => {
      controller.abort();
    };
  }, [healthRetryDelayMs, retryNonce]);

  const statusText =
    connectionState === 'up'
      ? 'API conectada'
      : connectionState === 'down'
        ? 'API sin conexión'
        : 'Verificando API';

  const dotModifier =
    connectionState === 'up'
      ? 'spiro-api-dot--up'
      : connectionState === 'down'
        ? 'spiro-api-dot--down'
        : 'spiro-api-dot--checking';

  return (
    <div className="spiro-shell">
      <header className="spiro-topbar">
        <div className="spiro-topbar-inner">
          <button
            type="button"
            className="spiro-brand spiro-brand-btn"
            aria-label="SPIRO 3D — Ir a Pedidos"
            onClick={() => setActiveModule('pedidos')}
          >
            <img
              className="spiro-brand-logo"
              src="/assets/logo-wordmark-dark.jpg"
              alt="Logo de Spiro"
            />
            <div>
              <strong className="spiro-brand-title">SPIRO 3D</strong>
              <span className="spiro-brand-subtitle">Emprendimiento de impresiones 3D</span>
            </div>
          </button>

          <div className="spiro-topbar-actions">
            <div className="spiro-api-status" role="status" aria-live="polite">
              <span className={`spiro-api-dot ${dotModifier}`} aria-hidden="true" />
              <span>{statusText}</span>
              {connectionState === 'down' && (
                <button
                  type="button"
                  className="spiro-api-retry"
                  onClick={() => setRetryNonce((current) => current + 1)}
                >
                  Reintentar
                </button>
              )}
            </div>
            {authEnabled && onLogout && (
              <button type="button" className="spiro-logout-btn" onClick={onLogout}>
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                <span>Cerrar sesión</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <nav className="spiro-nav" aria-label="Navegación principal">
        <div className="spiro-nav-inner" role="tablist">
          {MODULES.map((module) => {
            const isSelected = module.id === activeModule;
            return (
              <button
                key={module.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`spiro-nav-tab ${isSelected ? 'spiro-nav-tab--active' : ''}`}
                onClick={() => setActiveModule(module.id)}
              >
                {module.label}
              </button>
            );
          })}
        </div>
      </nav>

      <main className="spiro-main">
        {activeModule === 'pedidos' ? (
          <PedidosView />
        ) : activeModule === 'clientes' ? (
          <ClientesView />
        ) : activeModule === 'modelos' ? (
          <ModelosView />
        ) : activeModule === 'trabajos' ? (
          <TrabajosView />
        ) : (
          <ReportesView />
        )}
      </main>
    </div>
  );
}
