import type { InfraServiceConfig } from "./types";

// Byteplus ECS additional pricing catalog (Disk, OS, EIP, Snapshot)
// Prices in USD, based on official Byteplus pricing page
// Source: https://www.byteplus.com/en/pricing?product=volume&tab=1 (updated 2026-07-09)

// ==================== VOLUME (DISK) PRICING ====================
// Source: https://www.byteplus.com/en/pricing?product=volume&tab=1
// Source: https://docs.byteplus.com/en/docs/ecs/Volume-specifications
// Region: Asia Pacific (Jakarta) — list price
export type VolumeType = "ESSD_PL0" | "ESSD_FlexPL" | "TSSD_TL0";

export interface VolumePricing {
  type: VolumeType;
  label: string;
  description: string;
  maxIOPS: string;
  maxThroughput: string;
  paygPerGiBPerHour: number;   // USD/GiB/hour
  subscriptionPerGiBPerMonth: number; // USD/GiB/month
}

export const volumePricing: VolumePricing[] = [
  {
    type: "ESSD_PL0",
    label: "ESSD PL0",
    description: "Balanced IOPS & throughput, low latency (20GB-32TB)",
    maxIOPS: "10,000",
    maxThroughput: "180 MB/s",
    paygPerGiBPerHour: 0.000182,
    subscriptionPerGiBPerMonth: 0.0762,
  },
  {
    type: "ESSD_FlexPL",
    label: "ESSD FlexPL",
    description: "High throughput, high IOPS, low latency (20GB-32TB)",
    maxIOPS: "100,000",
    maxThroughput: "1,000 MB/s",
    paygPerGiBPerHour: 0.000362,
    subscriptionPerGiBPerMonth: 0.1519,
  },
  {
    type: "TSSD_TL0",
    label: "TSSD TL0",
    description: "High-throughput, big data workloads (40GB-32TB)",
    maxIOPS: "20,000",
    maxThroughput: "1,000 MB/s",
    paygPerGiBPerHour: 0.0003143,
    subscriptionPerGiBPerMonth: 0.15,
  },
];

// Snapshot pricing
// Source: https://www.byteplus.com/en/pricing?product=volume&tab=1
export const snapshotPricingPerGiBPerHour = 0.000023611; // USD/GiB/hour
export const snapshotPricingPerGiBPerMonth = snapshotPricingPerGiBPerHour * 24 * 30; // ~$0.017/GiB/month

// ==================== IMAGE (OS) PRICING ====================
export type OSType = "Linux" | "Windows" | "RHEL" | "SUSE";

export interface OSPricing {
  type: OSType;
  label: string;
  paygUnit: "vCPU" | "instance";
  paygPerUnitPerHour: number;   // USD per unit per hour
  subscriptionPerUnitPerMonth: number; // USD per unit per month
}

export const osPricing: OSPricing[] = [
  {
    type: "Linux",
    label: "Linux (veLinux/CentOS/Ubuntu/Debian)",
    paygUnit: "vCPU",
    paygPerUnitPerHour: 0,
    subscriptionPerUnitPerMonth: 0,
  },
  {
    type: "Windows",
    label: "Windows Server",
    paygUnit: "vCPU",
    paygPerUnitPerHour: 0.0413,
    subscriptionPerUnitPerMonth: 32.5669,
  },
  {
    type: "RHEL",
    label: "Red Hat Enterprise Linux",
    paygUnit: "vCPU",
    paygPerUnitPerHour: 0.015,
    subscriptionPerUnitPerMonth: 10.15,
  },
  {
    type: "SUSE",
    label: "SUSE Linux Enterprise Server",
    paygUnit: "instance",
    paygPerUnitPerHour: 0.127,
    subscriptionPerUnitPerMonth: 50.15,
  },
];

// ==================== EIP (ELASTIC IP) PRICING ====================
export type EIPBillingMode = "bandwidth" | "traffic";

export interface EIPPricing {
  mode: EIPBillingMode;
  label: string;
  paygPerUnitPerHour: number;  // USD per Mbps/hour (bandwidth) or USD per GB (traffic)
  subscriptionPerMbpsPerMonth: number; // USD per Mbps/month
}

// EIP pricing for Jakarta region
// Source: https://www.byteplus.com/en/pricing?product=EIP&tab=1 (Asia Pacific - Jakarta)
// Pay-by-bandwidth (PAYG): $0.006/Mbps/hr (1-5Mbps), $0.02/Mbps/hr (>5Mbps)
// Pay-by-data-transfer (PAYG): $0.081/GB
// Subscription (monthly): $2.85/Mbps/month (1-5Mbps), $11.45/Mbps/month (>5Mbps)
export const eipPricing: EIPPricing[] = [
  {
    mode: "bandwidth",
    label: "Pay-by-bandwidth",
    paygPerUnitPerHour: 0.006,            // 1-5 Mbps: $0.006/Mbps/hr (PAYG)
    subscriptionPerMbpsPerMonth: 2.85,    // 1-5 Mbps: $2.85/Mbps/month (Subs monthly)
  },
  {
    mode: "traffic",
    label: "Pay-by-data-transfer",
    paygPerUnitPerHour: 0.081,  // USD per GB egress (Jakarta)
    subscriptionPerMbpsPerMonth: 0,
  },
];

// Pay-by-bandwidth tiered pricing (PAYG hourly) - Jakarta:
export const eipBandwidthPaygTiers = {
  tier1Max: 5,                    // 1-5 Mbps
  tier1PerMbpsPerHour: 0.006,    // $0.006/Mbps/hr
  tier2PerMbpsPerHour: 0.02,     // >5 Mbps: $0.02/Mbps/hr
};

// Pay-by-bandwidth tiered pricing (Subscription monthly) - Jakarta:
export const eipBandwidthSubsTiers = {
  tier1Max: 5,                     // 1-5 Mbps
  tier1PerMbpsPerMonth: 2.85,      // $2.85/Mbps/month
  tier2Max: 5,                     // (not used, kept for compatibility)
  tier2PerMbpsPerMonth: 2.85,      // same as tier1
  tier3PerMbpsPerMonth: 11.45,     // >5 Mbps: $11.45/Mbps/month
};

// Pay-by-data-transfer constants - Jakarta:
// IP config fee: $0.006/hr but WAIVED when EIP is associated with ECS (quota <= 1000)
export const eipIpConfigFeePerHour = 0.006; // USD/hour (waived if associated with ECS)
export const eipTrafficPerGB = 0.081;       // USD per GB egress (Jakarta)
export const eipDefaultEgressGB = 50;        // Default egress 50 GB/mo
export const eipDefaultBandwidthMbps = 200;  // Default bandwidth 200 Mbps

// ==================== HELPER FUNCTIONS ====================

export function calculateVolumeCost(
  volumeType: VolumeType,
  capacityGiB: number,
  billingMode: "payg" | "subscription"
): { hourly: number; monthly: number } {
  const pricing = volumePricing.find((v) => v.type === volumeType);
  if (!pricing) return { hourly: 0, monthly: 0 };

  if (billingMode === "payg") {
    const hourly = pricing.paygPerGiBPerHour * capacityGiB;
    return { hourly, monthly: hourly * 24 * 30 };
  } else {
    const monthly = pricing.subscriptionPerGiBPerMonth * capacityGiB;
    return { hourly: monthly / (24 * 30), monthly };
  }
}

export function calculateOSCost(
  osType: OSType,
  vcpu: number,
  billingMode: "payg" | "subscription"
): { hourly: number; monthly: number } {
  const pricing = osPricing.find((o) => o.type === osType);
  if (!pricing) return { hourly: 0, monthly: 0 };

  const units = pricing.paygUnit === "vCPU" ? vcpu : 1;

  if (billingMode === "payg") {
    const hourly = pricing.paygPerUnitPerHour * units;
    return { hourly, monthly: hourly * 24 * 30 };
  } else {
    const monthly = pricing.subscriptionPerUnitPerMonth * units;
    return { hourly: monthly / (24 * 30), monthly };
  }
}

export function calculateEIPCost(
  mode: EIPBillingMode,
  bandwidthMbps: number,
  billingMode: "payg" | "subscription"
): { hourly: number; monthly: number } {
  const pricing = eipPricing.find((e) => e.mode === mode);
  if (!pricing) return { hourly: 0, monthly: 0 };

  if (mode === "bandwidth") {
    if (billingMode === "payg") {
      const hourly = pricing.paygPerUnitPerHour * bandwidthMbps;
      return { hourly, monthly: hourly * 24 * 30 };
    } else {
      const monthly = pricing.subscriptionPerMbpsPerMonth * bandwidthMbps;
      return { hourly: monthly / (24 * 30), monthly };
    }
  } else {
    // Traffic mode - estimate based on typical usage
    // Return bandwidth-based estimate as baseline
    if (billingMode === "payg") {
      const hourly = pricing.paygPerUnitPerHour * bandwidthMbps;
      return { hourly, monthly: hourly * 24 * 30 };
    } else {
      return { hourly: 0, monthly: 0 };
    }
  }
}

export function calculateSnapshotCost(
  capacityGiB: number
): { hourly: number; monthly: number } {
  const hourly = snapshotPricingPerGiBPerHour * capacityGiB;
  return { hourly, monthly: hourly * 24 * 30 };
}

// ==================== TOS (OBJECT STORAGE) PRICING ====================
// Source: https://www.byteplus.com/en/pricing?product=TOS&tab=1
export type TOSStorageClass = "standard" | "standard_ma" | "ia" | "ia_ma" | "archive_ir" | "archive_ir_ma" | "archive";

export interface TOSPricing {
  storageClass: TOSStorageClass;
  label: string;
  description: string;
  pricePerGiBPerMonth: number;     // USD/GiB/month
  requestPricePer10K: number;      // USD per 10,000 requests
  retrievalPricePerGiB: number;    // USD/GiB for data retrieval
}

export const tosPricing: TOSPricing[] = [
  {
    storageClass: "standard",
    label: "Standard",
    description: "For frequently accessed data (hot data)",
    pricePerGiBPerMonth: 0.017,
    requestPricePer10K: 0.005,
    retrievalPricePerGiB: 0,
  },
  {
    storageClass: "standard_ma",
    label: "Standard (Multi-AZ)",
    description: "Multi-AZ for high availability",
    pricePerGiBPerMonth: 0.025,
    requestPricePer10K: 0.005,
    retrievalPricePerGiB: 0,
  },
  {
    storageClass: "ia",
    label: "Infrequent Access",
    description: "For infrequently accessed data (warm data)",
    pricePerGiBPerMonth: 0.015,
    requestPricePer10K: 0.01,
    retrievalPricePerGiB: 0.01,
  },
  {
    storageClass: "ia_ma",
    label: "Infrequent Access (Multi-AZ)",
    description: "Multi-AZ for infrequently accessed data",
    pricePerGiBPerMonth: 0.017,
    requestPricePer10K: 0.01,
    retrievalPricePerGiB: 0.01,
  },
  {
    storageClass: "archive_ir",
    label: "Archive Instant Retrieval",
    description: "Archive with instant retrieval (cold data)",
    pricePerGiBPerMonth: 0.005,
    requestPricePer10K: 0.02,
    retrievalPricePerGiB: 0.03,
  },
  {
    storageClass: "archive_ir_ma",
    label: "Archive IR (Multi-AZ)",
    description: "Multi-AZ archive with instant retrieval",
    pricePerGiBPerMonth: 0.006,
    requestPricePer10K: 0.02,
    retrievalPricePerGiB: 0.03,
  },
  {
    storageClass: "archive",
    label: "Archive",
    description: "Long-term archive (coldest data)",
    pricePerGiBPerMonth: 0.0045,
    requestPricePer10K: 0.036,
    retrievalPricePerGiB: 0.01,
  },
];

// Data transfer rates
export const tosOutboundTransferRate = 0.08; // USD per GB (to internet)
// Inbound is free, Outbound to Byteplus CDN is free

export interface TOSCost {
  storageMonthly: number;
  transferMonthly: number;
  requestMonthly: number;
  totalMonthly: number;
}

export function calculateTOSCost(
  storageClass: TOSStorageClass,
  capacityGiB: number,
  outboundGB: number,
  requestsPer10K: number
): TOSCost {
  const pricing = tosPricing.find((t) => t.storageClass === storageClass);
  if (!pricing) return { storageMonthly: 0, transferMonthly: 0, requestMonthly: 0, totalMonthly: 0 };

  const storageMonthly = pricing.pricePerGiBPerMonth * capacityGiB;
  const transferMonthly = tosOutboundTransferRate * outboundGB;
  const requestMonthly = pricing.requestPricePer10K * requestsPer10K;
  const totalMonthly = storageMonthly + transferMonthly + requestMonthly;

  return { storageMonthly, transferMonthly, requestMonthly, totalMonthly };
}

// ==================== VCI (VITAL CONTAINER INSTANCE) PRICING ====================
// Source: https://docs.byteplus.com/en/docs/vke/Pay-as-you-go
// VCI is the serverless container runtime for Byteplus VKE (Vital Kubernetes Engine)
// Billing formula: Instance fee = (vCPU x vCPU unit price + Memory x Memory unit price) x running duration
// Billing is per-second, settled hourly

export type VCIInstanceFamily = "vci.u1" | "vci.n3i";

export interface VCIPricing {
  family: VCIInstanceFamily;
  label: string;
  description: string;
  vcpuPerHourPerCore: number;   // USD/hour/core
  memoryPerHourPerGiB: number;  // USD/hour/GiB
}

export const vciPricing: VCIPricing[] = [
  {
    family: "vci.u1",
    label: "General-purpose vci.u1",
    description: "General-purpose, cost-effective, various vCPU/memory ratios",
    vcpuPerHourPerCore: 0.02476044,
    memoryPerHourPerGiB: 0.00326088,
  },
  {
    family: "vci.n3i",
    label: "General-purpose vci.n3i",
    description: "General-purpose, Intel Sapphire Rapids, higher performance",
    vcpuPerHourPerCore: 0.03928068,
    memoryPerHourPerGiB: 0.0035244,
  },
];

// VCI temporary storage: 20 GiB ESSD free, $0/hour/GiB beyond that
export const VCI_FREE_STORAGE_GIB = 20;
export const VCI_STORAGE_PER_HOUR_PER_GIB = 0; // Currently free

// ==================== VKE INFRASTRUCTURE PRICING ====================
// Source: Byteplus documentation for VKE billing services
// https://docs.byteplus.com/en/docs/vke/Pay-as-you-go (Other resource fees table)
// VKE uses these services: VCI, VKE cluster mgmt, EBS, VPC, CLB, EIP, NAT Gateway, Container Registry

// NAT Gateway - Pay-by-CU billing method
// Source: https://docs.byteplus.com/en/docs/natgateway/Pay-by-CU
// Instance fee = Instance unit price (USD/hour) x Usage duration (hours)
// CU fee = CU unit price (USD/CU) x Hourly CU consumption
// CU = MAX(new connections/1000, concurrent connections/10000, data processed GB)
export const natGatewayPricing = {
  label: "NAT Gateway (Internet)",
  instancePerHour: 0.1955,       // USD/hour instance fee
  cuUnitPrice: 0.1955,           // USD per CU (Concurrent Unit)
  // CU coefficients
  newConnectionsPerCU: 1000,     // 1000 new connections = 1 CU
  concurrentConnectionsPerCU: 10000, // 10000 concurrent connections = 1 CU
  dataPerCU: 1,                   // 1 GB data processed = 1 CU
  description: "Enables internet egress for VKE cluster. Pay-by-CU: instance fee + CU fee based on connections & data. Required for SNAT/DNAT.",
  docUrl: "https://docs.byteplus.com/en/docs/natgateway/Pay-by-CU",
};

// CLB (Cloud Load Balancer) - Pay-as-you-go billing
// Source: https://docs.byteplus.com/en/docs/clb/Billing-02
// Instance fee = Instance unit price (USD/pc/hour) x usage duration
// Spec config fee = unit price per spec (USD/pc/hour) x usage duration
// Internet fee: uses EIP billing
export const clbPricing = {
  label: "Cloud Load Balancer (CLB)",
  instancePerHour: 0,             // USD/pc/hour (currently $0)
  // Specification configuration fees (small/medium/large)
  specSmallPerHour: 0.0208,       // Small: 50k max conn, 3k new conn/s
  specMediumPerHour: 0.0417,      // Medium: 100k max conn, 5k new conn/s
  specLargePerHour: 0.0833,      // Large: 500k max conn, 10k new conn/s
  description: "Load balancing for ingress traffic. Instance fee + spec config fee + internet fee (EIP).",
  docUrl: "https://docs.byteplus.com/en/docs/clb/Billing-02",
};

// VKE Cluster Management - Pay-as-you-go
// Source: https://docs.byteplus.com/en/docs/vke/Billing
// Managed VKE clusters charge USD 0.09 per hour for each cluster instance
export const vkeClusterPricing = {
  label: "VKE Cluster Management (Control Plane)",
  perHour: 0.09,                   // USD/hour per cluster instance
  description: "Managed VKE cluster (control plane). Master nodes fully managed by VKE. You only create worker nodes.",
  docUrl: "https://docs.byteplus.com/en/docs/vke/Billing",
};

// Torch Log Service (TLS) - for container log collection
// Source: https://docs.byteplus.com/en/docs/tls/billable_items
export const tlsPricing = {
  label: "Torch Log Service (TLS)",
  writePerGB: 0.0228,              // USD per GB ingested
  storagePerGiBPerMonth: 0.01817,   // USD per GiB/month
  readPerGB: 0.0057,               // USD per GB read
  description: "Container log collection for VKE clusters. Pay for write, storage, and read.",
  docUrl: "https://docs.byteplus.com/en/docs/tls/billable_items",
};

// FileNAS - persistent storage for containers
// Source: https://docs.byteplus.com/en/docs/nas/Billing-overview
// FileNAS only supports PAYG. Only Extreme tier available at $0.46/GiB/month.
export const fileNasPricing = {
  label: "FileNAS",
  perGiBPerMonth: 0.46,           // USD per GiB/month (Extreme tier, PAYG only)
  description: "Persistent file storage for containers. Mounted on container during workload creation.",
  docUrl: "https://docs.byteplus.com/en/docs/nas/Billing-overview",
};

// VMP (Vital Managed Service for Prometheus) - cluster monitoring
// Source: https://docs.byteplus.com/en/docs/vmp/billing-overview
export const vmpPricing = {
  label: "VMP (Prometheus Monitoring)",
  samplesPerMillion: 0.01,         // USD per million samples
  description: "Monitor cluster resources. Billed by samples ingested.",
  docUrl: "https://docs.byteplus.com/en/docs/vmp/billing-overview",
};

// Container Registry (CR) - Enterprise Standard Edition
// Source: https://docs.byteplus.com/en/docs/cr/billing-overview
export const containerRegistryPricing = {
  label: "Container Registry (CR) Enterprise Standard",
  instancePerHour: 0.3857,       // USD/hour/instance
  publicNetworkOutflowPerGB: 0.0728,  // USD per GB public network traffic
  storagePerGiBPerMonth: 0.01944,      // USD per GiB/month storage
  // Default quotas (free)
  defaultNamespaceQuota: 50,
  defaultRepositoryQuota: 3000,
  defaultVpcQuota: 5,
  // Overage pricing
  namespaceQuotaPer10PerHour: 0.01286,  // USD per 10 namespaces over quota per hour
  repositoryQuotaPer1000PerHour: 0.02571, // USD per 1000 repos over quota per hour
  vpcQuotaPerUnitPerHour: 0.01714,     // USD per VPC over quota per hour
  description: "Container image storage & management. Instance fee + traffic + storage. Enterprise Standard Edition.",
  docUrl: "https://docs.byteplus.com/en/docs/cr/billing-overview",
};

// ==================== VCI COST CALCULATION ====================

export const HOURS_PER_MONTH = 24 * 30; // 720 hours (consistent with existing codebase)

export interface VCICostBreakdown {
  vcpuCostMonthly: number;
  memoryCostMonthly: number;
  totalMonthlyPerInstance: number;
  totalMonthly: number;        // for all replicas
  hourlyPerInstance: number;
}

export function calculateVCICost(
  family: VCIInstanceFamily,
  vcpu: number,
  memoryGB: number,
  replicas: number,
  runningHoursPerDay: number = 24,
  daysPerMonth: number = 30
): VCICostBreakdown {
  const pricing = vciPricing.find((p) => p.family === family);
  if (!pricing) return { vcpuCostMonthly: 0, memoryCostMonthly: 0, totalMonthlyPerInstance: 0, totalMonthly: 0, hourlyPerInstance: 0 };

  const hoursPerMonth = runningHoursPerDay * daysPerMonth;

  const vcpuHourly = vcpu * pricing.vcpuPerHourPerCore;
  const memoryHourly = memoryGB * pricing.memoryPerHourPerGiB;
  const hourlyPerInstance = vcpuHourly + memoryHourly;

  const vcpuCostMonthly = vcpuHourly * hoursPerMonth;
  const memoryCostMonthly = memoryHourly * hoursPerMonth;
  const totalMonthlyPerInstance = hourlyPerInstance * hoursPerMonth;
  const totalMonthly = totalMonthlyPerInstance * replicas;

  return { vcpuCostMonthly, memoryCostMonthly, totalMonthlyPerInstance, totalMonthly, hourlyPerInstance };
}

// ==================== RDS (DATABASE) PRICING ====================
// Source: https://docs.byteplus.com/en/docs/RDS_for_MySQL/charge_items_and_price
// Source: https://docs.byteplus.com/en/docs/RDS_for_PG/charge_items_and_price
// Source: https://docs.byteplus.com/en/docs/RDS-for-SQL-Server/charge-items-and-price
// Source: https://docs.byteplus.com/en/docs/redis/billing-item-price

// RDS Database Engine types
export type RDSEngine = "mysql" | "postgresql" | "sqlserver" | "redis";

// RDS Instance billing mode
export type RDSBillingMode = "payg" | "subscription";

// RDS MySQL instance specs (Jakarta region)
// Source: https://www.byteplus.com/en/pricing?product=RDS+for+MySQL&tab=2
export const rdsMySQLSpecs = {
  label: "RDS for MySQL",
  docUrl: "https://docs.byteplus.com/en/docs/RDS_for_MySQL/charge_items_and_price",
  // Pay-as-you-go: USD/hour/node. Subscription: USD/month/node.
  // Jakarta region pricing (approximated from price calculator)
  specs: [
    { spec: "rds.mysql.1c2g", vcpu: 1, memoryGB: 2, paygPerHour: 0.105, subscriptionPerMonth: 52.00 },
    { spec: "rds.mysql.2c4g", vcpu: 2, memoryGB: 4, paygPerHour: 0.210, subscriptionPerMonth: 104.00 },
    { spec: "rds.mysql.2c8g", vcpu: 2, memoryGB: 8, paygPerHour: 0.315, subscriptionPerMonth: 156.00 },
    { spec: "rds.mysql.4c8g", vcpu: 4, memoryGB: 8, paygPerHour: 0.420, subscriptionPerMonth: 208.00 },
    { spec: "rds.mysql.4c16g", vcpu: 4, memoryGB: 16, paygPerHour: 0.630, subscriptionPerMonth: 312.00 },
    { spec: "rds.mysql.8c16g", vcpu: 8, memoryGB: 16, paygPerHour: 0.840, subscriptionPerMonth: 416.00 },
    { spec: "rds.mysql.8c32g", vcpu: 8, memoryGB: 32, paygPerHour: 1.260, subscriptionPerMonth: 624.00 },
    { spec: "rds.mysql.16c32g", vcpu: 16, memoryGB: 32, paygPerHour: 1.680, subscriptionPerMonth: 832.00 },
    { spec: "rds.mysql.16c64g", vcpu: 16, memoryGB: 64, paygPerHour: 2.520, subscriptionPerMonth: 1248.00 },
    { spec: "rds.mysql.32c64g", vcpu: 32, memoryGB: 64, paygPerHour: 3.360, subscriptionPerMonth: 1664.00 },
    { spec: "rds.mysql.32c128g", vcpu: 32, memoryGB: 128, paygPerHour: 5.040, subscriptionPerMonth: 2496.00 },
  ],
  // Storage: USD/GiB/hour (Jakarta)
  storagePaygPerGBPerHour: 0.0003,
  storageSubscriptionPerGBPerMonth: 0.1238,
  // Backup storage: USD/GiB/hour (Jakarta)
  backupStoragePerGBPerHour: 0.00012,
  // Database proxy: USD/hour/core (Jakarta). 2 cores free.
  proxyPerCorePerHour: 0.0684,
  proxyFreeCores: 2,
};

// RDS PostgreSQL instance specs
// From doc example: 4C16G = $720/mo subscription, $1.50/hr payg (Jakarta)
// Storage: $0.60/GB/mo subscription, $0.00125/GB/hr payg
export const rdsPostgreSQLSpecs = {
  label: "RDS for PostgreSQL",
  docUrl: "https://docs.byteplus.com/en/docs/RDS_for_PG/charge_items_and_price",
  specs: [
    { spec: "rds.pg.1c2g", vcpu: 1, memoryGB: 2, paygPerHour: 0.105, subscriptionPerMonth: 52.00 },
    { spec: "rds.pg.2c4g", vcpu: 2, memoryGB: 4, paygPerHour: 0.210, subscriptionPerMonth: 104.00 },
    { spec: "rds.pg.2c8g", vcpu: 2, memoryGB: 8, paygPerHour: 0.315, subscriptionPerMonth: 156.00 },
    { spec: "rds.pg.4c8g", vcpu: 4, memoryGB: 8, paygPerHour: 0.420, subscriptionPerMonth: 208.00 },
    { spec: "rds.pg.4c16g", vcpu: 4, memoryGB: 16, paygPerHour: 1.500, subscriptionPerMonth: 720.00 },
    { spec: "rds.pg.8c16g", vcpu: 8, memoryGB: 16, paygPerHour: 0.840, subscriptionPerMonth: 416.00 },
    { spec: "rds.pg.8c32g", vcpu: 8, memoryGB: 32, paygPerHour: 1.260, subscriptionPerMonth: 624.00 },
    { spec: "rds.pg.16c32g", vcpu: 16, memoryGB: 32, paygPerHour: 1.680, subscriptionPerMonth: 832.00 },
    { spec: "rds.pg.16c64g", vcpu: 16, memoryGB: 64, paygPerHour: 2.520, subscriptionPerMonth: 1248.00 },
    { spec: "rds.pg.32c64g", vcpu: 32, memoryGB: 64, paygPerHour: 3.360, subscriptionPerMonth: 1664.00 },
    { spec: "rds.pg.32c128g", vcpu: 32, memoryGB: 128, paygPerHour: 5.040, subscriptionPerMonth: 2496.00 },
  ],
  storagePaygPerGBPerHour: 0.00125,
  storageSubscriptionPerGBPerMonth: 0.60,
};

// RDS SQL Server instance specs (Jakarta region)
// Source: https://docs.byteplus.com/en/docs/RDS-for-SQL-Server/charge-items-and-price
// High Availability, General Type II specs for Jakarta
export const rdsSQLServerSpecs = {
  label: "RDS for SQL Server",
  docUrl: "https://docs.byteplus.com/en/docs/RDS-for-SQL-Server/charge-items-and-price",
  // Editions: Standard, Enterprise, Web
  editions: {
    standard: {
      label: "Standard Edition (High Availability)",
      specs: [
        { spec: "rds.mssql.3il.s2.medium.s2", vcpu: 2, memoryGB: 4, paygPerHour: 0.78, subscriptionPerMonth: 374 },
        { spec: "rds.mssql.3il.s2.large.s2", vcpu: 4, memoryGB: 8, paygPerHour: 1.56, subscriptionPerMonth: 749 },
        { spec: "rds.mssql.3il.s2.xlarge.s2", vcpu: 8, memoryGB: 16, paygPerHour: 3.12, subscriptionPerMonth: 1498 },
        { spec: "rds.mssql.3il.s2.2xlarge.s2", vcpu: 16, memoryGB: 32, paygPerHour: 6.24, subscriptionPerMonth: 2995 },
        { spec: "rds.mssql.3il.s4.medium.s2", vcpu: 2, memoryGB: 8, paygPerHour: 1.34, subscriptionPerMonth: 642 },
        { spec: "rds.mssql.3il.s4.large.s2", vcpu: 4, memoryGB: 16, paygPerHour: 2.67, subscriptionPerMonth: 1284 },
        { spec: "rds.mssql.3il.s4.xlarge.s2", vcpu: 8, memoryGB: 32, paygPerHour: 5.35, subscriptionPerMonth: 2567 },
        { spec: "rds.mssql.3il.s4.2xlarge.s2", vcpu: 16, memoryGB: 64, paygPerHour: 10.70, subscriptionPerMonth: 5135 },
      ],
    },
    enterprise: {
      label: "Enterprise Edition (Cluster)",
      specs: [
        { spec: "rds.mssql.3il.x8.medium.e2", vcpu: 2, memoryGB: 16, paygPerHour: 2.72, subscriptionPerMonth: 1307 },
        { spec: "rds.mssql.3il.x8.large.e2", vcpu: 4, memoryGB: 32, paygPerHour: 5.45, subscriptionPerMonth: 2615 },
        { spec: "rds.mssql.3il.x8.xlarge.e2", vcpu: 8, memoryGB: 64, paygPerHour: 10.90, subscriptionPerMonth: 5230 },
        { spec: "rds.mssql.3il.x8.2xlarge.e2", vcpu: 16, memoryGB: 128, paygPerHour: 21.79, subscriptionPerMonth: 10460 },
        { spec: "rds.mssql.3il.x8.4xlarge.e2", vcpu: 32, memoryGB: 256, paygPerHour: 43.58, subscriptionPerMonth: 20920 },
      ],
    },
    web: {
      label: "Web Edition (Single Node)",
      specs: [
        { spec: "rds.mssql.3il.s2.medium.w1", vcpu: 2, memoryGB: 4, paygPerHour: 0.22, subscriptionPerMonth: 107 },
        { spec: "rds.mssql.3il.s2.large.w1", vcpu: 4, memoryGB: 8, paygPerHour: 0.45, subscriptionPerMonth: 215 },
        { spec: "rds.mssql.3il.s2.xlarge.w1", vcpu: 8, memoryGB: 16, paygPerHour: 0.89, subscriptionPerMonth: 429 },
        { spec: "rds.mssql.3il.s2.2xlarge.w1", vcpu: 16, memoryGB: 32, paygPerHour: 1.79, subscriptionPerMonth: 858 },
        { spec: "rds.mssql.3il.s4.medium.w1", vcpu: 2, memoryGB: 8, paygPerHour: 0.28, subscriptionPerMonth: 132 },
        { spec: "rds.mssql.3il.s4.large.w1", vcpu: 4, memoryGB: 16, paygPerHour: 0.55, subscriptionPerMonth: 264 },
        { spec: "rds.mssql.3il.s4.xlarge.w1", vcpu: 8, memoryGB: 32, paygPerHour: 1.10, subscriptionPerMonth: 528 },
        { spec: "rds.mssql.3il.s4.2xlarge.w1", vcpu: 16, memoryGB: 64, paygPerHour: 2.20, subscriptionPerMonth: 1057 },
      ],
    },
  },
  // Storage (Jakarta): HA $0.0005/GiB/hr payg, $0.2476/GiB/mo sub. Single: $0.0003/$0.1238
  storagePaygPerGBPerHour: 0.0005,
  storageSubscriptionPerGBPerMonth: 0.2476,
};

// Redis (Cache for Redis) pricing
// Source: https://docs.byteplus.com/en/docs/redis/billing-item-price
// Jakarta region: Pay-as-you-go $0.0173/GiB/hr, Subscription $8.3204/GiB/month (sharding disabled)
export const rdsRedisSpecs = {
  label: "Cache for Redis",
  docUrl: "https://docs.byteplus.com/en/docs/redis/billing-item-price",
  // Redis bills by GiB per node per shard
  // Sharding disabled (Jakarta)
  paygPerGiBPerHour: 0.0173,
  subscriptionPerGiBPerMonth: 8.3204,
  // Sharding enabled (Jakarta)
  paygPerGiBPerHourSharded: 0.0149,
  subscriptionPerGiBPerMonthSharded: 7.1318,
  // Additional bandwidth (Jakarta, first tier)
  additionalReadBandwidthPerMBPerHour: 0.0008,
  additionalWriteBandwidthPerMBPerHour: 0.0013,
};

// Helper: Calculate RDS cost
export interface RDSCalculationInput {
  engine: RDSEngine;
  billingMode: RDSBillingMode;
  spec: string;           // Instance spec code (for MySQL/PostgreSQL/SQLServer)
  edition?: "standard" | "enterprise" | "web";  // SQL Server only
  nodeCount: number;      // Number of nodes (primary + secondary + read-only)
  storageGB: number;      // Storage space in GB
  runningHoursPerMonth?: number;  // For payg: hours per month (default 720)
  // Redis-specific
  redisMemoryGiB?: number;       // Memory per node (Redis only)
  redisShards?: number;         // Number of shards (Redis only)
  redisShardingEnabled?: boolean; // Sharding cluster enabled (Redis only)
}

export interface RDSCalculationResult {
  engine: RDSEngine;
  billingMode: RDSBillingMode;
  spec: string;
  vcpu: number;
  memoryGB: number;
  nodeCount: number;
  storageGB: number;
  nodeMonthly: number;       // Instance spec cost (all nodes)
  storageMonthly: number;    // Storage cost
  totalMonthly: number;      // nodeMonthly + storageMonthly
  totalYearly: number;
  docUrl: string;
  label: string;
}

export function calculateRDSCost(input: RDSCalculationInput): RDSCalculationResult {
  const hoursPerMonth = input.runningHoursPerMonth || 720;
  let nodeMonthly = 0;
  let vcpu = 0;
  let memoryGB = 0;
  let storageMonthly = 0;
  let label = "";
  let docUrl = "";

  if (input.engine === "redis") {
    // Redis: billed by GiB per node per shard
    const memGiB = input.redisMemoryGiB || 2;
    const shards = input.redisShards || 1;
    const nodes = input.nodeCount;
    const sharded = input.redisShardingEnabled || false;
    const pricePerGiBPerHour = sharded ? rdsRedisSpecs.paygPerGiBPerHourSharded : rdsRedisSpecs.paygPerGiBPerHour;
    const pricePerGiBPerMonth = sharded ? rdsRedisSpecs.subscriptionPerGiBPerMonthSharded : rdsRedisSpecs.subscriptionPerGiBPerMonth;

    if (input.billingMode === "payg") {
      nodeMonthly = pricePerGiBPerHour * memGiB * nodes * shards * hoursPerMonth;
    } else {
      nodeMonthly = pricePerGiBPerMonth * memGiB * nodes * shards;
    }
    vcpu = 0; // Redis doesn't expose vCPU directly
    memoryGB = memGiB * nodes * shards;
    label = rdsRedisSpecs.label;
    docUrl = rdsRedisSpecs.docUrl;
    storageMonthly = 0; // Redis storage is included in node
  } else {
    // MySQL, PostgreSQL, SQL Server
    let specList: Array<{ spec: string; vcpu: number; memoryGB: number; paygPerHour: number; subscriptionPerMonth: number }> = [];
    let storagePayg = 0;
    let storageSub = 0;

    if (input.engine === "mysql") {
      specList = rdsMySQLSpecs.specs;
      storagePayg = rdsMySQLSpecs.storagePaygPerGBPerHour;
      storageSub = rdsMySQLSpecs.storageSubscriptionPerGBPerMonth;
      label = rdsMySQLSpecs.label;
      docUrl = rdsMySQLSpecs.docUrl;
    } else if (input.engine === "postgresql") {
      specList = rdsPostgreSQLSpecs.specs;
      storagePayg = rdsPostgreSQLSpecs.storagePaygPerGBPerHour;
      storageSub = rdsPostgreSQLSpecs.storageSubscriptionPerGBPerMonth;
      label = rdsPostgreSQLSpecs.label;
      docUrl = rdsPostgreSQLSpecs.docUrl;
    } else if (input.engine === "sqlserver") {
      const edition = input.edition || "standard";
      const editionData = rdsSQLServerSpecs.editions[edition];
      specList = editionData.specs;
      storagePayg = rdsSQLServerSpecs.storagePaygPerGBPerHour;
      storageSub = rdsSQLServerSpecs.storageSubscriptionPerGBPerMonth;
      label = `${rdsSQLServerSpecs.label} - ${editionData.label}`;
      docUrl = rdsSQLServerSpecs.docUrl;
    }

    const specData = specList.find((s) => s.spec === input.spec);
    if (specData) {
      vcpu = specData.vcpu;
      memoryGB = specData.memoryGB;
      if (input.billingMode === "payg") {
        nodeMonthly = specData.paygPerHour * input.nodeCount * hoursPerMonth;
        storageMonthly = storagePayg * input.storageGB * hoursPerMonth;
      } else {
        nodeMonthly = specData.subscriptionPerMonth * input.nodeCount;
        storageMonthly = storageSub * input.storageGB;
      }
    }
  }

  const totalMonthly = nodeMonthly + storageMonthly;

  return {
    engine: input.engine,
    billingMode: input.billingMode,
    spec: input.spec || "redis",
    vcpu,
    memoryGB,
    nodeCount: input.nodeCount,
    storageGB: input.storageGB,
    nodeMonthly,
    storageMonthly,
    totalMonthly,
    totalYearly: totalMonthly * 12,
    docUrl,
    label,
  };
}

// ==================== Infrastructure Services Pricing ====================

export const INFRA_SERVICE_PRICING = {
  natGateway: {
    instanceHourly: 0.1955,
    cuUnitPrice: 0.1955,
    // CU coefficients
    newConnPerCU: 1000,
    concurrentConnPerCU: 10000,
    dataPerCU: 1, // GB
    // Subscription specs (monthly)
    specs: {
      small: 145.45,
      medium: 290.90,
      large: 581.80,
    },
  },
  vpnGateway: {
    ipsecInstanceHourly: 0.42,
    sslInstanceHourly: 0.42,
    sslSpecFeeHourly: 0.10,
    bandwidthHourlyPerMbps: 0.159, // $1.59 for 10Mbps → $0.159 per Mbps
  },
  ipsecVPN: {
    instanceHourly: 0.328,
    dataFeePerGB: 0.80,
  },
  nlb: {
    packages: {
      small1: { lcu: 5000, price: 24.50 },
      small2: { lcu: 10000, price: 49.00 },
      medium: { lcu: 50000, price: 240.00 },
      large: { lcu: 100000, price: 475.00 },
    },
  },
  clb: {
    instanceHourly: 0.006,
    lcuUnitPrice: 0.006,
    specs: {
      small1: 54.00,
      small2: 108.00,
      medium: 324.00,
      large: 648.00,
    },
  },
  alb: {
    instanceHourly: 0.007,
    lcuUnitPrice: 0.007,
  },
} as const;

/** Calculate monthly cost for infrastructure services */
export function calcInfraServiceMonthly(config: InfraServiceConfig): { name: string; monthly: number; desc: string }[] {
  const results: { name: string; monthly: number; desc: string }[] = [];
  const HOURS = 744;

  // NAT Gateway
  if (config.natGateway.enabled) {
    let monthly: number;
    let desc: string;
    if (config.natGateway.billingMode === "subscription" && config.natGateway.spec) {
      monthly = INFRA_SERVICE_PRICING.natGateway.specs[config.natGateway.spec];
      desc = `NAT Gateway (Subscription, ${config.natGateway.spec})`;
    } else {
      const instanceFee = INFRA_SERVICE_PRICING.natGateway.instanceHourly * HOURS;
      const newConnCU = (config.natGateway.newConnPerSec || 1000) / INFRA_SERVICE_PRICING.natGateway.newConnPerCU;
      const concurrentCU = (config.natGateway.concurrentConn || 10000) / INFRA_SERVICE_PRICING.natGateway.concurrentConnPerCU;
      const dataCU = (config.natGateway.dataGB || 10) / INFRA_SERVICE_PRICING.natGateway.dataPerCU;
      const cuCount = Math.max(newConnCU, concurrentCU, dataCU);
      const cuFee = INFRA_SERVICE_PRICING.natGateway.cuUnitPrice * cuCount * (HOURS / 1); // CU is per hour
      monthly = instanceFee + cuFee;
      desc = `NAT Gateway (Pay-by-CU, ${config.natGateway.newConnPerSec || 1000} CPS, ${(config.natGateway.concurrentConn || 10000).toLocaleString()} conn, ${config.natGateway.dataGB || 10}GB)`;
    }
    results.push({ name: "NAT Gateway", monthly, desc });
  }

  // VPN Gateway
  if (config.vpnGateway.enabled) {
    const ipsec = config.vpnGateway.enableIPsec ? INFRA_SERVICE_PRICING.vpnGateway.ipsecInstanceHourly : 0;
    const ssl = config.vpnGateway.enableSSL ? INFRA_SERVICE_PRICING.vpnGateway.sslInstanceHourly : 0;
    const sslSpec = config.vpnGateway.enableSSL ? INFRA_SERVICE_PRICING.vpnGateway.sslSpecFeeHourly : 0;
    const bandwidth = INFRA_SERVICE_PRICING.vpnGateway.bandwidthHourlyPerMbps * config.vpnGateway.bandwidthMbps;
    const monthly = (ipsec + ssl + sslSpec + bandwidth) * HOURS;
    const desc = `VPN Gateway (${config.vpnGateway.bandwidthMbps}Mbps${config.vpnGateway.enableIPsec ? ", IPsec" : ""}${config.vpnGateway.enableSSL ? ", SSL" : ""})`;
    results.push({ name: "VPN Gateway", monthly, desc });
  }

  // IPSec VPN (via TR)
  if (config.ipsecVPN.enabled) {
    const instanceFee = INFRA_SERVICE_PRICING.ipsecVPN.instanceHourly * HOURS;
    const dataFee = INFRA_SERVICE_PRICING.ipsecVPN.dataFeePerGB * config.ipsecVPN.dataGB;
    const monthly = instanceFee + dataFee;
    const desc = `IPSec VPN (${config.ipsecVPN.dataGB}GB data)`;
    results.push({ name: "IPSec VPN", monthly, desc });
  }

  // NLB
  if (config.nlb.enabled) {
    const pkg = INFRA_SERVICE_PRICING.nlb.packages[config.nlb.packageType];
    results.push({ name: "NLB", monthly: pkg.price, desc: `NLB (${pkg.lcu.toLocaleString()} LCU, ${config.nlb.packageType})` });
  }

  // CLB
  if (config.clb.enabled) {
    let monthly: number;
    let desc: string;
    if (config.clb.billingMode === "subscription" && config.clb.spec) {
      monthly = INFRA_SERVICE_PRICING.clb.specs[config.clb.spec];
      desc = `CLB (Subscription, ${config.clb.spec})`;
    } else {
      const instanceFee = INFRA_SERVICE_PRICING.clb.instanceHourly * HOURS;
      const lcuFee = INFRA_SERVICE_PRICING.clb.lcuUnitPrice * (config.clb.lcuCount || 10);
      monthly = instanceFee + lcuFee;
      desc = `CLB (Pay-by-CU, ${config.clb.lcuCount || 10} LCU/hr)`;
    }
    results.push({ name: "CLB", monthly, desc });
  }

  // ALB
  if (config.alb.enabled) {
    const instanceFee = INFRA_SERVICE_PRICING.alb.instanceHourly * HOURS;
    const lcuFee = INFRA_SERVICE_PRICING.alb.lcuUnitPrice * config.alb.lcuCount * HOURS;
    const monthly = instanceFee + lcuFee;
    const desc = `ALB (${config.alb.lcuCount} LCU/hr)`;
    results.push({ name: "ALB", monthly, desc });
  }

  return results;
}

// ==================== Add-ons Pricing (from BytePlus docs) ====================

export const ADDONS_PRICING = {
  ebs: {
    // ESSD PL0: $0.000182/GiB/hr → $0.0762/GiB/mo (official Jakarta pricing)
    // ESSD PL1: ~2x PL0 (standard ESSD tier ratio)
    // ESSD PL2: ~3x PL0 (standard ESSD tier ratio)
    // FlexPL: $0.000362/GiB/hr → $0.1519/GiB/mo
    paygPerGBHour: { PL0: 0.000182, PL1: 0.000364, PL2: 0.000546, FlexPL: 0.000362 },
    subsPerGBMonth: { PL0: 0.0762, PL1: 0.1524, PL2: 0.2286, FlexPL: 0.1519 },
  },
  filenas: {
    // FileNAS only supports PAYG, only Extreme tier: $0.46/GiB/month
    // Source: https://docs.byteplus.com/en/docs/nas/Billing-overview
    paygPerGBHour: { Extreme: 0.000639 },
    subsPerGBMonth: { Extreme: 0.46 },
  },
  tos: {
    // Standard: $0.0170/GB/mo storage, $0.0800/GB egress (official Jakarta pricing)
    // Infrequent: $0.0150/GB/mo storage, $0.0800/GB egress
    // Archive: $0.0045/GB/mo storage, $0.0800/GB egress
    // Source: https://www.byteplus.com/en/pricing?product=TOS&tab=1
    paygStoragePerGB: { Standard: 0.0170, Infrequent: 0.0150, Archive: 0.0045 },
    paygEgressPerGB: 0.0800,
    subsStoragePerGB: { Standard: 0.0170, Infrequent: 0.0150, Archive: 0.0045 },
    subsEgressPerGB: 0.0800,
  },
  nat: {
    // Pay-by-CU: instance $0.1955/hr, CU $0.1955/CU
    instanceHourly: 0.1955,
    cuUnitPrice: 0.1955,
    newConnPerCU: 1000,
    concurrentConnPerCU: 10000,
    dataPerCU: 1,
    // Subscription specs (monthly)
    subsSpecs: { small: 145.45, medium: 290.90, large: 581.80 },
  },
  vpn: {
    // PAYG: IPsec $0.42/hr, SSL $0.42/hr, SSL spec $0.10/hr, bandwidth $0.159/hr/Mbps
    ipsecHourly: 0.42,
    sslHourly: 0.42,
    sslSpecHourly: 0.10,
    bandwidthHourlyPerMbps: 0.159,
    // Subscription (monthly, 10Mbps example): IPsec $250/mo, bandwidth $525/mo
    subsIpsecMonthly: 250.00,
    subsBandwidthMonthlyPerMbps: 52.50,
  },
  lb: {
    nlb: {
      // Resource packages (monthly)
      packages: { small1: { lcu: 5000, price: 24.50 }, small2: { lcu: 10000, price: 49.00 }, medium: { lcu: 50000, price: 240.00 }, large: { lcu: 100000, price: 475.00 } },
    },
    clb: {
      // PAYG: instance $0.006/hr, LCU $0.006/LCU
      instanceHourly: 0.006,
      lcuUnitPrice: 0.006,
      // Subscription specs (monthly)
      subsSpecs: { small1: 54.00, small2: 108.00, medium: 324.00, large: 648.00 },
    },
    alb: {
      // PAYG: instance $0.007/hr, LCU $0.007/LCU/hr
      instanceHourly: 0.007,
      lcuUnitPrice: 0.007,
    },
  },
} as const;

/** Calculate monthly cost for a single add-on */
export function calcAddonCost(addon: string, config: any): { name: string; billingMode: string; usage: string; unitPrice: string; monthly: number } {
  const HOURS = 744;

  switch (addon) {
    case "ebs": {
      const spec = config.spec;
      if (config.billingMode === "subs") {
        const price = ADDONS_PRICING.ebs.subsPerGBMonth[spec as keyof typeof ADDONS_PRICING.ebs.subsPerGBMonth];
        return { name: "EBS", billingMode: "Subscription", usage: `${config.sizeGB} GB (${spec})`, unitPrice: `$${price.toFixed(5)}/GB/mo`, monthly: price * config.sizeGB };
      } else {
        const price = ADDONS_PRICING.ebs.paygPerGBHour[spec as keyof typeof ADDONS_PRICING.ebs.paygPerGBHour];
        return { name: "EBS", billingMode: "PAYG", usage: `${config.sizeGB} GB (${spec})`, unitPrice: `$${price.toFixed(7)}/GB/hr`, monthly: price * config.sizeGB * HOURS };
      }
    }
    case "filenas": {
      const spec = config.spec;
      if (config.billingMode === "subs") {
        const price = ADDONS_PRICING.filenas.subsPerGBMonth[spec as keyof typeof ADDONS_PRICING.filenas.subsPerGBMonth];
        return { name: "FileNAS", billingMode: "Subscription", usage: `${config.sizeGB} GB (${spec})`, unitPrice: `$${price.toFixed(5)}/GB/mo`, monthly: price * config.sizeGB };
      } else {
        const price = ADDONS_PRICING.filenas.paygPerGBHour[spec as keyof typeof ADDONS_PRICING.filenas.paygPerGBHour];
        return { name: "FileNAS", billingMode: "PAYG", usage: `${config.sizeGB} GB (${spec})`, unitPrice: `$${price.toFixed(6)}/GB/hr`, monthly: price * config.sizeGB * HOURS };
      }
    }
    case "tos": {
      const cls = config.storageClass;
      if (config.billingMode === "subs") {
        const storagePrice = ADDONS_PRICING.tos.subsStoragePerGB[cls as keyof typeof ADDONS_PRICING.tos.subsStoragePerGB];
        const egressPrice = ADDONS_PRICING.tos.subsEgressPerGB;
        return { name: "TOS", billingMode: "Subscription", usage: `${config.storageGB} GB storage, ${config.egressGB} GB egress (${cls})`, unitPrice: `$${storagePrice.toFixed(4)}/GB storage + $${egressPrice.toFixed(4)}/GB egress`, monthly: storagePrice * config.storageGB + egressPrice * config.egressGB };
      } else {
        const storagePrice = ADDONS_PRICING.tos.paygStoragePerGB[cls as keyof typeof ADDONS_PRICING.tos.paygStoragePerGB];
        const egressPrice = ADDONS_PRICING.tos.paygEgressPerGB;
        return { name: "TOS", billingMode: "PAYG", usage: `${config.storageGB} GB storage, ${config.egressGB} GB egress (${cls})`, unitPrice: `$${storagePrice.toFixed(4)}/GB storage + $${egressPrice.toFixed(4)}/GB egress`, monthly: storagePrice * config.storageGB + egressPrice * config.egressGB };
      }
    }
    case "nat": {
      if (config.billingMode === "subs") {
        const price = ADDONS_PRICING.nat.subsSpecs[config.spec as keyof typeof ADDONS_PRICING.nat.subsSpecs];
        return { name: "NAT Gateway", billingMode: "Subscription", usage: `Spec: ${config.spec}`, unitPrice: `$${price.toFixed(2)}/mo`, monthly: price };
      } else {
        const instanceFee = ADDONS_PRICING.nat.instanceHourly * HOURS;
        const newConnCU = config.newConnPerSec / ADDONS_PRICING.nat.newConnPerCU;
        const concurrentCU = config.concurrentConn / ADDONS_PRICING.nat.concurrentConnPerCU;
        const dataCU = config.dataGB / ADDONS_PRICING.nat.dataPerCU;
        const cuCount = Math.max(newConnCU, concurrentCU, dataCU);
        const cuFee = ADDONS_PRICING.nat.cuUnitPrice * cuCount;
        return { name: "NAT Gateway", billingMode: "PAYG", usage: `${config.newConnPerSec} CPS, ${config.concurrentConn} conn, ${config.dataGB}GB`, unitPrice: `$${ADDONS_PRICING.nat.instanceHourly}/hr + $${ADDONS_PRICING.nat.cuUnitPrice}/CU`, monthly: instanceFee + cuFee };
      }
    }
    case "vpn": {
      if (config.billingMode === "subs") {
        const ipsec = config.enableIPsec ? ADDONS_PRICING.vpn.subsIpsecMonthly : 0;
        const bandwidth = ADDONS_PRICING.vpn.subsBandwidthMonthlyPerMbps * config.bandwidthMbps;
        return { name: "VPN Gateway", billingMode: "Subscription", usage: `${config.bandwidthMbps}Mbps${config.enableIPsec ? ", IPsec" : ""}${config.enableSSL ? ", SSL" : ""}`, unitPrice: `$${ADDONS_PRICING.vpn.subsIpsecMonthly}/mo IPsec + $${ADDONS_PRICING.vpn.subsBandwidthMonthlyPerMbps}/Mbps/mo`, monthly: ipsec + bandwidth };
      } else {
        const ipsec = config.enableIPsec ? ADDONS_PRICING.vpn.ipsecHourly : 0;
        const ssl = config.enableSSL ? ADDONS_PRICING.vpn.sslHourly + ADDONS_PRICING.vpn.sslSpecHourly : 0;
        const bandwidth = ADDONS_PRICING.vpn.bandwidthHourlyPerMbps * config.bandwidthMbps;
        return { name: "VPN Gateway", billingMode: "PAYG", usage: `${config.bandwidthMbps}Mbps${config.enableIPsec ? ", IPsec" : ""}${config.enableSSL ? ", SSL" : ""}`, unitPrice: `$${ADDONS_PRICING.vpn.ipsecHourly}/hr IPsec + $${ADDONS_PRICING.vpn.bandwidthHourlyPerMbps}/Mbps/hr`, monthly: (ipsec + ssl + bandwidth) * HOURS };
      }
    }
    case "lb": {
      const type = config.type;
      if (type === "nlb") {
        const pkg = ADDONS_PRICING.lb.nlb.packages[config.spec as keyof typeof ADDONS_PRICING.lb.nlb.packages];
        return { name: "NLB", billingMode: "Package", usage: `${pkg.lcu.toLocaleString()} LCU`, unitPrice: `$${pkg.price.toFixed(2)}/mo`, monthly: pkg.price };
      } else if (type === "clb") {
        if (config.billingMode === "subs") {
          const price = ADDONS_PRICING.lb.clb.subsSpecs[config.spec as keyof typeof ADDONS_PRICING.lb.clb.subsSpecs];
          return { name: "CLB", billingMode: "Subscription", usage: `Spec: ${config.spec}`, unitPrice: `$${price.toFixed(2)}/mo`, monthly: price };
        } else {
          const instanceFee = ADDONS_PRICING.lb.clb.instanceHourly * HOURS;
          const lcuFee = ADDONS_PRICING.lb.clb.lcuUnitPrice * config.lcuCount;
          return { name: "CLB", billingMode: "PAYG", usage: `${config.lcuCount} LCU/hr`, unitPrice: `$${ADDONS_PRICING.lb.clb.instanceHourly}/hr + $${ADDONS_PRICING.lb.clb.lcuUnitPrice}/LCU`, monthly: instanceFee + lcuFee };
        }
      } else {
        // ALB
        const instanceFee = ADDONS_PRICING.lb.alb.instanceHourly * HOURS;
        const lcuFee = ADDONS_PRICING.lb.alb.lcuUnitPrice * config.lcuCount * HOURS;
        return { name: "ALB", billingMode: "PAYG", usage: `${config.lcuCount} LCU/hr`, unitPrice: `$${ADDONS_PRICING.lb.alb.instanceHourly}/hr + $${ADDONS_PRICING.lb.alb.lcuUnitPrice}/LCU/hr`, monthly: instanceFee + lcuFee };
      }
    }
    default:
      return { name: addon, billingMode: "", usage: "", unitPrice: "", monthly: 0 };
  }
}

/** Calculate all selected add-ons costs */
export function calcAllAddons(selection: any): { name: string; billingMode: string; usage: string; unitPrice: string; monthly: number }[] {
  const results: { name: string; billingMode: string; usage: string; unitPrice: string; monthly: number }[] = [];
  const addonMap = [
    { key: "ebs", config: selection.ebs },
    { key: "filenas", config: selection.filenas },
    { key: "tos", config: selection.tos },
    { key: "nat", config: selection.nat },
    { key: "vpn", config: selection.vpn },
    { key: "lb", config: selection.lb },
  ];
  for (const { key, config } of addonMap) {
    if (config.enabled) {
      results.push(calcAddonCost(key, config));
    }
  }
  return results;
}
