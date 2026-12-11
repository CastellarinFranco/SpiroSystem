import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from 'react';
import { CloseIcon } from './Icons';
import './ModalDialog.css';

export interface ModalDialogProps {
  open: boolean;
  title: string;
  size?: 'sm' | 'md';
  onClose: () => void;
  children: ReactNode;
}

function prefersInstantClose(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Centered accessible modal dialog with symmetric open/close animations.
 */
export function ModalDialog({
  open,
  title,
  size = 'md',
  onClose,
  children,
}: ModalDialogProps) {
  const titleId = useId();
  const [closing, setClosing] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      setClosing(false);
    }
    return () => {
      if (closeTimerRef.current !== null) {
        globalThis.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [open]);

  const requestClose = useCallback(() => {
    if (!open || closing) {
      return;
    }
    if (prefersInstantClose()) {
      onClose();
      return;
    }
    setClosing(true);
    closeTimerRef.current = globalThis.setTimeout(() => {
      closeTimerRef.current = null;
      setClosing(false);
      onClose();
    }, 160);
  }, [closing, onClose, open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        requestClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, requestClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className={`spiro-modal-backdrop ${closing ? 'spiro-modal-backdrop--closing' : ''}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          requestClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`spiro-modal-panel ${size === 'sm' ? 'spiro-modal-panel--sm' : ''} ${closing ? 'spiro-modal-panel--closing' : ''}`}
      >
        <div className="spiro-modal-head">
          <h2 id={titleId}>{title}</h2>
          <button
            type="button"
            className="spiro-btn-icon"
            aria-label="Cerrar"
            onClick={requestClose}
          >
            <CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
