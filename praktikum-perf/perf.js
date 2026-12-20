//
// ==========================================================================
// 1. IMPORT MODUL k6
// ==========================================================================

// Mengimpor modul 'http' untuk mengirim request HTTP (GET, POST, dll.)
import http from 'k6/http';

// Mengimpor 'check' (validasi respons/assertion) dan 'sleep' (jeda antar aksi/think time)
import { check, sleep } from 'k6';

//
// ==========================================================================
// 2. KONFIGURASI ENVIRONMENT VARIABEL (ENVIRONMENT VARIABLES)
// ==========================================================================

// Mengambil alamat server dari parameter CLI (-e BASE_URL=...),
// default ke localhost:8200 (disesuaikan dengan port backend)
const BASE = __ENV.BASE_URL || 'http://127.0.0.1:8200';

// Mengambil jumlah pengguna virtual maksimal (-e VU_MAKS=...),
// default 32 pengguna
const VU_MAKS = Number(__ENV.VU_MAKS || 32);

//
// ==========================================================================
// 3. PENGATURAN SKENARIO BEBAN & BATAS KELULUSAN (OPTIONS)
// ==========================================================================
export const options = {
  // 'stages' mengatur pola naik-turunnya jumlah pengguna virtual
  // (Virtual Users / VU)
  stages: [
    { duration: '10s', target: VU_MAKS }, // Ramp-up: naik bertahap dari 0 ke VU_MAKS dalam 10 detik
    { duration: '60s', target: VU_MAKS }, // Sustain: mempertahankan beban puncak selama 60 detik
    { duration: '5s', target: 0 },        // Ramp-down: menurunkan pengguna kembali ke 0 dalam 5 detik
  ],

  // 'thresholds' adalah kriteria kelulusan (SLO). Jika dilanggar,
  // k6 memberi tanda silang (x) dan mengembalikan exit code bukan nol (99)
  // untuk menggagalkan pipeline CI/CD.
  thresholds: {
    // Tingkat kegagalan HTTP (status 4xx/5xx) seluruh request harus di bawah 1% (0.01)
    http_req_failed: ['rate<0.01'],

    // Waktu respons persentil ke-95 (p95) untuk masing-masing endpoint yang diberi tag:
    'http_req_duration{name:daftar}': ['p(95)<200'], // GET daftar produk harus < 200 ms
    'http_req_duration{name:detail}': ['p(95)<200'], // GET detail produk harus < 200 ms
    'http_req_duration{name:pesanan}': ['p(95)<500'], // POST pesanan harus < 500 ms
  },
};

//
// ==========================================================================
// 4. ALUR PERILAKU PENGGUNA VIRTUAL (DEFAULT FUNCTION)
// ==========================================================================

// Fungsi ini dijalankan berulang-ulang (iterasi) oleh setiap VU selama durasi pengujian.
export default function () {
  // --- LANGKAH 1: Membuka Katalog Daftar Produk ---
  // Parameter { tags: { name: 'daftar' } } mengelompokkan metrik endpoint ini di laporan akhir
  const daftar = http.get(`${BASE}/api/produk`, { tags: { name: 'daftar' } });

  // Memastikan server merespons dengan status HTTP 200 OK
  check(daftar, { 'daftar produk 200': (r) => r.status === 200 });

  // Think time: simulasi jeda pengguna membaca daftar produk (acak antara 0.5 s/d 1.5 detik)
  sleep(Math.random() + 0.5);

  // --- LANGKAH 2: Melihat Detail Salah Satu Produk ---
  // Memilih ID produk secara acak dari angka 1 sampai 5
  const id = Math.floor(Math.random() * 5) + 1;

  // Mengirim request GET ke endpoint detail produk berdasarkan ID acak
  const detail = http.get(`${BASE}/api/produk/${id}`, { tags: { name: 'detail' } });

  check(detail, { 'detail produk 200': (r) => r.status === 200 });

  // Think time: simulasi jeda pengguna membaca detail produk (0.5 s/d 1.5 detik)
  sleep(Math.random() + 0.5);

  // --- LANGKAH 3: Membuat Pesanan Baru (Transaksi Tulis ke DB) ---
  // Mengirim request POST dengan body JSON dan header Content-Type yang sesuai
  const pesanan = http.post(
    `${BASE}/api/pesanan`,
    JSON.stringify({ produkId: id, jumlah: 1 }),
    { headers: { 'Content-Type': 'application/json' }, tags: { name: 'pesanan' } }
  );

  // Memastikan pesanan berhasil dibuat dengan status HTTP 201 Created
  check(pesanan, { 'pesanan 201': (r) => r.status === 201 });

  // Think time sebelum pengguna memulai iterasi belanja berikutnya (0.5 s/d 1.5 detik)
  sleep(Math.random() + 0.5);
}
