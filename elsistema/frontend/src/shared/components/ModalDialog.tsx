import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from 'react';
import { CloseIcon } from './Icons';
import './ModalDialog.css';

export interface ModalDialogProps {
  open: boolean;
  title: string;
  size?: 'sm' | 'md' | 'lg';
  headerContent?: ReactNode;
  disableClose?: boolean;
  onClose: () => void;
  children: ReactNode;
}

function prefersInstantClose(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.getAttribute('aria-hidden') !== 'true',
  );
}

/**
 * Centered accessible modal dialog with symmetric open/close animations.
 */
export function ModalDialog({
  open,
  title,
  size = 'md',
  headerContent,
  disableClose = false,
  onClose,
  children,
}: ModalDialogProps) {
  const titleId = useId();
  const [closing, setClosing] = useState(false);
  const closeTimerRef = useRef<number | null>(null);
  const backdropMouseDownRef = useRef(false);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    if (disableClose && closeTimerRef.current !== null) {
      globalThis.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
      setClosing(false);
    }
  }, [disableClose]);

  const requestClose = useCallback(() => {
    if (disableClose || !open || closing) {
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
  }, [closing, disableClose, onClose, open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) {
      const focusables = getFocusableElements(panel);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        panel.focus();
      }
    }

    return () => {
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus();
      previousFocusRef.current = null;
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        requestClose();
        return;
      }
      if (event.key === 'Tab' && panelRef.current) {
        const focusables = getFocusableElements(panelRef.current);
        if (focusables.length === 0) {
          event.preventDefault();
          panelRef.current.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (event.shiftKey) {
          if (active === first || active === panelRef.current || !panelRef.current.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last || !panelRef.current.contains(active)) {
          event.preventDefault();
          first.focus();
        }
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
      onMouseDown={(event) => {
        backdropMouseDownRef.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (backdropMouseDownRef.current && event.target === event.currentTarget) {
          requestClose();
        }
        backdropMouseDownRef.current = false;
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`spiro-modal-panel ${size === 'sm' ? 'spiro-modal-panel--sm' : size === 'lg' ? 'spiro-modal-panel--lg' : ''} ${closing ? 'spiro-modal-panel--closing' : ''}`}
      >
        <div className={`spiro-modal-head ${headerContent ? 'spiro-modal-head--stacked' : ''}`}>
          {headerContent ? (
            <div className="spiro-modal-head-info">
              <h2 id={titleId}>{title}</h2>
              {headerContent}
            </div>
          ) : (
            <h2 id={titleId}>{title}</h2>
          )}
          <button
            type="button"
            className="spiro-btn-icon"
            aria-label="Cerrar"
            disabled={disableClose}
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
