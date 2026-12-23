import { PageHeader } from '@/components/custom/page-header';
import { GmailSettingsSection } from '@/features/settings/components/gmail-settings-section';
import { WorkspaceSettingsSection } from '@/features/workspaces';

export function SettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Pengaturan"
        description={
          <>
            Kelola daftar <em>workspace</em>, nama cabang, ruang kerja utama, dan email usaha untuk
            akun Artha Anda.
          </>
        }
      />
      <WorkspaceSettingsSection />
      <GmailSettingsSection />
    </div>
  );
}
