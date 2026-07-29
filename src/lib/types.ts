import type { VCIInstanceFamily, RDSEngine, RDSBillingMode } from "./additional-pricing";

export type CloudProvider = "aws" | "gcp" | "azure";
export type VolumeType = "ESSD_PL0" | "ESSD_FlexPL" | "TSSD_TL0";
export type OSType = "Linux" | "Windows" | "RHEL" | "SUSE";
export type EIPBillingMode = "bandwidth" | "traffic";
export type ProcessorPreference = "intel" | "amd" | "any";
export type TOSStorageClass = "standard" | "standard_ma" | "ia" | "ia_ma" | "archive_ir" | "archive_ir_ma" | "archive";

export interface InstanceSpec {
  provider: CloudProvider;
  instanceType: string;
  vcpu: number;
  memoryGB: number;
  storageGB?: number;
  region?: string;
  pricePerHour: number;
  pricePerMonth: number;
  category: string;
  os?: OSType;  // OS per instance
  description?: string;
  // Per-instance disk overrides (from LLM/AI input)
  systemDiskSizeGB?: number;
  dataDiskSizeGB?: number;
  dataDiskCount?: number;
}

export interface ByteplusMatch {
  instanceType: string;
  vcpu: number;
  memoryGB: number;
  category: string;
  processor: string;
  pricePerHour: number;
  pricePerMonth: number;
  priceYearly1: number;
  priceYearly3: number;
  region: string;
}

// Per-instance add-on configuration
export interface InstanceAddOnConfig {
  osType: OSType;
  processorPreference: ProcessorPreference;
  systemDiskType: VolumeType;
  systemDiskSizeGB: number;
  dataDiskType: VolumeType;
  dataDiskSizeGB: number;
  dataDiskCount: number;
  eipEnabled: boolean;       // default: false
  eipMode: EIPBillingMode;   // "bandwidth" = pay-by-bandwidth, "traffic" = pay-by-data-transfer
  eipBandwidthMbps: number;  // Max bandwidth (Mbps)
  eipEgressGB: number;       // Monthly egress data (GB) for traffic mode
  snapshotEnabled: boolean;
  snapshotSizeGB: number;
}

// Global default add-on config (applied to all instances)
// Default: no EIP, no data disk (EBS), no snapshot - pure compute only
export const DEFAULT_ADDONS: InstanceAddOnConfig = {
  osType: "Linux",
  processorPreference: "any",
  systemDiskType: "ESSD_PL0",
  systemDiskSizeGB: 40,
  dataDiskType: "ESSD_PL0",
  dataDiskSizeGB: 0,
  dataDiskCount: 0,
  eipEnabled: false,
  eipMode: "traffic",
  eipBandwidthMbps: 200,
  eipEgressGB: 50,
  snapshotEnabled: false,
  snapshotSizeGB: 0,
};

export interface AddOnCosts {
  systemDiskMonthly: number;
  dataDiskMonthly: number;
  osMonthly: number;
  eipMonthly: number;
  snapshotMonthly: number;
  totalAddOnsMonthly: number;
}

export interface TCOComparison {
  sourceInstance: InstanceSpec;
  matchedByteplus: ByteplusMatch;
  instanceAddOn: InstanceAddOnConfig;  // per-instance add-on config
  addOnCosts: AddOnCosts;
  computeMonthlySavings: number;
  monthlySavings: number;
  yearlySavings: number;
  savingsPercent: number;
  matchQuality: "exact" | "close" | "upsized";
}

export interface TCOResult {
  provider: CloudProvider;
  targetRegion: string;
  defaultAddOns: InstanceAddOnConfig;  // global defaults
  tosConfig: ObjectStorageConfig;      // object storage config
  comparisons: TCOComparison[];
  totalSourceMonthly: number;
  totalByteplusMonthly: number;
  totalByteplusComputeMonthly: number;
  totalByteplusAddOnsMonthly: number;
  tosMonthlyCost: number;             // object storage monthly cost
  totalMonthlySavings: number;
  totalYearlySavings: number;
  totalSavingsPercent: number;
  totalByteplusYearly1: number;
  totalByteplusYearly3: number;
}

// LLM follow-up question
export interface FollowUpQuestion {
  question: string;
  options: string[];
  field: string;  // which field this affects
}

// Object Storage (TOS) configuration
export interface ObjectStorageConfig {
  enabled: boolean;
  storageClass: TOSStorageClass;
  capacityGiB: number;        // storage capacity in GiB
  outboundGB: number;         // monthly outbound data transfer to internet (GB)
  requestsPer10K: number;     // monthly API requests (in 10,000s)
}

export const DEFAULT_TOS_CONFIG: ObjectStorageConfig = {
  enabled: false,
  storageClass: "standard",
  capacityGiB: 100,
  outboundGB: 0,
  requestsPer10K: 0,
};

// BOM selection item (for BOM-only mode without source cloud)
export interface BOMSelection {
  instanceType: string;  // Byteplus instance type (e.g., "ecs.g3i.large")
  count: number;
  billingType?: "payg" | "subscription";  // PAYG or Subscription (default: payg)
  diskEnabled?: boolean;    // Disk on/off (default: false - no disk)
  systemDiskType?: VolumeType;
  systemDiskSizeGB?: number;
  dataDiskType?: VolumeType;
  dataDiskSizeGB?: number;
  dataDiskCount?: number;
  snapshotEnabled?: boolean;
  snapshotSizeGB?: number;
  // EIP granular settings
  eipEnabled?: boolean;         // EIP on/off for this instance
  eipBillingMode?: "payg" | "subscription";  // PAYG or Subscription
  eipMetering?: "traffic" | "bandwidth";  // Pay-by-data-transfer or Pay-by-bandwidth
  eipBandwidthMbps?: number;    // Max bandwidth (1-1000 Mbps)
  eipEgressGB?: number;        // Monthly egress (GB) for traffic mode
  osType?: OSType;
  /** Custom PAYG hours per month (default: 744 = 24h×31d). Only applies when billingType="payg". */
  customHoursPerMonth?: number;
}

/** Standalone infrastructure service sizing config (Others section) */
export interface InfraServiceConfig {
  natGateway: {
    enabled: boolean;
    billingMode: "payg" | "subscription";
    spec?: "small" | "medium" | "large"; // for subscription
    newConnPerSec?: number;   // for PAYG CU calculation
    concurrentConn?: number;  // for PAYG CU calculation
    dataGB?: number;          // for PAYG CU calculation
  };
  vpnGateway: {
    enabled: boolean;
    bandwidthMbps: number;
    enableIPsec: boolean;
    enableSSL: boolean;
    sslMaxConnections?: number;
    billingMode: "payg" | "subscription";
  };
  ipsecVPN: {
    enabled: boolean;
    dataGB: number;
  };
  nlb: {
    enabled: boolean;
    packageType: "small1" | "small2" | "medium" | "large";
  };
  clb: {
    enabled: boolean;
    billingMode: "payg" | "subscription";
    spec?: "small1" | "small2" | "medium" | "large"; // for subscription
    lcuCount?: number; // for PAYG
  };
  alb: {
    enabled: boolean;
    lcuCount: number; // estimated LCU per hour
  };
}

// ==================== VKE / VCI (CONTAINER) TYPES ====================

// VCI workload specification (one container app)
export interface VCIWorkload {
  id: string;
  name: string;                // workload name (e.g., "web-frontend", "api-server")
  family: VCIInstanceFamily;    // vci.u1 or vci.n3i
  vcpu: number;                 // vCPU per container instance
  memoryGB: number;            // Memory (GiB) per container instance
  replicas: number;             // Number of container instances (pods/replicas)
  runningHoursPerDay: number;  // Hours container runs per day (default 24 = always-on)
  daysPerMonth: number;        // Days per month (default 30)
}

// VKE infrastructure add-ons - all billing services used by VKE
// Source: https://docs.byteplus.com/en/docs/vke/Billing
export interface VKEInfraConfig {
  // Compute mode: VCI (serverless) or ECS (worker nodes)
  vkeComputeMode: "vci" | "ecs";
  vkeClusterCount: number;              // Number of VKE cluster instances ($0.09/hr each)

  // ECS node selections (when vkeComputeMode === "ecs")
  vkeNodeSelections: BOMSelection[];   // ECS instances selected as worker nodes

  // NAT Gateway (Pay-by-CU)
  natGatewayEnabled: boolean;
  natGatewayNewConnPerSec: number;
  natGatewayConcurrentConn: number;
  natGatewayDataGB: number;

  // CLB (Cloud Load Balancer)
  clbEnabled: boolean;
  clbSpec: "small" | "medium" | "large";

  // EIP (Elastic IP)
  eipEnabled: boolean;
  eipBandwidthMbps: number;       // Max bandwidth (Mbps) for pay-by-bandwidth mode
  eipEgressGB: number;             // Monthly egress data (GB) for pay-by-data-transfer mode
  eipBillingMode: "bandwidth" | "traffic";  // EIP billing mode

  // Container Registry (CR)
  crEnabled: boolean;
  crStorageGiB: number;
  crPublicTrafficGB: number;

  // EBS (Elastic Block Storage)
  ebsEnabled: boolean;
  ebsType: VolumeType;
  ebsSizeGB: number;

  // TLS (Torch Log Service)
  tlsEnabled: boolean;
  tlsWriteGB: number;                   // Monthly log write (GB)
  tlsStorageGiB: number;               // Log storage (GiB)

  // FileNAS
  nasEnabled: boolean;
  nasSizeGiB: number;                   // NAS storage (GiB)

  // VMP (Prometheus monitoring)
  vmpEnabled: boolean;
  vmpSamplesMillion: number;            // Monthly samples (millions)

  // VPC - always free
}

export const DEFAULT_VKE_INFRA: VKEInfraConfig = {
  vkeComputeMode: "vci",
  vkeClusterCount: 1,
  vkeNodeSelections: [],
  natGatewayEnabled: true,
  natGatewayNewConnPerSec: 100,
  natGatewayConcurrentConn: 1000,
  natGatewayDataGB: 100,
  clbEnabled: true,
  clbSpec: "small",
  eipEnabled: true,
  eipBandwidthMbps: 200,
  eipEgressGB: 50,
  eipBillingMode: "traffic",
  crEnabled: false,
  crStorageGiB: 50,
  crPublicTrafficGB: 0,
  ebsEnabled: false,
  ebsType: "ESSD_PL0",
  ebsSizeGB: 100,
  tlsEnabled: false,
  tlsWriteGB: 10,
  tlsStorageGiB: 50,
  nasEnabled: false,
  nasSizeGiB: 100,
  vmpEnabled: false,
  vmpSamplesMillion: 10,
};

// VCI cost result per workload
export interface VCIWorkloadResult {
  workload: VCIWorkload;
  vcpuCostMonthly: number;
  memoryCostMonthly: number;
  totalMonthlyPerInstance: number;
  totalMonthly: number;        // for all replicas
  hourlyPerInstance: number;
  effectiveHoursPerMonth: number;
}

// VCI total result
export interface VCIResult {
  workloads: VCIWorkloadResult[];
  ecsNodeResults?: ByteplusMatch[];     // ECS worker nodes (when mode = "ecs")
  ecsNodeMonthly?: number;              // Total ECS node cost
  targetRegion: string;
  infraConfig: VKEInfraConfig;
  totalComputeMonthly: number;       // VCI compute OR ECS node cost
  totalInfraMonthly: number;
  vkeClusterMonthly: number;          // Cluster management fee
  natGatewayMonthly: number;
  clbMonthly: number;
  eipMonthly: number;
  containerRegistryMonthly: number;
  ebsMonthly: number;
  tlsMonthly: number;
  nasMonthly: number;
  vmpMonthly: number;
  vpcMonthly: number;                 // Always 0 (free)
  totalMonthly: number;
}

// ==================== RDS (DATABASE) TYPES ====================

// RDS instance configuration for BOM
export interface RDSInstanceConfig {
  id: string;
  engine: RDSEngine;
  billingMode: RDSBillingMode;
  spec: string;                    // Instance spec code (MySQL/PostgreSQL/SQLServer)
  edition: "standard" | "enterprise" | "web";  // SQL Server only
  nodeCount: number;               // Number of nodes (primary + secondary + read-only)
  storageGB: number;               // Storage space in GB
  // Redis-specific
  redisMemoryGiB: number;          // Memory per node (Redis only)
  redisShards: number;             // Number of shards (Redis only)
  redisShardingEnabled: boolean;   // Sharding cluster enabled (Redis only)
}

export const DEFAULT_RDS_INSTANCE: RDSInstanceConfig = {
  id: "",
  engine: "mysql",
  billingMode: "payg",
  spec: "rds.mysql.2c4g",
  edition: "standard",
  nodeCount: 2,
  storageGB: 100,
  redisMemoryGiB: 2,
  redisShards: 1,
  redisShardingEnabled: false,
};

// RDS total result
export interface RDSResult {
  instances: RDSInstanceResult[];
  totalMonthly: number;
  totalYearly: number;
}

// RDS per-instance result
export interface RDSInstanceResult {
  config: RDSInstanceConfig;
  vcpu: number;
  memoryGB: number;
  nodeMonthly: number;
  storageMonthly: number;
  totalMonthly: number;
  totalYearly: number;
  label: string;
  docUrl: string;
}
