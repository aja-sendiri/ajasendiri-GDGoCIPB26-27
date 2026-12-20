import { ContextPage } from '@/features/context';
import { MainLayout } from '@/layouts/main.layout';

function App() {
  return (
    <MainLayout contextLabel="Konteks Sistem">
      <ContextPage />
    </MainLayout>
  );
}

export default App;
