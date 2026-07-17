# TCO to Byteplus — Cloud Cost Calculator & BOM Generator

Aplikasi web untuk membandingkan Total Cost of Ownership (TCO) dari AWS, GCP, atau Azure ke Byteplus Cloud, lengkap dengan generator Bill of Materials (BOM) dan ekspor Excel.

## Fitur Utama

- **3 Mode Input**: AI Assist, Manual, dan BOM (langsung pilih instance Byteplus)
- **BOM Generator**: ECS (VM), VKE (Kubernetes/Container), RDS (Database)
- **Ekspor Excel**: Menggunakan template `BOM-Template V2.xlsx` dengan 4 tabel kategori
- **Multi-region**: Asia Pacific (Jakarta), Johor, Hong Kong, Beijing, dll
- **Add-on lengkap**: Disk (EBS), EIP, Snapshot, Object Storage (TOS)
- **KURS editable**: Konversi USD ke IDR real-time

## Prasyarat

| Software | Versi Minimum |
|---|---|
| Node.js | 18.x atau lebih baru |
| npm | 9.x atau lebih baru |
| Docker (opsional) | 24.0+ |

Cek versi yang terinstall:
```bash
node --version
npm --version
```

## Quick Start

### Opsi A: Development (Node.js)

```bash
# 1. Install dependencies
npm install

# 2. Konfigurasi environment variables
cp .env.docker.example .env
# Edit .env, isi ARK_API_KEY
nano .env

# 3. Jalankan development server
npm run dev
```

Aplikasi berjalan di http://localhost:3000

### Opsi B: Docker (Rekomendasikan untuk Production)

```bash
# 1. Konfigurasi environment variables
cp .env.docker.example .env
# Edit .env, isi ARK_API_KEY
nano .env

# 2. Build & jalankan container
docker compose up --build -d
```

Aplikasi berjalan di http://localhost:3000

> Untuk panduan Docker lengkap, lihat [DOCKER.md](DOCKER.md).

## Konfigurasi Environment Variables

Buat file `.env` di root project (sudah ada template di `.env.docker.example`):

```bash
# Byteplus Ark LLM Configuration (OpenAI SDK Compatible)
ARK_BASE_URL=https://ark.ap-southeast.bytepluses.com/api/v3
ARK_API_KEY=<your-api-key-here>
ARK_MODEL=deepseek-v4-flash-260425

# Docker host port (default: 3000)
HOST_PORT=3000
```

### Mendapatkan API Key Byteplus Ark

1. Buka [Byteplus Ark Console](https://console.byteplus.com/ark)
2. Buat endpoint dengan model DeepSeek
3. Salin API key dan endpoint URL
4. Masukkan ke `.env`

> **Penting**: Fitur **AI Assist** memerlukan API key yang valid. Tanpa API key, hanya mode **Manual** dan **BOM** yang bisa digunakan.

## Menggunakan Aplikasi

Aplikasi memiliki 3 mode input yang dapat dipilih via toggle di bagian atas:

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

### Mode BOM (Bill of Materials)

Mode BOM memiliki 3 sub-mode yang dapat dikombinasikan:

#### Sub-mode ECS (VM)
- Pilih instance Byteplus langsung dari katalog
- Atur billing type: PAYG atau Subscription
- Set qty, OS, dan add-on per instance
- AI Analyze: deskripsikan kebutuhan dalam bahasa natural

#### Sub-mode VKE (Kubernetes/Container)
- **VCI (Serverless)**: Pilih workload (family, vCPU, memory, replicas, running hours)
- **ECS Nodes**: Pilih ECS instance sebagai worker nodes
- Infra add-ons: NAT Gateway, CLB, EIP, Container Registry, EBS, TLS, FileNAS, VMP

#### Sub-mode RDS (Database)
- Engine: MySQL, PostgreSQL, SQL Server, Redis
- Billing: Pay-as-you-go atau Subscription
- Konfigurasi: spec, node count, storage, Redis sharding

### Generate BOM & Ekspor Excel

1. Pilih minimal 1 resource (ECS, VKE, atau RDS)
2. Klik **Generate BOM**
3. Hasil BOM menampilkan 4 tabel:
   - Tabel 1: Elastic Compute Services (ECS)
   - Tabel 2: Kubernetes / VKE
   - Tabel 3: Databases (MongoDB/RDS)
   - Tabel 4: Others (Infrastructure Services — EIP, Snapshot, VKE infra addons)
4. Set nilai KURS (default: 17.000 IDR/USD)
5. Klik **Export Excel** — file `.xlsx` terdownload dengan format template

### Konfigurasi Tambahan

Klik panel **"Konfigurasi Tambahan"** untuk mengatur:

| Setting | Default | Opsi |
|---|---|---|
| OS | Linux (free) | Linux, Windows, RHEL, SUSE |
| Processor | Any (termurah) | Any, Intel (Sapphire Rapids), AMD (EPYC Genoa) |
| System Disk | ESSD PL0, 40 GiB | ESSD PL0/PL1/PL2, FlexPL, TSSD_TL0 |
| Data Disk | Tidak ada | Pilih tipe, jumlah, dan ukuran |
| EIP | OFF | ON/OFF, Pay-by-traffic/bandwidth, bandwidth size |
| Snapshot | OFF | ON/OFF, total size |
| Object Storage (TOS) | OFF | ON/OFF, storage class, capacity, egress |
| Region | Asia Pacific (Jakarta) | Jakarta, Johor, Hong Kong, Shanghai, dll |

## Build Production

### Node.js

```bash
# Build
npm run build

# Jalankan production server
npm run start
```

Production server berjalan di http://localhost:3000 secara default.

### Docker

```bash
# Build image
docker build -t tco-2byteplus:latest .

# Jalankan container
docker run -d \
  --name tco-2byteplus \
  -p 3000:3000 \
  --env-file .env \
  tco-2byteplus:latest
```

Atau menggunakan Docker Compose:

```bash
docker compose up --build -d
```

> Panduan Docker lengkap: [DOCKER.md](DOCKER.md)

## Struktur Project

```
TCO-2Byteplus/
├── src/
│   ├── app/
│   │   ├── api/parse-config/route.ts   # LLM endpoint (Byteplus Ark)
│   │   ├── ByteplusBOM.tsx            # BOM view + Excel/CSV export
│   │   ├── TCOResultView.tsx          # TCO comparison view
│   │   ├── layout.tsx                 # Root layout
│   │   ├── page.tsx                   # Main UI (3 input modes)
│   │   └── globals.css                # Global styles
│   └── lib/
│       ├── types.ts                   # TypeScript type definitions
│       ├── calculator.ts             # TCO/BOM/VKE/RDS calculation logic
│       ├── parser.ts                  # Cloud config text parser (manual mode)
│       ├── catalog.ts                 # AWS/GCP/Azure instance catalogs
│       ├── byteplus-catalog.ts        # Byteplus ECS catalog (multi-region)
│       ├── byteplus-catalog.json      # Byteplus pricing data
│       ├── additional-pricing.ts      # Disk, OS, EIP, TOS, VCI, RDS pricing
│       └── excel-export.ts            # Excel export logic (template-based)
├── public/
│   └── BOM-Template V2.xlsx           # Excel template for BOM export
├── Dockerfile                          # Multi-stage Docker build
├── docker-compose.yml                 # Docker orchestration
├── .dockerignore                       # Docker build exclusions
├── .env.docker.example                 # Environment variable template
├── DOCKER.md                           # Docker documentation
├── next.config.ts                      # Next.js config (standalone output)
└── package.json
```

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

# Atau ubah port via .env
echo "HOST_PORT=3001" >> .env
```

### AI Assist error "Gagal terhubung ke AI service"
- Cek koneksi internet
- Pastikan `ARK_API_KEY` di `.env` valid
- Restart development server setelah mengubah `.env`

### AI Assist error "AI tidak dapat mengidentifikasi konfigurasi cloud"
- Coba sebutkan cloud provider (AWS/GCP/Azure) secara eksplisit
- Sebutkan instance type atau spesifikasi (vCPU, RAM) yang jelas
- Contoh prompt yang baik: "Saya butuh 3 VM AWS m6i.xlarge dengan Linux"

### Instance type tidak ditemukan
- Pastikan nama instance type sesuai dengan katalog
- AWS: m6i.xlarge, c6i.2xlarge, r6i.xlarge, dll
- GCP: n2-standard-4, c2-standard-8, n2-highmem-4, dll
- Azure: Standard_D4s_v5, Standard_F8s_v2, Standard_E4s_v5, dll

### Excel export gagal
- Pastikan file `public/BOM-Template V2.xlsx` ada dan tidak rusak
- Cek nilai KURS (harus antara 100-100.000)
- Buka Developer Tools (F12) untuk melihat error detail di console

### Docker: build gagal
```bash
# Pastikan .env ada dan terisi
cat .env

# Rebuild dari awal (tanpa cache)
docker compose build --no-cache
docker compose up -d
```

> Panduan troubleshooting Docker lengkap: [DOCKER.md](DOCKER.md)
