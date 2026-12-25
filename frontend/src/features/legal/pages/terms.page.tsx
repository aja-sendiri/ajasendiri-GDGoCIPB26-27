import { ExternalLinkIcon } from 'lucide-react';
import { Link } from 'react-router';
import {
  LEGAL_REPOSITORY_URL,
  LegalPageLayout,
  LegalSection,
} from '../components/legal-page-layout';

export function TermsContent() {
  return (
    <>
      <LegalSection number="1" title="Penerimaan Ketentuan dan Penggunaan Layanan">
        <p>
          Dengan mengakses atau masuk ke Artha, Anda menyetujui Syarat dan Ketentuan ini serta{' '}
          <Link
            to="/privacy"
            className="font-medium text-primary underline underline-offset-4 hover:text-primary/80 focus-visible:rounded-xs focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            Kebijakan Privasi
          </Link>{' '}
          kami. Apabila Anda tidak menyetujui bagian mana pun dari ketentuan ini, mohon hentikan
          penggunaan layanan.
        </p>
        <p>
          Artha disediakan sebagai asisten operasional berbasis kecerdasan buatan untuk membantu
          pemilik UMKM mengelola <em>workspace</em>, data produk dan kontak, berkas konteks,
          percakapan operasional, serta draf tindakan bisnis.
        </p>
      </LegalSection>

      <LegalSection number="2" title="Akun dan Keamanan">
        <p>
          Autentikasi pengguna dikelola melalui <em>Supabase Auth</em> menggunakan kode OTP{' '}
          <em>email</em> 6 digit atau masuk dengan <em>Google OAuth</em>. Anda bertanggung jawab
          menjaga kerahasiaan akses <em>email</em>, perangkat, serta sesi masuk yang digunakan untuk
          mengakses Artha.
        </p>
        <p>
          Anda wajib memberikan informasi akun yang akurat dan tidak membagikan kredensial atau kode
          verifikasi OTP kepada pihak lain. Aktivitas yang terjadi melalui sesi terautentikasi Anda
          menjadi tanggung jawab Anda sebagai pemilik akun.
        </p>
      </LegalSection>

      <LegalSection number="3" title="Workspace dan Data Bisnis">
        <p>
          Data operasional Artha dipisahkan per pengguna dan per <em>workspace</em>. Anda tetap
          memegang kendali atas data yang dimasukkan, termasuk catatan produk, kontak, draf
          transaksi, percakapan <em>chat</em>, serta berkas konteks yang diunggah.
        </p>
        <p>
          Anda bertanggung jawab memastikan setiap berkas atau dokumen yang diunggah tidak melanggar
          hukum, hak kekayaan intelektual, maupun privasi pihak ketiga, serta bebas dari konten
          berbahaya.
        </p>
      </LegalSection>

      <LegalSection number="4" title="Human-in-the-Loop dan Draf Aksi AI">
        <p>
          Artha menerapkan prinsip <em>Human-in-the-Loop</em> (HITL). Setiap aksi mutasi bisnis
          atau keuangan, seperti perubahan data, pengiriman pesan, atau eksekusi tindakan melalui
          alat bantu AI, disiapkan sebagai draf dan memerlukan persetujuan eksplisit Anda atau
          kebijakan izin aktif yang Anda atur sendiri.
        </p>
        <p>
          Respons AI dapat mengandung kekeliruan atau keterbatasan konteks. Anda bertanggung jawab
          meninjau rincian setiap draf aksi sebelum menyetujui maupun mengaktifkan otomatisasi apa
          pun.
        </p>
      </LegalSection>

      <LegalSection number="5" title="Integrasi Opsional">
        <p>
          Anda dapat memilih untuk menghubungkan akun Gmail secara opsional melalui{' '}
          <em>Google OAuth</em>. Artha hanya meminta izin akses baca kotak masuk (
          <em>gmail.readonly</em>) dan pengiriman <em>email</em> (<em>gmail.send</em>) untuk
          mendukung fitur terkait atas perintah dan persetujuan Anda.
        </p>
        <p>
          Integrasi ini tidak wajib untuk menggunakan fitur inti Artha dan dapat diputus atau
          dicabut kapan saja melalui halaman Pengaturan aplikasi maupun pengaturan keamanan akun
          Google Anda.
        </p>
      </LegalSection>

      <LegalSection number="6" title="Batasan Layanan dan Perubahan Ketentuan">
        <p>
          Artha saat ini berada pada tahap pengembangan dan demonstrasi operasional UMKM. Layanan
          disediakan sebagaimana adanya untuk mendukung pengujian alur kerja dan sangat disarankan
          menggunakan data sintetis selama tahap demo atau evaluasi.
        </p>
        <p>
          Saran, ringkasan, atau draf yang dihasilkan oleh Artha tidak menggantikan nasihat hukum,
          pajak, keuangan, maupun akuntansi dari profesional berlisensi. Kami dapat memperbarui
          ketentuan ini sewaktu-waktu seiring perkembangan fitur, dengan memperbarui tanggal di
          bagian atas halaman ini.
        </p>
      </LegalSection>

      <LegalSection number="7" title="Kontak Pengelola">
        <p>
          Saat ini Artha tidak menyediakan alamat <em>email</em> legal terpisah di dalam repositori
          publik. Pertanyaan, laporan kendala, atau masukan terkait ketentuan layanan dapat
          disampaikan melalui repositori resmi GitHub pengelola di{' '}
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

export function TermsPage() {
  return (
    <LegalPageLayout activeDocument="terms">
      <TermsContent />
    </LegalPageLayout>
  );
}
