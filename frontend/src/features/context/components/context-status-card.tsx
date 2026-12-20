import type { ContextStatusState } from '../hooks/useContextStatus';
import type { ContextResource } from '../types/schema';

export interface ContextStatusCardProps {
  readonly status: ContextStatusState;
  readonly data: ContextResource | null;
  readonly errorMessage: string | null;
  readonly isRefreshing: boolean;
  readonly onRefresh: () => void;
}

interface StatusPresentation {
  readonly cardClassName: string;
  readonly indicatorClassName: string;
  readonly badgeLabel: string;
  readonly description: string;
}

const STATUS_PRESENTATION: Record<ContextStatusState, StatusPresentation> = {
  loading: {
    cardClassName: 'context-card--loading',
    indicatorClassName: 'status-indicator--loading',
    badgeLabel: 'Memeriksa',
    description: 'Sedang memeriksa ketersediaan dan konteks layanan Artha.',
  },
  empty: {
    cardClassName: 'context-card--empty',
    indicatorClassName: 'status-indicator--empty',
    badgeLabel: 'Kosong',
    description: 'Layanan merespons tanpa informasi konteks yang tersedia.',
  },
  error: {
    cardClassName: 'context-card--error',
    indicatorClassName: 'status-indicator--error',
    badgeLabel: 'Bermasalah',
    description: 'Gagal memuat status konteks layanan Artha.',
  },
  success: {
    cardClassName: 'context-card--success',
    indicatorClassName: 'status-indicator--ok',
    badgeLabel: 'Terhubung',
    description: 'Koneksi ke layanan Artha aktif dan siap digunakan.',
  },
};

function formatTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date);
}

function getActionLabel(status: ContextStatusState, isRefreshing: boolean): string {
  if (status === 'loading') {
    return 'Memuat...';
  }

  if (isRefreshing) {
    return 'Memperbarui...';
  }

  if (status === 'success') {
    return 'Perbarui status';
  }

  return 'Muat ulang';
}

export function ContextStatusCard({
  status,
  data,
  errorMessage,
  isRefreshing,
  onRefresh,
}: ContextStatusCardProps) {
  const effectiveStatus: ContextStatusState =
    status === 'success' && data === null ? 'empty' : status;
  const presentation = STATUS_PRESENTATION[effectiveStatus];
  const isActionDisabled = effectiveStatus === 'loading' || isRefreshing;
  const actionLabel = getActionLabel(effectiveStatus, isRefreshing);

  return (
    <section
      className={`context-card ${presentation.cardClassName}`}
      aria-labelledby="context-card-title"
      aria-busy={isActionDisabled}
    >
      <div className="context-card-header">
        <div className="context-card-heading">
          <h2 id="context-card-title" className="context-card-title">
            Koneksi Backend
          </h2>
          <p className="context-card-description">{presentation.description}</p>
        </div>
        <span
          className={`status-indicator ${presentation.indicatorClassName}`}
          role="status"
          aria-live="polite"
        >
          <span className="status-dot" aria-hidden="true" />
          <span>{presentation.badgeLabel}</span>
        </span>
      </div>

      {effectiveStatus === 'loading' && (
        <div className="skeleton-group" role="status" aria-live="polite">
          <span className="sr-only">Memuat status konteks layanan...</span>
          <div className="skeleton-block" aria-hidden="true" />
          <div className="skeleton-block" aria-hidden="true" />
          <div className="skeleton-block" aria-hidden="true" />
          <div className="skeleton-block" aria-hidden="true" />
        </div>
      )}

      {effectiveStatus === 'empty' && (
        <div className="context-message context-message--empty" role="status">
          Data konteks layanan belum tersedia saat ini. Silakan muat ulang untuk memeriksa kembali.
        </div>
      )}

      {effectiveStatus === 'error' && (
        <div className="context-message context-message--error" role="alert">
          {errorMessage ?? 'Terjadi kesalahan saat menghubungi layanan Artha.'}
        </div>
      )}

      {effectiveStatus === 'success' && data !== null && (
        <dl className="context-meta-list">
          <div className="context-meta-item">
            <dt className="context-meta-label">Status</dt>
            <dd className="context-meta-value">{data.status}</dd>
          </div>
          <div className="context-meta-item">
            <dt className="context-meta-label">Layanan</dt>
            <dd className="context-meta-value">{data.service}</dd>
          </div>
          <div className="context-meta-item">
            <dt className="context-meta-label">Cakupan</dt>
            <dd className="context-meta-value">{data.scope}</dd>
          </div>
          <div className="context-meta-item">
            <dt className="context-meta-label">Waktu Respons</dt>
            <dd className="context-meta-value">{formatTimestamp(data.timestamp)}</dd>
          </div>
        </dl>
      )}

      <div className="context-card-actions">
        <button
          type="button"
          className="action-button"
          onClick={onRefresh}
          disabled={isActionDisabled}
        >
          {actionLabel}
        </button>
      </div>
    </section>
  );
}
