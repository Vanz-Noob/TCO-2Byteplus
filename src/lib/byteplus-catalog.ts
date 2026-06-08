// Byteplus ECS instance catalog - generated from official pricing CSV
// All prices in USD, multi-region support
export interface ByteplusRegionPricing {
  postpaid: number;    // $/hour
  monthly: number;     // $/month
  yearly: number;      // $/year (1-year package)
  twoYear: number;     // $/2-years
  threeYear: number;   // $/3-years
}

export interface ByteplusInstance {
  instanceType: string;
  vcpu: number;
  memoryGB: number;
  processor: string;
  category: string;
  regions: Record<string, ByteplusRegionPricing>;
}

import catalogData from "./byteplus-catalog.json";

export const byteplusCatalog: ByteplusInstance[] = catalogData as ByteplusInstance[];

// Get available regions
export function getAvailableRegions(): string[] {
  const regions = new Set<string>();
  for (const inst of byteplusCatalog) {
    for (const region of Object.keys(inst.regions)) {
      regions.add(region);
    }
  }
  return Array.from(regions).sort();
}

// Get pricing for a specific region (fallback to Jakarta if not available)
export function getPricingForRegion(inst: ByteplusInstance, region: string): ByteplusRegionPricing | null {
  if (inst.regions[region]) return inst.regions[region];
  // Fallback to Jakarta
  if (inst.regions["Asia Pacific (Jakarta)"]) return inst.regions["Asia Pacific (Jakarta)"];
  // Fallback to first available region
  const keys = Object.keys(inst.regions);
  return keys.length > 0 ? inst.regions[keys[0]] : null;
}
