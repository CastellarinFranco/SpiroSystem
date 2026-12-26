export interface PaginationBarProps {
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  loading?: boolean;
  itemLabel: string;
  onPageChange: (nextPage: number) => void;
}

/**
 * Reusable real-pagination footer bar with range display and prev/next navigation.
 */
export function PaginationBar({
  page,
  size,
  totalElements,
  totalPages,
  loading = false,
  itemLabel,
  onPageChange,
}: PaginationBarProps) {
  if (totalElements === 0) {
    return null;
  }

  const effectiveTotalPages = Math.max(1, totalPages);
  const safePage = Math.max(0, Math.min(page, effectiveTotalPages - 1));
  const from = safePage * size + 1;
  const to = Math.min((safePage + 1) * size, totalElements);

  return (
    <nav className="spiro-pagination" aria-label={`Paginación de ${itemLabel}`}>
      <span className="spiro-pagination-summary">
        Mostrando {from}–{to} de {totalElements} {itemLabel}
      </span>

      <div className="spiro-pagination-controls">
        <button
          type="button"
          className="spiro-btn spiro-btn--neutral spiro-btn--sm"
          disabled={loading || safePage <= 0}
          onClick={() => onPageChange(safePage - 1)}
        >
          Anterior
        </button>
        <span className="spiro-pagination-page">
          Página {safePage + 1} de {effectiveTotalPages}
        </span>
        <button
          type="button"
          className="spiro-btn spiro-btn--neutral spiro-btn--sm"
          disabled={loading || safePage + 1 >= effectiveTotalPages}
          onClick={() => onPageChange(safePage + 1)}
        >
          Siguiente
        </button>
      </div>
    </nav>
  );
}
