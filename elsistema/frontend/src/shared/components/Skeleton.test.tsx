import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DetailSkeleton, ListSkeleton, TableSkeleton } from './Skeleton';

describe('Skeleton components', () => {
  it('renders TableSkeleton, DetailSkeleton, and ListSkeleton with accessible status and no loading text', () => {
    render(
      <div>
        <TableSkeleton rows={3} columns={4} label="Cargando pedidos..." />
        <DetailSkeleton kpiCount={4} rows={2} label="Cargando detalle del pedido..." />
        <ListSkeleton rows={2} label="Cargando bitácora..." />
      </div>,
    );

    const tableStatus = screen.getByRole('status', { name: 'Cargando pedidos...' });
    expect(tableStatus).toHaveAttribute('aria-busy', 'true');
    expect(tableStatus.textContent).toBe('');

    const detailStatus = screen.getByRole('status', { name: 'Cargando detalle del pedido...' });
    expect(detailStatus).toHaveAttribute('aria-busy', 'true');
    expect(detailStatus.textContent).toBe('');

    const listStatus = screen.getByRole('status', { name: 'Cargando bitácora...' });
    expect(listStatus).toHaveAttribute('aria-busy', 'true');
    expect(listStatus.textContent).toBe('');
  });
});
