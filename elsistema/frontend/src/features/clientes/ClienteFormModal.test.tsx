import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ClienteFormModal } from './ClienteFormModal';
import * as clientesApi from './clientesApi';

vi.mock('./clientesApi', () => ({
  crearCliente: vi.fn(),
  actualizarCliente: vi.fn(),
}));

describe('ClienteFormModal', () => {
  it('shows an error and never calls crearCliente when mode is edit without id', async () => {
    render(
      <ClienteFormModal
        open={true}
        mode="edit"
        initialValues={{ nombreCompleto: 'Ana Gómez' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/identificar el cliente/i);
    });
    expect(clientesApi.crearCliente).not.toHaveBeenCalled();
    expect(clientesApi.actualizarCliente).not.toHaveBeenCalled();
  });
});
