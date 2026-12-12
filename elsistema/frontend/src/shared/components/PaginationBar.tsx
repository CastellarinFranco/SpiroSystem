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

  const from = page * size + 1;
  const to = Math.min((page + 1) * size, totalElements);
  const effectiveTotalPages = Math.max(1, totalPages);

  return (
    <nav className="spiro-pagination" aria-label={`Paginación de ${itemLabel}`}>
      <span className="spiro-pagination-summary">
        Mostrando {from}–{to} de {totalElements} {itemLabel}
      </span>

      <div className="spiro-pagination-controls">
        <button
          type="button"
          className="spiro-btn spiro-btn--neutral spiro-btn--sm"
          disabled={loading || page <= 0}
          onClick={() => onPageChange(page - 1)}
        >
          Anterior
        </button>
        <span className="spiro-pagination-page">
          Página {page + 1} de {effectiveTotalPages}
        </span>
        <button
          type="button"
          className="spiro-btn spiro-btn--neutral spiro-btn--sm"
          disabled={loading || page + 1 >= effectiveTotalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Siguiente
        </button>
      </div>
    </nav>
  );
}
