import { ErrorBoundary } from './shared/components/ErrorBoundary';
import { AppShell } from './shared/layout/AppShell';

export function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}

export default App;
