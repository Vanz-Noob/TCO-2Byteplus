# TCO to Byteplus - Cloud Cost Calculator

Aplikasi web untuk membandingkan Total Cost of Ownership (TCO) dari AWS, GCP, atau Azure ke Byteplus Cloud. Mendukung perhitungan compute (ECS), disk, OS license, Elastic IP, dan snapshot.

## Tech Stack

| Technology | Version | Kegunaan |
|---|---|---|
| Next.js | 16.2.7 | Framework (App Router) |
| React | 19.2.7 | UI Library |
| TypeScript | 6.0.3 | Type safety |
| Tailwind CSS | 4.3.0 | Styling |
| OpenAI SDK | 6.41.0 | LLM integration (Byteplus Ark / DeepSeek) |

## Struktur Project

```
src/
├── app/
│   ├── api/
│   │   └── parse-config/
│   │       └── route.ts          # API route - LLM parsing via Byteplus Ark
│   ├── globals.css               # Dark theme global styles
│   ├── layout.tsx                # Root layout
│   ├── page.tsx                  # Halaman utama (input + controls)
│   └── TCOResultView.tsx         # Component tabel hasil TCO
├── lib/
│   ├── types.ts                  # TypeScript types & interfaces
│   ├── catalog.ts                # Katalog instance AWS, GCP, Azure (hardcoded)
│   ├── byteplus-catalog.ts       # Katalog instance Byteplus (dari CSV)
│   ├── byteplus-catalog.json     # Data pricing Byteplus (172 instance, multi-region)
│   ├── additional-pricing.ts     # Harga Disk, OS, EIP, Snapshot Byteplus
│   ├── parser.ts                 # Parser teks konfigurasi cloud (regex-based)
│   └── calculator.ts             # Engine kalkulasi TCO & instance matching
└── .env.local                    # Konfigurasi LLM API
```

## Arsitektur & Data Flow

```
User Input (AI/Manual)
        │
        ▼
┌──────────────────┐     ┌──────────────────────┐
│  AI Mode         │────▶│  /api/parse-config    │
│  (Natural Lang)  │     │  (Byteplus Ark LLM)   │
└──────────────────┘     └──────────┬───────────┘
                                   │
┌──────────────────┐               │
│  Manual Mode     │───┐           ▼
│  (Paste Config)  │   │   ┌──────────────────┐
└──────────────────┘   ├──▶│  parser.ts       │
                       │   │  (Regex Parser)  │
                       │   └────────┬─────────┘
                       │            │
                       │            ▼
                       │   ┌──────────────────────────────┐
                       │   │  calculator.ts               │
                       │   │  1. findBestMatch()          │
                       │   │     - Filter by processor    │
                       │   │     - Score by vCPU/RAM      │
                       │   │     - Category preference    │
                       │   │  2. calculateAddOnCosts()    │
                       │   │     - Disk, OS, EIP, Snap   │
                       │   │  3. calculateTCO()           │
                       │   └────────┬─────────────────────┘
                       │            │
                       │            ▼
                       │   ┌──────────────────┐
                       └──▶│  TCOResultView   │
                           │  (Result UI)     │
                           └──────────────────┘
```

## Modul Detail

### 1. `types.ts` - Type Definitions

| Type/Interface | Deskripsi |
|---|---|
| `CloudProvider` | `"aws" \| "gcp" \| "azure"` |
| `VolumeType` | `"ESSD_PL0" \| "ESSD_PL1" \| "ESSD_PL2" \| "ESSD_FlexPL" \| "TSSD_TL0" \| "PTSSD"` |
| `OSType` | `"Linux" \| "Windows" \| "RHEL" \| "SUSE"` |
| `EIPBillingMode` | `"bandwidth" \| "traffic"` |
| `ProcessorPreference` | `"intel" \| "amd" \| "any"` |
| `InstanceSpec` | Spesifikasi instance source (provider, type, vCPU, RAM, harga, OS) |
| `ByteplusMatch` | Instance Byteplus yang di-match (type, vCPU, RAM, harga, processor) |
| `InstanceAddOnConfig` | Konfigurasi add-on per-instance (OS, disk, EIP, snapshot, processor) |
| `DEFAULT_ADDONS` | Default config: Linux OS, EIP ON (traffic 200Mbps), ESSD_PL0 40GiB, processor any |
| `AddOnCosts` | Breakdown biaya add-on (disk, OS, EIP, snapshot) |
| `TCOComparison` | Perbandingan per-instance (source vs Byteplus + add-ons + savings) |
| `TCOResult` | Hasil lengkap TCO (total source, Byteplus, savings, per-instance comparisons) |
| `FollowUpQuestion` | Pertanyaan klarifikasi dari AI (question, options, field) |

### 2. `catalog.ts` - Katalog Instance Source (AWS/GCP/Azure)

Harga **hardcoded** berdasarkan on-demand pricing dari masing-masing provider:

| Provider | Region | Keluarga Instance | Jumlah |
|---|---|---|---|
| AWS | us-east-1 | M6i, M7i, M7a, T3, C6i, C7i, R6i, R7i | ~50 |
| GCP | us-central1 | N2, N2D, E2, C2, C3, N2-Highmem, M1 | ~35 |
| Azure | eastus | Dsv5, Dasv5, B, Fsv2, Esv5, Easv5 | ~35 |

> **Catatan**: Harga source cloud bersifat hardcoded dan tidak real-time. Harga Byteplus berasal dari CSV resmi.

### 3. `byteplus-catalog.ts` + `byteplus-catalog.json` - Katalog Byteplus

Data berasal dari **CSV pricing resmi Byteplus** (`Elastic Compute Service_Pricing-7_9_2026.csv`), diparse menggunakan Python script (`generate_catalog.py`).

- **172 instance unik** dari berbagai keluarga
- **Multi-region pricing**: Jakarta, Johor, Hong Kong, Shanghai, Guangzhou, Beijing
- **Multi-billing**: Post-paid (hourly), Monthly, 1-year, 2-year, 3-year packages
- **Processor**: Intel Sapphire Rapids (`ecs.g3i/c3i/r3i`) dan AMD EPYC Genoa (`ecs.g3a/c3a/r3a`)

Fungsi utama:
- `getAvailableRegions()` - List semua region yang tersedia
- `getPricingForRegion(inst, region)` - Ambil harga untuk region tertentu (fallback ke Jakarta)

### 4. `additional-pricing.ts` - Harga Add-on Byteplus

Berdasarkan dokumentasi resmi Byteplus:

| Komponen | Sumber Data | Detail |
|---|---|---|
| **Volume/Disk** | [Volume billing](https://docs.byteplus.com/en/docs/ecs/Volume-billing) | 6 tipe: ESSD PL0/PL1/PL2, FlexPL, TSSD_TL0, PTSSD |
| **OS/Image** | [Image billing](https://docs.byteplus.com/en/docs/ecs/Imagebilling) | Linux (free), Windows ($32.57/vCPU/mo), RHEL ($10.15/vCPU/mo), SUSE ($50.15/instance/mo) |
| **EIP** | [EIP billing](https://docs.byteplus.com/en/docs/ecs/Elastic-IP-Address-billing) | Pay-by-bandwidth ($7.5/Mbps/mo), Pay-by-traffic |
| **Snapshot** | [Snapshot billing](https://docs.byteplus.com/en/docs/ecs/Snapshot_billing) | $0.000023611/GiB/hour |

Fungsi helper:
- `calculateVolumeCost(type, capacity, billingMode)` - Hitung biaya disk
- `calculateOSCost(osType, vcpu, billingMode)` - Hitung biaya OS license
- `calculateEIPCost(mode, bandwidth, billingMode)` - Hitung biaya EIP
- `calculateSnapshotCost(capacity)` - Hitung biaya snapshot

### 5. `parser.ts` - Parser Konfigurasi Cloud (Manual Mode)

Regex-based parser untuk mengekstrak instance type dari teks konfigurasi:

| Provider | Pattern | Contoh |
|---|---|---|
| AWS | `[a-z]\d[a-z]?.(\d+x)?large` | `m6i.xlarge`, `c6i.2xlarge` |
| GCP | `[a-z]\d-(standard\|highmem\|highcpu)-\d+` | `n2-standard-4`, `c2-standard-8` |
| Azure | `Standard_[A-Z]\d+(s\|ms)?_v\d+` | `Standard_D4s_v5`, `Standard_F8s_v2` |

Auto-detect provider dari keyword: "aws/amazon/ec2" → AWS, "gcp/google" → GCP, "azure/microsoft" → Azure.

### 6. `calculator.ts` - Engine Kalkulasi TCO

#### Instance Matching (`findBestMatch`)

Algoritma scoring untuk mencari instance Byteplus terbaik:

1. **Filter** by processor preference (Intel/AMD/Any)
2. **Skip** instance yang undersized (vCPU/RAM < source)
3. **Score** = harga bulanan + oversize penalty + category penalty
   - Exact match (vCPU & RAM sama): score = harga + category bonus
   - Close/upsized: score = harga + (vcpuDiff × 15) + (memDiff × 3) + category bonus
4. **Category preference**: Instance dari kategori yang sesuai mendapat bonus (penalty 50 untuk kategori berbeda)
5. **Match quality label**: "exact" (sama persis), "close" (sedikit oversize), "upsized" (signifikan oversize)

#### Category Mapping

| Source Category | Byteplus Prefix (Preferred) |
|---|---|
| General Purpose | `ecs.g3i`, `ecs.g3a`, `ecs.g4i`, `ecs.g3il`, `ecs.g3al`, `ecs.g4ie` |
| Compute Optimized | `ecs.c3i`, `ecs.c3a`, `ecs.c4i`, `ecs.c3il`, `ecs.c3al`, `ecs.c4ie` |
| Memory Optimized | `ecs.r3i`, `ecs.r3a`, `ecs.r4i`, `ecs.r3il`, `ecs.r3al`, `ecs.r4ie` |
| Burstable | `ecs.e-c1m1`, `ecs.e-c1m2`, `ecs.t2` |
| Storage Optimized | `ecs.i3s`, `ecs.i4ag`, `ecs.d2c` |

#### Processor Filter

| Preference | Byteplus Prefix |
|---|---|
| Intel | `ecs.g3i`, `ecs.c3i`, `ecs.r3i`, `ecs.g4i`, `ecs.c4i`, `ecs.r4i`, + `il`/`ie` variants |
| AMD | `ecs.g3a`, `ecs.c3a`, `ecs.r3a`, + `al` variants |
| Any | No filter (pilih termurah) |

#### Per-Instance Add-ons (`buildInstanceAddOn`)

Merges global default config dengan per-instance OS. Setiap instance bisa punya OS berbeda (misal: 3 Linux + 2 Windows).

### 7. `/api/parse-config/route.ts` - LLM API Route

Menggunakan **Byteplus Ark API** (OpenAI SDK compatible) dengan model **DeepSeek**:

```
Base URL: https://ark.ap-southeast.bytepluses.com/api/v3
Model: deepseek-v4-pro-260425
Temperature: 0.1 (low, untuk output konsisten)
```

#### LLM Response Format

```json
{
  "provider": "aws" | "gcp" | "azure",
  "instances": [
    {
      "instanceType": "m6i.xlarge",
      "count": 2,
      "category": "General Purpose",
      "os": "Linux"
    }
  ],
  "addOns": {
    "processorPreference": "any",
    "systemDiskType": "ESSD_PL0",
    "systemDiskSizeGB": 40,
    "dataDiskCount": 0,
    "dataDiskSizeGB": 0,
    "snapshotEnabled": false,
    "snapshotSizeGB": 0
  },
  "needsFollowUp": false,
  "followUpQuestions": [],
  "explanation": "User wants 2 AWS m6i.xlarge instances with Linux"
}
```

#### Follow-up Question Logic

AI akan bertanya jika ada ambiguitas yang signifikan mempengaruhi harga:
- User sebut "5 VM, 3 linux dan 2 windows" tapi tidak spesifik instance mana yang Windows
- User tidak sebutkan cloud provider
- User sebut Windows tapi tidak jelas instance mana

AI **tidak** bertanya tentang hal yang punya default sensical:
- Disk size (default 40GiB)
- EIP (default ON, 200Mbps traffic)
- Processor (default Any)

## Default Configuration

| Parameter | Default | Notes |
|---|---|---|
| OS | Linux (free) | Ubuntu/veLinux/CentOS - tidak ada biaya license |
| Processor | Any | Pilih termurah antara Intel/AMD |
| System Disk | ESSD PL0, 40 GiB | Entry-level SSD |
| Data Disk | None | User bisa tambah |
| EIP | ON, Pay-by-traffic, 200 Mbps | 1 EIP per ECS instance |
| Snapshot | OFF | User bisa enable |
| Region | Asia Pacific (Jakarta) | Bisa dipilih dari 6+ region |

## Environment Variables

```env
# .env.local
ARK_BASE_URL=https://ark.ap-southeast.bytepluses.com/api/v3
ARK_API_KEY=<your-api-key>
ARK_MODEL=deepseek-v4-pro-260425
```

## Scripts

```bash
npm run dev    # Development server (port 3000)
npm run build  # Production build
npm run start  # Production server
```

## Limitasi & Catatan

1. **Harga source cloud (AWS/GCP/Azure) bersifat hardcoded** - tidak real-time, hanya 1 region per provider
2. **Harga Byteplus berasal dari CSV resmi** (9 Juli 2026) - bisa outdated
3. **EIP pay-by-traffic** menggunakan estimasi bandwidth-based karena biaya aktual tergantung traffic real
4. **OS license pricing** bervariasi per region - harga yang digunakan berdasarkan dokumentasi Byteplus
5. **Snapshot pricing** hanya mendukung pay-as-you-go (sesuai docs Byteplus)
6. **LLM response** bisa inconsistent - temperature diset rendah (0.1) untuk konsistensi
