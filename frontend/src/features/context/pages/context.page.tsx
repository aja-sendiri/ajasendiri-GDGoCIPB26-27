import { ContextStatusCard } from '../components/context-status-card';
import { useContextStatus } from '../hooks/useContextStatus';

export function ContextPage() {
  const { status, data, errorMessage, isRefreshing, refresh } = useContextStatus();

  return (
    <>
      <section className="page-header" aria-labelledby="context-page-title">
        <h1 id="context-page-title" className="page-title">
          Status Konteks Layanan
        </h1>
        <p className="page-subtitle">
          Pantau koneksi layanan Artha dan cakupan aktif saat ini.
        </p>
      </section>
      <ContextStatusCard
        status={status}
        data={data}
        errorMessage={errorMessage}
        isRefreshing={isRefreshing}
        onRefresh={refresh}
      />
    </>
  );
}
