import { InstanceSpec, CloudProvider } from "./types";

// AWS EC2 instance catalog (prices in USD, us-east-1 on-demand)
export const awsCatalog: InstanceSpec[] = [
  // General Purpose - M6i (Intel)
  { provider: "aws", instanceType: "m6i.large", vcpu: 2, memoryGB: 8, pricePerHour: 0.096, pricePerMonth: 69.12, category: "General Purpose" },
  { provider: "aws", instanceType: "m6i.xlarge", vcpu: 4, memoryGB: 16, pricePerHour: 0.192, pricePerMonth: 138.24, category: "General Purpose" },
  { provider: "aws", instanceType: "m6i.2xlarge", vcpu: 8, memoryGB: 32, pricePerHour: 0.384, pricePerMonth: 276.48, category: "General Purpose" },
  { provider: "aws", instanceType: "m6i.4xlarge", vcpu: 16, memoryGB: 64, pricePerHour: 0.768, pricePerMonth: 552.96, category: "General Purpose" },
  { provider: "aws", instanceType: "m6i.8xlarge", vcpu: 32, memoryGB: 128, pricePerHour: 1.536, pricePerMonth: 1105.92, category: "General Purpose" },
  { provider: "aws", instanceType: "m6i.12xlarge", vcpu: 48, memoryGB: 192, pricePerHour: 2.304, pricePerMonth: 1658.88, category: "General Purpose" },
  { provider: "aws", instanceType: "m6i.16xlarge", vcpu: 64, memoryGB: 256, pricePerHour: 3.072, pricePerMonth: 2211.84, category: "General Purpose" },
  { provider: "aws", instanceType: "m6i.24xlarge", vcpu: 96, memoryGB: 384, pricePerHour: 4.608, pricePerMonth: 3317.76, category: "General Purpose" },
  // General Purpose - M7i (Intel 4th Gen)
  { provider: "aws", instanceType: "m7i.large", vcpu: 2, memoryGB: 8, pricePerHour: 0.100, pricePerMonth: 72.00, category: "General Purpose" },
  { provider: "aws", instanceType: "m7i.xlarge", vcpu: 4, memoryGB: 16, pricePerHour: 0.201, pricePerMonth: 144.72, category: "General Purpose" },
  { provider: "aws", instanceType: "m7i.2xlarge", vcpu: 8, memoryGB: 32, pricePerHour: 0.401, pricePerMonth: 288.72, category: "General Purpose" },
  { provider: "aws", instanceType: "m7i.4xlarge", vcpu: 16, memoryGB: 64, pricePerHour: 0.803, pricePerMonth: 578.16, category: "General Purpose" },
  { provider: "aws", instanceType: "m7i.8xlarge", vcpu: 32, memoryGB: 128, pricePerHour: 1.606, pricePerMonth: 1156.32, category: "General Purpose" },
  // General Purpose - M7a (AMD EPYC)
  { provider: "aws", instanceType: "m7a.large", vcpu: 2, memoryGB: 8, pricePerHour: 0.0865, pricePerMonth: 62.28, category: "General Purpose" },
  { provider: "aws", instanceType: "m7a.xlarge", vcpu: 4, memoryGB: 16, pricePerHour: 0.173, pricePerMonth: 124.56, category: "General Purpose" },
  { provider: "aws", instanceType: "m7a.2xlarge", vcpu: 8, memoryGB: 32, pricePerHour: 0.346, pricePerMonth: 249.12, category: "General Purpose" },
  { provider: "aws", instanceType: "m7a.4xlarge", vcpu: 16, memoryGB: 64, pricePerHour: 0.692, pricePerMonth: 498.24, category: "General Purpose" },
  { provider: "aws", instanceType: "m7a.8xlarge", vcpu: 32, memoryGB: 128, pricePerHour: 1.384, pricePerMonth: 996.48, category: "General Purpose" },
  // Burstable - T3
  { provider: "aws", instanceType: "t3.medium", vcpu: 2, memoryGB: 4, pricePerHour: 0.0416, pricePerMonth: 29.95, category: "Burstable" },
  { provider: "aws", instanceType: "t3.large", vcpu: 2, memoryGB: 8, pricePerHour: 0.0832, pricePerMonth: 59.90, category: "Burstable" },
  { provider: "aws", instanceType: "t3.xlarge", vcpu: 4, memoryGB: 16, pricePerHour: 0.1664, pricePerMonth: 119.81, category: "Burstable" },
  { provider: "aws", instanceType: "t3.2xlarge", vcpu: 8, memoryGB: 32, pricePerHour: 0.3328, pricePerMonth: 239.62, category: "Burstable" },
  // Compute Optimized - C6i
  { provider: "aws", instanceType: "c6i.large", vcpu: 2, memoryGB: 4, pricePerHour: 0.085, pricePerMonth: 61.20, category: "Compute Optimized" },
  { provider: "aws", instanceType: "c6i.xlarge", vcpu: 4, memoryGB: 8, pricePerHour: 0.170, pricePerMonth: 122.40, category: "Compute Optimized" },
  { provider: "aws", instanceType: "c6i.2xlarge", vcpu: 8, memoryGB: 16, pricePerHour: 0.340, pricePerMonth: 244.80, category: "Compute Optimized" },
  { provider: "aws", instanceType: "c6i.4xlarge", vcpu: 16, memoryGB: 32, pricePerHour: 0.680, pricePerMonth: 489.60, category: "Compute Optimized" },
  { provider: "aws", instanceType: "c6i.8xlarge", vcpu: 32, memoryGB: 64, pricePerHour: 1.360, pricePerMonth: 979.20, category: "Compute Optimized" },
  { provider: "aws", instanceType: "c6i.12xlarge", vcpu: 48, memoryGB: 96, pricePerHour: 2.040, pricePerMonth: 1468.80, category: "Compute Optimized" },
  { provider: "aws", instanceType: "c6i.16xlarge", vcpu: 64, memoryGB: 128, pricePerHour: 2.720, pricePerMonth: 1958.40, category: "Compute Optimized" },
  { provider: "aws", instanceType: "c6i.24xlarge", vcpu: 96, memoryGB: 192, pricePerHour: 4.080, pricePerMonth: 2937.60, category: "Compute Optimized" },
  // Compute Optimized - C7i
  { provider: "aws", instanceType: "c7i.large", vcpu: 2, memoryGB: 4, pricePerHour: 0.0895, pricePerMonth: 64.44, category: "Compute Optimized" },
  { provider: "aws", instanceType: "c7i.xlarge", vcpu: 4, memoryGB: 8, pricePerHour: 0.179, pricePerMonth: 128.88, category: "Compute Optimized" },
  { provider: "aws", instanceType: "c7i.2xlarge", vcpu: 8, memoryGB: 16, pricePerHour: 0.358, pricePerMonth: 257.76, category: "Compute Optimized" },
  { provider: "aws", instanceType: "c7i.4xlarge", vcpu: 16, memoryGB: 32, pricePerHour: 0.716, pricePerMonth: 515.52, category: "Compute Optimized" },
  { provider: "aws", instanceType: "c7i.8xlarge", vcpu: 32, memoryGB: 64, pricePerHour: 1.432, pricePerMonth: 1031.04, category: "Compute Optimized" },
  // Memory Optimized - R6i
  { provider: "aws", instanceType: "r6i.large", vcpu: 2, memoryGB: 16, pricePerHour: 0.126, pricePerMonth: 90.72, category: "Memory Optimized" },
  { provider: "aws", instanceType: "r6i.xlarge", vcpu: 4, memoryGB: 32, pricePerHour: 0.252, pricePerMonth: 181.44, category: "Memory Optimized" },
  { provider: "aws", instanceType: "r6i.2xlarge", vcpu: 8, memoryGB: 64, pricePerHour: 0.504, pricePerMonth: 362.88, category: "Memory Optimized" },
  { provider: "aws", instanceType: "r6i.4xlarge", vcpu: 16, memoryGB: 128, pricePerHour: 1.008, pricePerMonth: 725.76, category: "Memory Optimized" },
  { provider: "aws", instanceType: "r6i.8xlarge", vcpu: 32, memoryGB: 256, pricePerHour: 2.016, pricePerMonth: 1451.52, category: "Memory Optimized" },
  { provider: "aws", instanceType: "r6i.12xlarge", vcpu: 48, memoryGB: 384, pricePerHour: 3.024, pricePerMonth: 2177.28, category: "Memory Optimized" },
  { provider: "aws", instanceType: "r6i.16xlarge", vcpu: 64, memoryGB: 512, pricePerHour: 4.032, pricePerMonth: 2903.04, category: "Memory Optimized" },
  // Memory Optimized - R7i
  { provider: "aws", instanceType: "r7i.large", vcpu: 2, memoryGB: 16, pricePerHour: 0.1335, pricePerMonth: 96.12, category: "Memory Optimized" },
  { provider: "aws", instanceType: "r7i.xlarge", vcpu: 4, memoryGB: 32, pricePerHour: 0.267, pricePerMonth: 192.24, category: "Memory Optimized" },
  { provider: "aws", instanceType: "r7i.2xlarge", vcpu: 8, memoryGB: 64, pricePerHour: 0.534, pricePerMonth: 384.48, category: "Memory Optimized" },
  { provider: "aws", instanceType: "r7i.4xlarge", vcpu: 16, memoryGB: 128, pricePerHour: 1.068, pricePerMonth: 768.96, category: "Memory Optimized" },
  { provider: "aws", instanceType: "r7i.8xlarge", vcpu: 32, memoryGB: 256, pricePerHour: 2.136, pricePerMonth: 1537.92, category: "Memory Optimized" },
];

// GCP Compute Engine catalog (prices in USD, us-central1 on-demand)
export const gcpCatalog: InstanceSpec[] = [
  // General Purpose - N2 (Intel Cascade Lake)
  { provider: "gcp", instanceType: "n2-standard-2", vcpu: 2, memoryGB: 8, pricePerHour: 0.0970, pricePerMonth: 69.84, category: "General Purpose" },
  { provider: "gcp", instanceType: "n2-standard-4", vcpu: 4, memoryGB: 16, pricePerHour: 0.190, pricePerMonth: 136.80, category: "General Purpose" },
  { provider: "gcp", instanceType: "n2-standard-8", vcpu: 8, memoryGB: 32, pricePerHour: 0.380, pricePerMonth: 273.60, category: "General Purpose" },
  { provider: "gcp", instanceType: "n2-standard-16", vcpu: 16, memoryGB: 64, pricePerHour: 0.760, pricePerMonth: 547.20, category: "General Purpose" },
  { provider: "gcp", instanceType: "n2-standard-32", vcpu: 32, memoryGB: 128, pricePerHour: 1.520, pricePerMonth: 1094.40, category: "General Purpose" },
  { provider: "gcp", instanceType: "n2-standard-48", vcpu: 48, memoryGB: 192, pricePerHour: 2.280, pricePerMonth: 1641.60, category: "General Purpose" },
  { provider: "gcp", instanceType: "n2-standard-64", vcpu: 64, memoryGB: 256, pricePerHour: 3.040, pricePerMonth: 2188.80, category: "General Purpose" },
  { provider: "gcp", instanceType: "n2-standard-96", vcpu: 96, memoryGB: 384, pricePerHour: 4.560, pricePerMonth: 3283.20, category: "General Purpose" },
  // General Purpose - N2D (AMD EPYC)
  { provider: "gcp", instanceType: "n2d-standard-2", vcpu: 2, memoryGB: 8, pricePerHour: 0.0834, pricePerMonth: 60.05, category: "General Purpose" },
  { provider: "gcp", instanceType: "n2d-standard-4", vcpu: 4, memoryGB: 16, pricePerHour: 0.1668, pricePerMonth: 120.10, category: "General Purpose" },
  { provider: "gcp", instanceType: "n2d-standard-8", vcpu: 8, memoryGB: 32, pricePerHour: 0.3336, pricePerMonth: 240.19, category: "General Purpose" },
  { provider: "gcp", instanceType: "n2d-standard-16", vcpu: 16, memoryGB: 64, pricePerHour: 0.6672, pricePerMonth: 480.38, category: "General Purpose" },
  { provider: "gcp", instanceType: "n2d-standard-32", vcpu: 32, memoryGB: 128, pricePerHour: 1.3344, pricePerMonth: 960.77, category: "General Purpose" },
  // General Purpose - E2 (cost-optimized)
  { provider: "gcp", instanceType: "e2-standard-2", vcpu: 2, memoryGB: 8, pricePerHour: 0.067, pricePerMonth: 48.24, category: "Burstable" },
  { provider: "gcp", instanceType: "e2-standard-4", vcpu: 4, memoryGB: 16, pricePerHour: 0.134, pricePerMonth: 96.48, category: "Burstable" },
  { provider: "gcp", instanceType: "e2-standard-8", vcpu: 8, memoryGB: 32, pricePerHour: 0.268, pricePerMonth: 192.96, category: "Burstable" },
  { provider: "gcp", instanceType: "e2-standard-16", vcpu: 16, memoryGB: 64, pricePerHour: 0.536, pricePerMonth: 385.92, category: "Burstable" },
  // Compute Optimized - C2
  { provider: "gcp", instanceType: "c2-standard-4", vcpu: 4, memoryGB: 16, pricePerHour: 0.186, pricePerMonth: 133.92, category: "Compute Optimized" },
  { provider: "gcp", instanceType: "c2-standard-8", vcpu: 8, memoryGB: 32, pricePerHour: 0.372, pricePerMonth: 267.84, category: "Compute Optimized" },
  { provider: "gcp", instanceType: "c2-standard-16", vcpu: 16, memoryGB: 64, pricePerHour: 0.744, pricePerMonth: 535.68, category: "Compute Optimized" },
  { provider: "gcp", instanceType: "c2-standard-30", vcpu: 30, memoryGB: 120, pricePerHour: 1.395, pricePerMonth: 1004.40, category: "Compute Optimized" },
  { provider: "gcp", instanceType: "c2-standard-60", vcpu: 60, memoryGB: 240, pricePerHour: 2.790, pricePerMonth: 2008.80, category: "Compute Optimized" },
  // Compute Optimized - C3
  { provider: "gcp", instanceType: "c3-standard-4", vcpu: 4, memoryGB: 8, pricePerHour: 0.176, pricePerMonth: 126.72, category: "Compute Optimized" },
  { provider: "gcp", instanceType: "c3-standard-8", vcpu: 8, memoryGB: 16, pricePerHour: 0.352, pricePerMonth: 253.44, category: "Compute Optimized" },
  { provider: "gcp", instanceType: "c3-standard-22", vcpu: 22, memoryGB: 44, pricePerHour: 0.968, pricePerMonth: 696.96, category: "Compute Optimized" },
  { provider: "gcp", instanceType: "c3-standard-44", vcpu: 44, memoryGB: 88, pricePerHour: 1.936, pricePerMonth: 1393.92, category: "Compute Optimized" },
  { provider: "gcp", instanceType: "c3-standard-88", vcpu: 88, memoryGB: 176, pricePerHour: 3.872, pricePerMonth: 2787.84, category: "Compute Optimized" },
  // Memory Optimized - N2 Highmem
  { provider: "gcp", instanceType: "n2-highmem-2", vcpu: 2, memoryGB: 16, pricePerHour: 0.124, pricePerMonth: 89.28, category: "Memory Optimized" },
  { provider: "gcp", instanceType: "n2-highmem-4", vcpu: 4, memoryGB: 32, pricePerHour: 0.248, pricePerMonth: 178.56, category: "Memory Optimized" },
  { provider: "gcp", instanceType: "n2-highmem-8", vcpu: 8, memoryGB: 64, pricePerHour: 0.496, pricePerMonth: 357.12, category: "Memory Optimized" },
  { provider: "gcp", instanceType: "n2-highmem-16", vcpu: 16, memoryGB: 128, pricePerHour: 0.992, pricePerMonth: 714.24, category: "Memory Optimized" },
  { provider: "gcp", instanceType: "n2-highmem-32", vcpu: 32, memoryGB: 256, pricePerHour: 1.984, pricePerMonth: 1428.48, category: "Memory Optimized" },
  { provider: "gcp", instanceType: "n2-highmem-48", vcpu: 48, memoryGB: 384, pricePerHour: 2.976, pricePerMonth: 2142.72, category: "Memory Optimized" },
  { provider: "gcp", instanceType: "n2-highmem-64", vcpu: 64, memoryGB: 512, pricePerHour: 3.968, pricePerMonth: 2856.96, category: "Memory Optimized" },
  { provider: "gcp", instanceType: "n2-highmem-96", vcpu: 96, memoryGB: 768, pricePerHour: 5.952, pricePerMonth: 4285.44, category: "Memory Optimized" },
  // Memory Optimized - M1
  { provider: "gcp", instanceType: "m1-ultramem-40", vcpu: 40, memoryGB: 961, pricePerHour: 6.3039, pricePerMonth: 4538.81, category: "Memory Optimized" },
  { provider: "gcp", instanceType: "m1-megamem-96", vcpu: 96, memoryGB: 1433, pricePerHour: 9.6048, pricePerMonth: 6915.46, category: "Memory Optimized" },
];

// Azure VM catalog (prices in USD, eastus on-demand)
export const azureCatalog: InstanceSpec[] = [
  // General Purpose - Dsv5 (Intel)
  { provider: "azure", instanceType: "Standard_D2s_v5", vcpu: 2, memoryGB: 8, pricePerHour: 0.096, pricePerMonth: 69.12, category: "General Purpose" },
  { provider: "azure", instanceType: "Standard_D4s_v5", vcpu: 4, memoryGB: 16, pricePerHour: 0.192, pricePerMonth: 138.24, category: "General Purpose" },
  { provider: "azure", instanceType: "Standard_D8s_v5", vcpu: 8, memoryGB: 32, pricePerHour: 0.384, pricePerMonth: 276.48, category: "General Purpose" },
  { provider: "azure", instanceType: "Standard_D16s_v5", vcpu: 16, memoryGB: 64, pricePerHour: 0.768, pricePerMonth: 552.96, category: "General Purpose" },
  { provider: "azure", instanceType: "Standard_D32s_v5", vcpu: 32, memoryGB: 128, pricePerHour: 1.536, pricePerMonth: 1105.92, category: "General Purpose" },
  { provider: "azure", instanceType: "Standard_D48s_v5", vcpu: 48, memoryGB: 192, pricePerHour: 2.304, pricePerMonth: 1658.88, category: "General Purpose" },
  { provider: "azure", instanceType: "Standard_D64s_v5", vcpu: 64, memoryGB: 256, pricePerHour: 3.072, pricePerMonth: 2211.84, category: "General Purpose" },
  { provider: "azure", instanceType: "Standard_D96s_v5", vcpu: 96, memoryGB: 384, pricePerHour: 4.608, pricePerMonth: 3317.76, category: "General Purpose" },
  // General Purpose - Dasv5 (AMD EPYC)
  { provider: "azure", instanceType: "Standard_D2as_v5", vcpu: 2, memoryGB: 8, pricePerHour: 0.082, pricePerMonth: 59.04, category: "General Purpose" },
  { provider: "azure", instanceType: "Standard_D4as_v5", vcpu: 4, memoryGB: 16, pricePerHour: 0.164, pricePerMonth: 118.08, category: "General Purpose" },
  { provider: "azure", instanceType: "Standard_D8as_v5", vcpu: 8, memoryGB: 32, pricePerHour: 0.328, pricePerMonth: 236.16, category: "General Purpose" },
  { provider: "azure", instanceType: "Standard_D16as_v5", vcpu: 16, memoryGB: 64, pricePerHour: 0.656, pricePerMonth: 472.32, category: "General Purpose" },
  { provider: "azure", instanceType: "Standard_D32as_v5", vcpu: 32, memoryGB: 128, pricePerHour: 1.312, pricePerMonth: 944.64, category: "General Purpose" },
  // Burstable - B
  { provider: "azure", instanceType: "Standard_B2s", vcpu: 2, memoryGB: 4, pricePerHour: 0.042, pricePerMonth: 30.24, category: "Burstable" },
  { provider: "azure", instanceType: "Standard_B2ms", vcpu: 2, memoryGB: 8, pricePerHour: 0.083, pricePerMonth: 59.76, category: "Burstable" },
  { provider: "azure", instanceType: "Standard_B4ms", vcpu: 4, memoryGB: 16, pricePerHour: 0.166, pricePerMonth: 119.52, category: "Burstable" },
  { provider: "azure", instanceType: "Standard_B8ms", vcpu: 8, memoryGB: 32, pricePerHour: 0.333, pricePerMonth: 239.76, category: "Burstable" },
  // Compute Optimized - Fsv2
  { provider: "azure", instanceType: "Standard_F2s_v2", vcpu: 2, memoryGB: 4, pricePerHour: 0.085, pricePerMonth: 61.20, category: "Compute Optimized" },
  { provider: "azure", instanceType: "Standard_F4s_v2", vcpu: 4, memoryGB: 8, pricePerHour: 0.170, pricePerMonth: 122.40, category: "Compute Optimized" },
  { provider: "azure", instanceType: "Standard_F8s_v2", vcpu: 8, memoryGB: 16, pricePerHour: 0.340, pricePerMonth: 244.80, category: "Compute Optimized" },
  { provider: "azure", instanceType: "Standard_F16s_v2", vcpu: 16, memoryGB: 32, pricePerHour: 0.680, pricePerMonth: 489.60, category: "Compute Optimized" },
  { provider: "azure", instanceType: "Standard_F32s_v2", vcpu: 32, memoryGB: 64, pricePerHour: 1.360, pricePerMonth: 979.20, category: "Compute Optimized" },
  { provider: "azure", instanceType: "Standard_F48s_v2", vcpu: 48, memoryGB: 96, pricePerHour: 2.040, pricePerMonth: 1468.80, category: "Compute Optimized" },
  { provider: "azure", instanceType: "Standard_F64s_v2", vcpu: 64, memoryGB: 128, pricePerHour: 2.720, pricePerMonth: 1958.40, category: "Compute Optimized" },
  { provider: "azure", instanceType: "Standard_F72s_v2", vcpu: 72, memoryGB: 144, pricePerHour: 3.060, pricePerMonth: 2203.20, category: "Compute Optimized" },
  // Compute Optimized - Fxsv2 (AMD)
  { provider: "azure", instanceType: "Standard_FX4mds", vcpu: 4, memoryGB: 8, pricePerHour: 0.164, pricePerMonth: 118.08, category: "Compute Optimized" },
  // Memory Optimized - Esv5
  { provider: "azure", instanceType: "Standard_E2s_v5", vcpu: 2, memoryGB: 16, pricePerHour: 0.126, pricePerMonth: 90.72, category: "Memory Optimized" },
  { provider: "azure", instanceType: "Standard_E4s_v5", vcpu: 4, memoryGB: 32, pricePerHour: 0.252, pricePerMonth: 181.44, category: "Memory Optimized" },
  { provider: "azure", instanceType: "Standard_E8s_v5", vcpu: 8, memoryGB: 64, pricePerHour: 0.504, pricePerMonth: 362.88, category: "Memory Optimized" },
  { provider: "azure", instanceType: "Standard_E16s_v5", vcpu: 16, memoryGB: 128, pricePerHour: 1.008, pricePerMonth: 725.76, category: "Memory Optimized" },
  { provider: "azure", instanceType: "Standard_E32s_v5", vcpu: 32, memoryGB: 256, pricePerHour: 2.016, pricePerMonth: 1451.52, category: "Memory Optimized" },
  { provider: "azure", instanceType: "Standard_E48s_v5", vcpu: 48, memoryGB: 384, pricePerHour: 3.024, pricePerMonth: 2177.28, category: "Memory Optimized" },
  { provider: "azure", instanceType: "Standard_E64s_v5", vcpu: 64, memoryGB: 512, pricePerHour: 4.032, pricePerMonth: 2903.04, category: "Memory Optimized" },
  { provider: "azure", instanceType: "Standard_E96s_v5", vcpu: 96, memoryGB: 672, pricePerHour: 6.048, pricePerMonth: 4354.56, category: "Memory Optimized" },
  // Memory Optimized - Easv5 (AMD)
  { provider: "azure", instanceType: "Standard_E2as_v5", vcpu: 2, memoryGB: 16, pricePerHour: 0.110, pricePerMonth: 79.20, category: "Memory Optimized" },
  { provider: "azure", instanceType: "Standard_E4as_v5", vcpu: 4, memoryGB: 32, pricePerHour: 0.220, pricePerMonth: 158.40, category: "Memory Optimized" },
  { provider: "azure", instanceType: "Standard_E8as_v5", vcpu: 8, memoryGB: 64, pricePerHour: 0.440, pricePerMonth: 316.80, category: "Memory Optimized" },
  { provider: "azure", instanceType: "Standard_E16as_v5", vcpu: 16, memoryGB: 128, pricePerHour: 0.880, pricePerMonth: 633.60, category: "Memory Optimized" },
  { provider: "azure", instanceType: "Standard_E32as_v5", vcpu: 32, memoryGB: 256, pricePerHour: 1.760, pricePerMonth: 1267.20, category: "Memory Optimized" },
];

export function getCatalog(provider: CloudProvider): InstanceSpec[] {
  switch (provider) {
    case "aws": return awsCatalog;
    case "gcp": return gcpCatalog;
    case "azure": return azureCatalog;
  }
}
