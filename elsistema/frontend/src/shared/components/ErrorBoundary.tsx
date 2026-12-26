import { Component, type ErrorInfo, type ReactNode } from 'react';

export interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Root error boundary that replaces blank crashes with a recoverable fallback screen.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error is intentionally handled via fallback UI without leaking internal stack traces.
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false });
  };

  private handleReload = (): void => {
    globalThis.location.reload();
  };

  override render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main
        className="spiro-main"
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <section
          className="spiro-card"
          role="alert"
          style={{
            maxWidth: '480px',
            width: '100%',
            padding: 'var(--space-6)',
            textAlign: 'center',
          }}
        >
          <h1 className="spiro-view-title" style={{ marginBottom: 'var(--space-3)' }}>
            Ocurrió un error inesperado
          </h1>
          <p className="spiro-secondary-meta" style={{ margin: '0 0 var(--space-5)', fontSize: 'var(--text-base)' }}>
            No se perdieron los datos guardados. Podés reintentar o recargar la aplicación.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
            <button type="button" className="spiro-btn spiro-btn--wine" onClick={this.handleRetry}>
              Reintentar
            </button>
            <button type="button" className="spiro-btn spiro-btn--neutral" onClick={this.handleReload}>
              Recargar página
            </button>
          </div>
        </section>
      </main>
    );
  }
}
