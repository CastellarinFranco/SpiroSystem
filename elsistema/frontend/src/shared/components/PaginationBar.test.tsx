import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PaginationBar } from './PaginationBar';

describe('PaginationBar', () => {
  it('clamps out-of-range page numbers cleanly', () => {
    const onPageChange = vi.fn();
    render(
      <PaginationBar
        page={5}
        size={10}
        totalElements={15}
        totalPages={2}
        itemLabel="pedidos"
        onPageChange={onPageChange}
      />,
    );

    expect(screen.getByText('Mostrando 11–15 de 15 pedidos')).toBeInTheDocument();
    expect(screen.getByText('Página 2 de 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
  });

  it('clamps negative page numbers to the first page', () => {
    render(
      <PaginationBar
        page={-1}
        size={10}
        totalElements={15}
        totalPages={2}
        itemLabel="clientes"
        onPageChange={vi.fn()}
      />,
    );

    expect(screen.getByText('Mostrando 1–10 de 15 clientes')).toBeInTheDocument();
    expect(screen.getByText('Página 1 de 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();
  });
});
