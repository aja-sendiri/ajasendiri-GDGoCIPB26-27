import { ExternalLinkIcon } from 'lucide-react';
import { Link } from 'react-router';
import {
  LEGAL_REPOSITORY_URL,
  LegalPageLayout,
  LegalSection,
} from '../components/legal-page-layout';

export function PrivacyContent() {
  return (
    <>
      <LegalSection number="1" title="Data yang Dikumpulkan">
        <p>Artha hanya memproses data yang diperlukan untuk menjalankan layanan:</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Identitas akun dasar dari <em>Supabase Auth</em>, seperti alamat <em>email</em> dan nama
            tampilan dari <em>Google OAuth</em> bila Anda memilih masuk dengan Google.
          </li>
          <li>
            Data operasional yang Anda buat atau kelola di dalam <em>workspace</em>, termasuk daftar
            produk, kontak, draf transaksi, serta catatan persetujuan aksi.
          </li>
          <li>
            Riwayat percakapan <em>chat</em> dan berkas konteks yang Anda unggah agar asisten dapat
            membantu tugas operasional Anda.
          </li>
          <li>
            Metadata, isi pesan, dan lampiran Gmail hanya jika Anda secara eksplisit menghubungkan
            integrasi Gmail dari halaman Pengaturan.
          </li>
        </ul>
      </LegalSection>

      <LegalSection number="2" title="Cara Data Digunakan">
        <p>Data yang tersimpan digunakan untuk:</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Menjalankan fitur inti pengelolaan operasional UMKM dan sinkronisasi antarperangkat.</li>
          <li>
            Menyimpan riwayat percakapan, jejak persetujuan, serta preferensi tampilan (seperti tema
            terang atau gelap) dan sesi kerja Anda.
          </li>
          <li>
            Menyiapkan draf tindakan bisnis berdasarkan instruksi Anda untuk ditinjau sebelum
            dieksekusi melalui mekanisme <em>Human-in-the-Loop</em>.
          </li>
        </ul>
      </LegalSection>

      <LegalSection number="3" title="Pemrosesan AI dan Peringatan Privasi">
        <p>
          Saat Anda mengirim pesan atau melampirkan konteks ke fitur asisten AI, bagian konten yang
          relevan diteruskan ke penyedia <em>Large Language Model</em> (<em>LLM</em>) yang
          dikonfigurasi pada lingkungan server dan diproses sesuai kebijakan privasi penyedia
          tersebut.
        </p>
        <p className="rounded-lg border border-border bg-muted/50 p-3.5 text-foreground">
          Peringatan penting: penyedia AI pada <em>tier</em> gratis tertentu, seperti{' '}
          <em>Gemini Free Tier</em>, tidak mengecualikan Indonesia dari kebijakan peningkatan
          produk berbasis data pengguna. Untuk penggunaan demonstrasi atau pengembangan, gunakan
          data sintetis dan hindari mengirim data pribadi maupun rahasia bisnis nyata pada{' '}
          <em>tier</em> gratis tersebut.
        </p>
      </LegalSection>

      <LegalSection number="4" title="Integrasi Google dan Gmail">
        <p>
          Integrasi Gmail bersifat opsional dan hanya aktif setelah persetujuan eksplisit Anda
          melalui <em>Google OAuth</em>. Akses yang diminta dibatasi pada izin baca kotak masuk (
          <em>gmail.readonly</em>) dan pengiriman <em>email</em> (<em>gmail.send</em>).
        </p>
        <p>
          Artha tidak menggunakan data Gmail untuk periklanan atau menjualnya kepada pihak ketiga.
          Anda dapat memutus koneksi Gmail kapan saja melalui halaman Pengaturan maupun mencabut
          izin aplikasi dari akun Google Anda.
        </p>
      </LegalSection>

      <LegalSection number="5" title="Penyimpanan, Keamanan, dan Isolasi Data">
        <p>
          Akses ke layanan dilindungi autentikasi token sesi. Di sisi server dan basis data, data
          dibatasi menggunakan isolasi kepemilikan per pengguna serta per <em>workspace</em>,
          dilengkapi kebijakan <em>Row Level Security</em> (RLS) pada tabel sensitif untuk mencegah
          akses lintas akun yang tidak sah.
        </p>
        <p>
          Meskipun langkah pengamanan teknis diterapkan, tidak ada sistem transmisi atau penyimpanan
          daring yang sepenuhnya bebas risiko. Pastikan perangkat dan akun masuk Anda selalu
          terlindungi.
        </p>
      </LegalSection>

      <LegalSection number="6" title="Hak Pengguna dan Penghapusan Data">
        <p>Anda memiliki kendali penuh untuk mengelola data di dalam akun Artha Anda, meliputi:</p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Mengunduh atau menghapus berkas konteks yang pernah diunggah.</li>
          <li>Menghapus riwayat percakapan <em>chat</em> sesuai kebutuhan.</li>
          <li>Memutus integrasi Gmail kapan saja melalui halaman Pengaturan.</li>
          <li>Menghapus <em>workspace</em> beserta data operasional di dalamnya.</li>
        </ul>
      </LegalSection>

      <LegalSection number="7" title="Perubahan Kebijakan dan Kontak">
        <p>
          Kebijakan Privasi ini dapat diperbarui seiring penambahan fitur atau penyesuaian penyedia
          layanan teknis. Tanggal pembaruan terbaru selalu dicantumkan di bagian atas halaman ini.
          Untuk pertanyaan terkait privasi atau keterbukaan informasi, silakan rujuk ketentuan di{' '}
          <Link
            to="/terms"
            className="font-medium text-primary underline underline-offset-4 hover:text-primary/80 focus-visible:rounded-xs focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            Syarat & Ketentuan
          </Link>{' '}
          atau hubungi pengelola melalui repositori resmi GitHub di{' '}
          <a
            href={LEGAL_REPOSITORY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-primary underline underline-offset-4 hover:text-primary/80 focus-visible:rounded-xs focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <span>aja-sendiri/artha</span>
            <ExternalLinkIcon className="size-3.5 shrink-0" aria-hidden="true" />
          </a>
          .
        </p>
      </LegalSection>
    </>
  );
}

export function PrivacyPage() {
  return (
    <LegalPageLayout activeDocument="privacy">
      <PrivacyContent />
    </LegalPageLayout>
  );
}
