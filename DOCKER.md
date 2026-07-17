# Docker Containerization — TCO to Byteplus

Panduan lengkap untuk membangun, menjalankan, dan memverifikasi aplikasi TCO to Byteplus di Docker.

## Prasyarat

- **Docker** 24.0+ ([install](https://docs.docker.com/get-docker/))
- **Docker Compose** v2+ (sudah termasuk di Docker Desktop)

## Arsitektur Docker

Aplikasi ini menggunakan **multi-stage build** untuk meminimalkan ukuran image:

| Stage | Base Image | Tujuan |
|-------|-----------|--------|
| `deps` | `node:22-alpine` | Install dependencies (npm ci) |
| `builder` | `node:22-alpine` | Build Next.js (standalone output) |
| `runner` | `node:22-alpine` | Image production minimal (~150MB) |

**Praktik keamanan yang diterapkan:**
- Image dasar resmi `node:22-alpine` (Node.js 22 LTS)
- Aplikasi berjalan sebagai user non-root (`nextjs`, UID 1001)
- Tidak ada file `.env` yang dimasukkan ke image
- `standalone` output — tidak perlu `node_modules` di production
- Healthcheck otomatis untuk monitoring

## Variabel Lingkungan

Salin `.env.docker.example` ke `.env` dan isi nilai Anda:

```bash
cp .env.docker.example .env
```

| Variable | Wajib | Default | Deskripsi |
|----------|-------|---------|-----------|
| `ARK_BASE_URL` | Ya | `https://ark.ap-southeast.bytepluses.com/api/v3` | Endpoint Byteplus Ark LLM |
| `ARK_API_KEY` | **Ya** | — | API key Byteplus Ark |
| `ARK_MODEL` | Tidak | `deepseek-v4-pro-260425` | Model LLM yang digunakan |
| `HOST_PORT` | Tidak | `3000` | Port di host machine |

## Langkah 1: Build Image

### Opsi A: Menggunakan Docker Compose (Direkomendasikan)

```bash
# Buat file .env dari template
cp .env.docker.example .env
# Edit .env, isi ARK_API_KEY
nano .env

# Build dan jalankan
docker compose up --build -d
```

### Opsi B: Menggunakan Docker CLI

```bash
# Build image
docker build -t tco-2byteplus:latest .

# Jalankan container
docker run -d \
  --name tco-2byteplus \
  -p 3000:3000 \
  -e ARK_API_KEY="your-api-key-here" \
  -e ARK_BASE_URL="https://ark.ap-southeast.bytepluses.com/api/v3" \
  -e ARK_MODEL="deepseek-v4-pro-260425" \
  tco-2byteplus:latest
```

## Langkah 2: Verifikasi Aplikasi

### Cek status container

```bash
# Cek apakah container berjalan
docker ps

# Cek logs
docker logs tco-2byteplus

# Cek healthcheck
docker inspect --format='{{.State.Health.Status}}' tco-2byteplus
```

### Akses aplikasi

Buka browser ke: **http://localhost:3000**

### Test fungsionalitas

```bash
# Test halaman utama
curl -s http://localhost:3000/ | head -20

# Test API endpoint (LLM parsing)
curl -s -X POST http://localhost:3000/api/parse-config \
  -H "Content-Type: application/json" \
  -d '{"message": "saya butuh 2 VM 4 vCPU 16GB RAM Linux"}' | head -20

# Test akses template Excel (public asset)
curl -sI http://localhost:3000/BOM-Template%20V2.xlsx | head -5
```

### Verifikasi fitur BOM

1. Buka http://localhost:3000 di browser
2. Pilih mode **BOM** → tab **ECS (VM)**
3. Tambahkan beberapa instance Byteplus
4. Klik **Generate BOM**
5. Klik **Export Excel** — file `.xlsx` harus terdownload

## Langkah 3: Manajemen Container

### Stop & start

```bash
# Stop
docker compose down
# atau
docker stop tco-2byteplus

# Start ulang
docker compose up -d
# atau
docker start tco-2byteplus
```

### Rebuild setelah kode berubah

```bash
docker compose up --build -d
```

### Melihat logs real-time

```bash
docker logs -f tco-2byteplus
```

### Masuk ke container (debugging)

```bash
docker exec -it tco-2byteplus sh
```

## Troubleshooting

### Port 3000 sudah digunakan

Ubah `HOST_PORT` di `.env`:

```env
HOST_PORT=3001
```

Lalu akses di http://localhost:3001

### Build gagal: npm ci error

Pastikan `package-lock.json` ada dan sinkron:

```bash
npm install
docker compose up --build
```

### API LLM tidak berfungsi

Periksa apakah `ARK_API_KEY` sudah diisi:

```bash
docker exec tco-2byteplus printenv ARK_API_KEY
```

### File Excel template tidak ditemukan

Pastikan file `public/BOM-Template V2.xlsx` ada dan tidak ter-exclude di `.dockerignore`.

```bash
docker exec tco-2byteplus ls -la public/
```

## Struktur File Docker

```
TCO-2Byteplus/
├── Dockerfile              # Multi-stage build (deps → builder → runner)
├── .dockerignore           # Exclude node_modules, .env, .next, dll
├── docker-compose.yml      # Orchestration + env vars
├── .env.docker.example     # Template env vars untuk Docker
├── next.config.ts          # output: "standalone" untuk image minimal
└── public/                 # Static assets (BOM template xlsx)
    └── BOM-Template V2.xlsx
```
