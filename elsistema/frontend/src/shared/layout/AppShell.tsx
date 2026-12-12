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
  | 'reportes'
  | 'migracion';

interface ModuleConfig {
  id: ModuleId;
  label: string;
  description: string;
  nextChange: string;
}

const MODULES: readonly ModuleConfig[] = [
  {
    id: 'pedidos',
    label: 'Pedidos',
    description:
      'Seguimiento de pedidos multi-producto, cálculo editable de entrega a +14 días, señas separadas del total y excepciones manuales.',
    nextChange: 'Backend C-04/C-05 listo · UI en C-08',
  },
  {
    id: 'clientes',
    label: 'Clientes',
    description:
      'Registro liviano por nombre o apodo con WhatsApp e Instagram opcionales, sin DNI ni correo.',
    nextChange: 'Backend C-02 listo · UI en C-07',
  },
  {
    id: 'modelos',
    label: 'Modelos',
    description:
      'Biblioteca de diseños 3D con enlaces a MakerWorld o Cults3D, carpeta de publicidad en Drive, ruta local y bitácora técnica.',
    nextChange: 'Backend C-03 listo · UI en C-07',
  },
  {
    id: 'trabajos',
    label: 'Trabajos',
    description:
      'Cola de impresión por producto en estados Pendiente de impresión, Imprimiendo e Impreso con notas técnicas opcionales.',
    nextChange: 'C-06 / C-08',
  },
  {
    id: 'reportes',
    label: 'Reportes',
    description:
      'Consultas de clientes frecuentes, modelos más vendidos, trabajos pendientes y saldos adeudados.',
    nextChange: 'C-09',
  },
  {
    id: 'migracion',
    label: 'Migración',
    description:
      'Importación idempotente con vista previa de los ~70 pedidos históricos desde Google Sheets en CSV.',
    nextChange: 'C-10',
  },
];

type ConnectionState = 'checking' | 'up' | 'down';

export interface AppShellProps {
  healthRetryDelayMs?: number;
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

export function AppShell({ healthRetryDelayMs = 250 }: AppShellProps = {}) {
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

  const currentModule =
    MODULES.find((module) => module.id === activeModule) ?? MODULES[0];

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
          <div className="spiro-brand">
            <img
              className="spiro-brand-logo"
              src="/assets/logo-wordmark-dark.jpg"
              alt="Logo de Spiro"
            />
            <div>
              <strong className="spiro-brand-title">SpiroSystem</strong>
              <span className="spiro-brand-subtitle">Taller de Impresión 3D</span>
            </div>
          </div>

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
        ) : activeModule === 'reportes' ? (
          <ReportesView />
        ) : (
          <section className="spiro-panel" role="tabpanel" aria-label={currentModule.label}>
            <div className="spiro-panel-header">
              <div>
                <h1 className="spiro-panel-title">{currentModule.label}</h1>
                <p className="spiro-panel-desc">{currentModule.description}</p>
              </div>
              <div className="spiro-badge-row">
                <span className="spiro-badge spiro-badge--warn">Solicitado</span>
                <span className="spiro-badge spiro-badge--info">Pendiente de impresión</span>
              </div>
            </div>

            <div className="spiro-module-grid">
              <article className="spiro-module-card">
                <h2>Base técnica lista</h2>
                <p>
                  Backend Spring Boot, esquema Flyway de 6 tablas con baja lógica y tokens visuales
                  oficiales de Spiro inicializados en este repositorio.
                </p>
              </article>
              <article className="spiro-module-card">
                <h2>Próxima implementación</h2>
                <p>
                  Las pantallas y endpoints operativos de {currentModule.label} se habilitan en{' '}
                  <strong>{currentModule.nextChange}</strong> según el roadmap.
                </p>
              </article>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
