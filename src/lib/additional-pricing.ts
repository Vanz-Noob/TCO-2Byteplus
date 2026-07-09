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

export const eipPricing: EIPPricing[] = [
  {
    mode: "bandwidth",
    label: "Pay-by-bandwidth",
    paygPerUnitPerHour: 0.0125,
    subscriptionPerMbpsPerMonth: 7.5,
  },
  {
    mode: "traffic",
    label: "Pay-by-traffic",
    paygPerUnitPerHour: 0.081,  // USD per GB transferred
    subscriptionPerMbpsPerMonth: 0,
  },
];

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
