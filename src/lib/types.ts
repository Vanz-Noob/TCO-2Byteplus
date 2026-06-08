export type CloudProvider = "aws" | "gcp" | "azure";
export type VolumeType = "ESSD_PL0" | "ESSD_PL1" | "ESSD_PL2" | "ESSD_FlexPL" | "TSSD_TL0" | "PTSSD";
export type OSType = "Linux" | "Windows" | "RHEL" | "SUSE";
export type EIPBillingMode = "bandwidth" | "traffic";
export type ProcessorPreference = "intel" | "amd" | "any";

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
  osType: OSType;            // default: Linux (free)
  processorPreference: ProcessorPreference;  // default: any
  systemDiskType: VolumeType;
  systemDiskSizeGB: number;  // default 40
  dataDiskType: VolumeType;
  dataDiskSizeGB: number;
  dataDiskCount: number;
  eipEnabled: boolean;       // default: true (1 EIP per ECS)
  eipMode: EIPBillingMode;   // default: traffic
  eipBandwidthMbps: number;  // default: 200
  snapshotEnabled: boolean;
  snapshotSizeGB: number;
}

// Global default add-on config (applied to all instances)
export const DEFAULT_ADDONS: InstanceAddOnConfig = {
  osType: "Linux",
  processorPreference: "any",
  systemDiskType: "ESSD_PL0",
  systemDiskSizeGB: 40,
  dataDiskType: "ESSD_PL1",
  dataDiskSizeGB: 0,
  dataDiskCount: 0,
  eipEnabled: true,
  eipMode: "traffic",
  eipBandwidthMbps: 200,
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
  comparisons: TCOComparison[];
  totalSourceMonthly: number;
  totalByteplusMonthly: number;
  totalByteplusComputeMonthly: number;
  totalByteplusAddOnsMonthly: number;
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
