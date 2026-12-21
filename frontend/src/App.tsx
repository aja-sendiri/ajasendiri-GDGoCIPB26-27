import { useLocation } from 'react-router';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { findNavItemByPath } from '@/config/navigation';
import { useApprovals } from '@/features/approvals';
import { useTheme } from '@/hooks/useTheme';
import { MainLayout } from '@/layouts/main.layout';
import { AppRoutes } from '@/routes';

function App() {
  const { pathname } = useLocation();
  const { theme, toggleTheme } = useTheme();
  const approvals = useApprovals();
  const pageTitle = findNavItemByPath(pathname)?.label ?? 'Artha';

  return (
    <TooltipProvider>
      <MainLayout
        pageTitle={pageTitle}
        pendingApprovalCount={approvals.pendingCount}
        theme={theme}
        onToggleTheme={toggleTheme}
      >
        <AppRoutes approvals={approvals} />
      </MainLayout>
      <Toaster theme={theme} />
    </TooltipProvider>
  );
}

export default App;
