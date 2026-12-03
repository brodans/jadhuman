# Automasi JADHUMAN (Presensi & Produktivitas)

Fitur automasi multi-akun untuk JADHUMAN, berjalan di **Vercel** (UI/API) dan dieksekusi terjadwal oleh **GitHub Actions cron**.

## Komponen

- **UI**: `src/pages/Automasi.tsx` (menu Automasi)
- **Store client (Firestore)**: `src/lib/automation.ts`
- **Runner cron (Node/tsx)**: `scripts/automation-runner.ts`
- **Core runner**: `api/_lib/automation-core.ts`
- **Endpoint manual (opsional)**: `api/automation/run.ts`
- **Workflow**: `.github/workflows/automation-cron.yml`

## Koleksi Firestore

- `automation_accounts` - akun pegawai/config perangkat
- `automation_presets` - preset presensi/produktifitas
- `automation_locations` - pool lokasi
- `automation_stock_photos` - foto stok (JPEG kecil/base64)
- `automation_logs` - log eksekusi
- `automation_runtime` - dedup/status harian per preset
- `automation_meta/global` - status scheduler & ringkasan run terakhir

## Setup GitHub Actions (wajib untuk cron otomatis)

1. Push repo ke GitHub.
2. Buka **Settings > Secrets and variables > Actions**.
3. Tambahkan salah satu konfigurasi Firebase Admin:
   - **Disarankan**: `FIREBASE_SERVICE_ACCOUNT` = isi JSON service account Firebase (string JSON utuh atau base64 JSON).
   - **Alternatif**: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`.
4. (Opsional) Tambahkan `CRON_SECRET` jika ingin memproteksi endpoint `/api/automation/run`.
5. Buka tab **Actions** dan pastikan workflow `JADHUMAN Automation Cron` aktif.
6. Workflow berjalan tiap 5 menit dan bisa dijalankan manual lewat **Run workflow** (`dry_run`, `force`).

## Setup Vercel (opsional untuk Run Now endpoint)

Jika ingin tombol **Run Now** di UI memanggil `/api/automation/run`, set env di Vercel:

- `FIREBASE_SERVICE_ACCOUNT` (atau 3 var alternatif)
- `CRON_SECRET` (disarankan)

UI Run Now akan mengirim `Authorization: Bearer <CRON_SECRET>`.

## Cara Pakai

1. Buka menu **Automasi**.
2. Tambah **Akun Automasi** (pilih pegawai, pastikan ID Pegawai/NIP/device/koordinat/kode terisi).
3. Upload **Foto Stok** (untuk preset presensi).
4. Tambah **Lokasi** (opsional, pool acak).
5. Buat **Preset Presensi** (datang/pulang/custom) atau **Preset Produktivitas** (mulai tupoksi/non-tupoksi).
6. Pada preset presensi, Anda bisa menambah **1–3 Auto Produktivitas Setelah Presensi** (tupoksi/non-tupoksi) yang langsung dijalankan otomatis setelah presensi sukses.
7. Gunakan **Salin dari Akun** untuk menarik foto/konfigurasi produktivitas dari akun sumber dan menerapkannya ke akun aktif lain.
8. Pastikan **Scheduler Global** aktif.

## Catatan Perilaku

- Waktu dievaluasi dalam **WIB**.
- Eksekusi memakai waktu acak deterministik dalam jendela jam preset (konsisten per hari/preset).
- Dedup harian mencegah eksekusi ganda sukses pada preset yang sama.
- Presensi gagal dapat dicoba lagi pada cron berikutnya selama masih dalam jendela waktu.
- Runner melakukan retensi log best-effort (hapus >30 hari atau sisakan 500 terbaru).

## Keamanan & Firestore Rules

Project ini memakai Firebase client SDK di UI. Pastikan Firestore Rules Anda mengizinkan akses yang sesuai untuk koleksi `automation_*`. Firebase Admin (service account) yang dipakai GitHub Actions/Vercel endpoint **bypass rules**.

Contoh *template* rules (sesuaikan dengan model auth project Anda, jangan langsung copy jika rules Anda sudah ketat):

```rules
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // ...rules existing Anda...

    match /automation_accounts/{docId} { allow read, write: if true; }
    match /automation_presets/{docId} { allow read, write: if true; }
    match /automation_locations/{docId} { allow read, write: if true; }
    match /automation_stock_photos/{docId} { allow read, write: if true; }
    match /automation_logs/{docId} { allow read, write: if true; }
    match /automation_runtime/{docId} { allow read, write: if true; }
    match /automation_meta/{docId} { allow read, write: if true; }
  }
}
```

> Penting: ganti `if true` dengan aturan auth/role yang sesuai sistem JADHUMAN Anda.

## Troubleshooting

- **Workflow tidak jalan**: cek Actions aktif, secrets terisi, dan branch default. GitHub dapat menonaktifkan scheduled workflow pada repo yang tidak aktif >60 hari; aktifkan kembali di tab Actions.
- **Run Now 401**: `CRON_SECRET` salah/tidak dikirim.
- **Preset tidak tereksekusi**: cek scheduler global, akun aktif, preset aktif, hari aktif, jendela jam, foto stok (presensi), dan log.
- **Error Firebase Admin**: pastikan `FIREBASE_SERVICE_ACCOUNT` valid dan memiliki akses project Firestore.
