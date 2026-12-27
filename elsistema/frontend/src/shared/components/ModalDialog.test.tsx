import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { ModalDialog } from './ModalDialog';
import { StatusBadge } from './StatusBadge';

describe('Shared UI components', () => {
  it('renders nothing when ModalDialog is closed and closes via button, Escape, and backdrop', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();

    const { rerender } = render(
      <ModalDialog open={false} title="Editar cliente" onClose={onClose}>
        <p>Contenido</p>
      </ModalDialog>,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    rerender(
      <ModalDialog open title="Editar cliente" onClose={onClose}>
        <p>Contenido</p>
      </ModalDialog>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Editar cliente' });
    expect(dialog).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);

    const backdrop = dialog.parentElement as HTMLElement;
    await user.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('renders ConfirmDeleteModal actions and inline conflict error cleanly', async () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    const user = userEvent.setup();

    render(
      <ConfirmDeleteModal
        open
        title="¿Eliminar a Ana Gómez?"
        description="Dejará de aparecer en el listado de clientes."
        error="No se puede eliminar porque tiene pedidos en curso."
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('No se puede eliminar porque tiene pedidos en curso.');
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Eliminar' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('maps order, job, and bitacora statuses to readable Spanish labels', () => {
    render(
      <div>
        <StatusBadge status="SOLICITADO" />
        <StatusBadge status="PENDIENTE_IMPRESION" />
        <StatusBadge status="ENTREGADO" />
        <StatusBadge status="CANCELADO" />
        <StatusBadge status="CON_DETALLES" />
      </div>,
    );

    expect(screen.getByText('Solicitado')).toBeInTheDocument();
    expect(screen.getByText('Pendiente de impresión')).toBeInTheDocument();
    expect(screen.getByText('Entregado')).toBeInTheDocument();
    expect(screen.getByText('Cancelado')).toBeInTheDocument();
    expect(screen.getByText('Con detalles')).toBeInTheDocument();
  });

  it('supports size="lg" and optional stacked headerContent without breaking close actions', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();

    render(
      <ModalDialog
        open
        size="lg"
        title="Cambiar estado — Pedido #74"
        headerContent={<span className="spiro-modal-head-client">Ana Gómez</span>}
        onClose={onClose}
      >
        <p>Opciones</p>
      </ModalDialog>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Cambiar estado — Pedido #74' });
    expect(dialog).toHaveClass('spiro-modal-panel--lg');
    expect(screen.getByText('Ana Gómez')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('prevents closing via button, Escape, and backdrop when disableClose is true', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();

    render(
      <ModalDialog open disableClose title="Guardando" onClose={onClose}>
        <p>Espere...</p>
      </ModalDialog>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Guardando' });
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeDisabled();
    await user.keyboard('{Escape}');
    await user.click(dialog.parentElement as HTMLElement);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('traps Tab focus inside dialog and cancels pending close timer when disableClose turns true', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();

    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    try {
      const { rerender } = render(
        <ModalDialog open title="Trap Test" onClose={onClose}>
          <button type="button">Primero</button>
          <button type="button">Ultimo</button>
        </ModalDialog>,
      );

      const closeBtn = screen.getByRole('button', { name: 'Cerrar' });
      const firstBtn = screen.getByRole('button', { name: 'Primero' });
      const lastBtn = screen.getByRole('button', { name: 'Ultimo' });
      expect(closeBtn).toHaveFocus();

      await user.tab({ shift: true });
      expect(lastBtn).toHaveFocus();

      await user.tab();
      expect(closeBtn).toHaveFocus();

      await user.tab();
      expect(firstBtn).toHaveFocus();

      // Trigger animated close (160ms timer), then immediately set disableClose=true
      vi.useFakeTimers();
      act(() => {
        closeBtn.click();
      });
      rerender(
        <ModalDialog open disableClose title="Trap Test" onClose={onClose}>
          <button type="button">Primero</button>
          <button type="button">Ultimo</button>
        </ModalDialog>,
      );
      act(() => {
        vi.advanceTimersByTime(200);
      });
      expect(onClose).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      window.matchMedia = originalMatchMedia;
    }
  });
});
