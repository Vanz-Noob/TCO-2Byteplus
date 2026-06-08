# Panduan Menjalankan Aplikasi TCO to Byteplus

## Prasyarat

| Software | Versi Minimum |
|---|---|
| Node.js | 18.x atau lebih baru |
| npm | 9.x atau lebih baru |

Cek versi yang terinstall:
```bash
node --version
npm --version
```

## Langkah 1: Clone / Download Project

```bash
cd /path/ke/folder/anda
# Jika dari git:
git clone <repo-url> TCO-2Byteplus
cd TCO-2Byteplus
```

## Langkah 2: Install Dependencies

```bash
npm install
```

Ini akan menginstall semua package yang dibutuhkan:
- `next`, `react`, `react-dom` - Framework & UI
- `openai` - LLM SDK (untuk fitur AI Assist)
- `tailwindcss`, `postcss` - Styling
- `typescript` - Type checking

## Langkah 3: Konfigurasi Environment Variables

Buat file `.env.local` di root project:

```bash
# Byteplus Ark LLM Configuration (OpenAI SDK Compatible)
ARK_BASE_URL=https://ark.ap-southeast.bytepluses.com/api/v3
ARK_API_KEY=<your-api-key-here>
ARK_MODEL=deepseek-v4-pro-260425
```

> **Penting**: Fitur **AI Assist** memerlukan API key yang valid. Tanpa API key, hanya mode **Manual** yang bisa digunakan.

### Mendapatkan API Key Byteplus Ark

1. Buka [Byteplus Ark Console](https://console.byteplus.com/ark)
2. Buat endpoint dengan model DeepSeek
3. Salin API key dan endpoint URL
4. Masukkan ke `.env.local`

## Langkah 4: Jalankan Development Server

```bash
npm run dev
```

Aplikasi akan berjalan di:
- **Local**: http://localhost:3000
- Jika port 3000 sudah dipakai, Next.js otomatis pilih port lain (contoh: 3001)

Buka browser dan akses URL yang ditampilkan di terminal.

## Langkah 5: Menggunakan Aplikasi

### Mode AI Assist (Default)

1. Ketik deskripsi kebutuhan cloud dalam bahasa natural
   - Contoh: "Saya punya 3 server AWS m6i.xlarge dan 2 server c6i.2xlarge"
   - Contoh: "Kami butuh 5 VM di Azure, 3 Linux dan 2 Windows, 8 vCPU 32GB RAM"
2. Jika AI perlu klarifikasi, panel kuning akan muncul dengan pertanyaan dan pilihan jawaban
3. Pilih jawaban dan klik "Lanjutkan dengan jawaban ini"
4. Hasil TCO akan ditampilkan

### Mode Manual

1. Klik tombol **Manual** di toggle input mode
2. Paste konfigurasi cloud (atau klik contoh AWS/GCP/Azure)
3. Format yang didukung:
   ```
   AWS EC2 Configuration:
   - 2x m6i.xlarge
   - 1x c6i.2xlarge
   ```
4. Klik **Hitung TCO**

### Konfigurasi Tambahan

Klik panel **"Konfigurasi Tambahan"** untuk mengatur:

| Setting | Default | Opsi |
|---|---|---|
| OS | Linux (free) | Linux, Windows, RHEL, SUSE |
| Processor | Any (termurah) | Any, Intel (Sapphire Rapids), AMD (EPYC Genoa) |
| System Disk | ESSD PL0, 40 GiB | ESSD PL0/PL1/PL2, FlexPL, TSSD_TL0, PTSSD |
| Data Disk | Tidak ada | Pilih tipe, jumlah, dan ukuran |
| EIP | ON, Pay-by-traffic, 200 Mbps | ON/OFF, bandwidth/traffic, bandwidth size |
| Snapshot | OFF | ON/OFF, total size |
| Region | Asia Pacific (Jakarta) | Jakarta, Johor, Hong Kong, Shanghai, dll |

## Build Production

Untuk deployment production:

```bash
# Build
npm run build

# Jalankan production server
npm run start
```

Production server berjalan di http://localhost:3000 secara default.

## Update Data Pricing Byteplus

Jika ada file CSV pricing Byteplus baru:

1. Letakkan CSV baru di root project
2. Update script `generate_catalog.py` (jika format CSV berubah)
3. Jalankan script untuk generate `src/lib/byteplus-catalog.json`:
   ```bash
   python3 generate_catalog.py
   ```
4. Restart development server

## Troubleshooting

### Port sudah dipakai
```bash
# Cek proses di port 3000
lsof -i :3000

# Kill proses
kill <PID>
```

### AI Assist error "Gagal terhubung ke AI service"
- Cek koneksi internet
- Pastikan `ARK_API_KEY` di `.env.local` valid
- Restart development server setelah mengubah `.env.local`

### AI Assist error "AI tidak dapat mengidentifikasi konfigurasi cloud"
- Coba sebutkan cloud provider (AWS/GCP/Azure) secara eksplisit
- Sebutkan instance type atau spesifikasi (vCPU, RAM) yang jelas
- Contoh prompt yang baik: "Saya butuh 3 VM AWS m6i.xlarge dengan Linux"

### Instance type tidak ditemukan
- Pastikan nama instance type sesuai dengan katalog
- AWS: m6i.xlarge, c6i.2xlarge, r6i.xlarge, dll
- GCP: n2-standard-4, c2-standard-8, n2-highmem-4, dll
- Azure: Standard_D4s_v5, Standard_F8s_v2, Standard_E4s_v5, dll
