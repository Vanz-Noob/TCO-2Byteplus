// Byteplus ECS additional pricing catalog (Disk, OS/Image, EIP, Snapshot)
// Prices in USD, based on official Byteplus pricing page
// Source: https://www.byteplus.com/en/pricing?product=volume&tab=1 (updated 2026-07-09)

// ==================== VOLUME (DISK) PRICING ====================
export type VolumeType = "ESSD_PL0" | "ESSD_PL1" | "ESSD_PL2" | "ESSD_FlexPL" | "TSSD_TL0" | "PTSSD";

export interface VolumePricing {
  type: VolumeType;
  label: string;
  description: string;
  paygPerGiBPerHour: number;   // USD/GiB/hour
  subscriptionPerGiBPerMonth: number; // USD/GiB/month
}

// Region: Asia Pacific (Jakarta) — representative APAC pricing
export const volumePricing: VolumePricing[] = [
  {
    type: "ESSD_PL0",
    label: "ESSD PL0",
    description: "Entry-level SSD, basic workloads (20GB-32TB)",
    paygPerGiBPerHour: 0.000182,
    subscriptionPerGiBPerMonth: 0.0762,
  },
  {
    type: "ESSD_PL1",
    label: "ESSD PL1",
    description: "Standard SSD, general workloads (not listed on current pricing page)",
    paygPerGiBPerHour: 0.0000833,
    subscriptionPerGiBPerMonth: 0.06,
  },
  {
    type: "ESSD_PL2",
    label: "ESSD PL2",
    description: "High-performance SSD, databases (not listed on current pricing page)",
    paygPerGiBPerHour: 0.0001667,
    subscriptionPerGiBPerMonth: 0.12,
  },
  {
    type: "ESSD_FlexPL",
    label: "ESSD FlexPL",
    description: "Flexible performance SSD, 100K IOPS/1000MBps (20GB-32TB)",
    paygPerGiBPerHour: 0.000362,
    subscriptionPerGiBPerMonth: 0.1519,
  },
  {
    type: "TSSD_TL0",
    label: "Throughput SSD (TSSD_TL0)",
    description: "High-throughput, big data workloads (40GB-32TB)",
    paygPerGiBPerHour: 0.0003143,
    subscriptionPerGiBPerMonth: 0.15,
  },
  {
    type: "PTSSD",
    label: "Ultra SSD (PTSSD)",
    description: "Ultra-high performance, latency-sensitive (not listed on current pricing page)",
    paygPerGiBPerHour: 0.0004167,
    subscriptionPerGiBPerMonth: 0.30,
  },
];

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

// EIP pricing updated per documentation
// Source: https://docs.byteplus.com/en/docs/eip/Pay-as-you-go
// Source: https://www.byteplus.com/en/pricing?product=EIP&tab=1
export const eipPricing: EIPPricing[] = [
  {
    // Pay-by-bandwidth: Subscription mode, charge per Mbps/month
    // ~$11.5/mo per Mbps (from Byteplus pricing page for BGP multi-line)
    mode: "bandwidth",
    label: "Pay-by-bandwidth (Subscription)",
    paygPerUnitPerHour: 0.0125,           // PAYG fallback per Mbps/hr
    subscriptionPerMbpsPerMonth: 11.5,    // USD per Mbps/month (Subscription)
  },
  {
    // Pay-by-data-transfer: PAYG mode, charge per GB egress + IP config fee
    // IP config fee: $0.02/hr (waived if quota < 1000)
    // Data transfer: ~$0.081/GB egress
    mode: "traffic",
    label: "Pay-by-data-transfer (PAYG)",
    paygPerUnitPerHour: 0.081,   // USD per GB egress
    subscriptionPerMbpsPerMonth: 0,
  },
];

// EIP additional constants
export const eipIpConfigFeePerHour = 0.02; // USD/hour IP config fee (waived if associated)
export const eipDefaultEgressGB = 50;       // Default egress 50 GB/mo
export const eipDefaultBandwidthMbps = 200; // Default bandwidth 200 Mbps

// ==================== SNAPSHOT PRICING ====================
// Source: https://www.byteplus.com/en/pricing?product=volume&tab=1
export const snapshotPricingPerGiBPerHour = 0.000023611; // USD/GiB/hour
export const snapshotPricingPerGiBPerMonth = snapshotPricingPerGiBPerHour * 24 * 30; // ~$0.017/GiB/month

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

// VPC (Virtual Private Cloud) - FREE
// Source: https://docs.byteplus.com/en/docs/vpc/Billing
export const vpcPricing = {
  label: "Virtual Private Cloud (VPC)",
  monthlyBase: 0,
  description: "VPC, Subnet, Route Table, Security Group, Network ACL - all free. Flow Log & Traffic Mirror have separate billing.",
  docUrl: "https://docs.byteplus.com/en/docs/vpc/Billing",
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
export const fileNasPricing = {
  label: "FileNAS",
  perGiBPerMonth: 0.02917,         // USD per GiB/month (General purpose NAS)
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
