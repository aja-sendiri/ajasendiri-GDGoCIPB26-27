import { PageHeader } from '@/components/custom/page-header';
import { AuditLogSection } from '@/features/settings/components/audit-log-section';
import { GmailSettingsSection } from '@/features/settings/components/gmail-settings-section';
import { NotificationSettingsSection } from '@/features/settings/components/notification-settings-section';
import { WorkspaceSettingsSection } from '@/features/workspaces';

export function SettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Pengaturan"
        description={
          <>
            Kelola daftar <em>workspace</em>, nama cabang, ruang kerja utama, email usaha, dan
            notifikasi untuk akun Artha Anda.
          </>
        }
      />
      <WorkspaceSettingsSection />
      <GmailSettingsSection />
      <NotificationSettingsSection />
      <AuditLogSection />
    </div>
  );
}
