export interface TableSkeletonProps {
  rows?: number;
  columns?: number;
  label?: string;
  compact?: boolean;
}

export interface DetailSkeletonProps {
  kpiCount?: 2 | 4;
  rows?: number;
  label?: string;
}

export interface ListSkeletonProps {
  rows?: number;
  label?: string;
}

const COLUMN_WIDTHS = ['14%', '34%', '22%', '18%', '12%'];

/**
 * Reusable table skeleton screen for loading tabular views and picker modals.
 */
export function TableSkeleton({
  rows = 6,
  columns = 4,
  label = 'Cargando...',
  compact = false,
}: TableSkeletonProps) {
  return (
    <div
      className={`spiro-skeleton-table ${compact ? 'spiro-skeleton-table--compact' : ''}`}
      role="status"
      aria-busy="true"
      aria-label={label}
    >
      <div className="spiro-skeleton-table-head">
        {Array.from({ length: columns }, (_, colIdx) => (
          <span
            key={colIdx}
            className="spiro-skeleton spiro-skeleton-line spiro-skeleton-line--xs"
            style={{ width: COLUMN_WIDTHS[colIdx % COLUMN_WIDTHS.length] }}
          />
        ))}
      </div>
      {Array.from({ length: rows }, (_, rowIdx) => (
        <div key={rowIdx} className="spiro-skeleton-table-row">
          {Array.from({ length: columns }, (_, colIdx) => (
            <span
              key={colIdx}
              className="spiro-skeleton spiro-skeleton-line"
              style={{
                width:
                  colIdx === 1 && rowIdx % 2 === 1
                    ? '28%'
                    : COLUMN_WIDTHS[colIdx % COLUMN_WIDTHS.length],
              }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Reusable detail skeleton screen matching KPI cards and stacked detail boxes.
 */
export function DetailSkeleton({
  kpiCount = 4,
  rows = 3,
  label = 'Cargando detalle...',
}: DetailSkeletonProps) {
  return (
    <div className="spiro-skeleton-detail" role="status" aria-busy="true" aria-label={label}>
      <div className={kpiCount === 4 ? 'spiro-kpi-grid-4' : 'spiro-kpi-row'}>
        {Array.from({ length: kpiCount }, (_, idx) => (
          <div key={idx} className="spiro-kpi-box">
            <span
              className="spiro-skeleton spiro-skeleton-line spiro-skeleton-line--xs"
              style={{ width: '48%', marginBottom: '10px' }}
            />
            <span
              className="spiro-skeleton spiro-skeleton-line spiro-skeleton-line--lg"
              style={{ width: '72%' }}
            />
          </div>
        ))}
      </div>

      <span
        className="spiro-skeleton spiro-skeleton-line spiro-skeleton-line--sm"
        style={{ width: '28%', marginBottom: '12px' }}
      />

      {Array.from({ length: rows }, (_, idx) => (
        <div key={idx} className="spiro-detail-box">
          <span
            className="spiro-skeleton spiro-skeleton-line"
            style={{ width: idx % 2 === 0 ? '62%' : '48%', marginBottom: '8px' }}
          />
          <span
            className="spiro-skeleton spiro-skeleton-line spiro-skeleton-line--xs"
            style={{ width: '42%' }}
          />
        </div>
      ))}
    </div>
  );
}

/**
 * Compact skeleton list for technical logs and nested sections.
 */
export function ListSkeleton({ rows = 3, label = 'Cargando...' }: ListSkeletonProps) {
  return (
    <div className="spiro-skeleton-list" role="status" aria-busy="true" aria-label={label}>
      {Array.from({ length: rows }, (_, idx) => (
        <div key={idx} className="spiro-detail-box">
          <span
            className="spiro-skeleton spiro-skeleton-line"
            style={{ width: idx % 2 === 0 ? '58%' : '44%', marginBottom: '8px' }}
          />
          <span
            className="spiro-skeleton spiro-skeleton-line spiro-skeleton-line--xs"
            style={{ width: '78%' }}
          />
        </div>
      ))}
    </div>
  );
}
