import { InstanceSpec, ByteplusMatch, TCOComparison, TCOResult, CloudProvider, InstanceAddOnConfig, AddOnCosts, ProcessorPreference } from "./types";
import { byteplusCatalog, getPricingForRegion } from "./byteplus-catalog";
import { calculateVolumeCost, calculateOSCost, calculateEIPCost, calculateSnapshotCost } from "./additional-pricing";

// Category mapping: source category -> preferred Byteplus category prefixes
const categoryMapping: Record<string, string[]> = {
  "General Purpose": ["ecs.g3i", "ecs.g3a", "ecs.g4i", "ecs.g3il", "ecs.g3al", "ecs.g4ie"],
  "Compute Optimized": ["ecs.c3i", "ecs.c3a", "ecs.c4i", "ecs.c3il", "ecs.c3al", "ecs.c4ie"],
  "Memory Optimized": ["ecs.r3i", "ecs.r3a", "ecs.r4i", "ecs.r3il", "ecs.r3al", "ecs.r4ie"],
  "Burstable": ["ecs.e-c1m1", "ecs.e-c1m2", "ecs.t2"],
  "Storage Optimized": ["ecs.i3s", "ecs.i4ag", "ecs.d2c"],
};

// Processor filter: map preference to Byteplus instance type prefixes
const processorPrefixMap: Record<ProcessorPreference, string[]> = {
  "intel": ["ecs.g3i", "ecs.c3i", "ecs.r3i", "ecs.g4i", "ecs.c4i", "ecs.r4i", "ecs.g3il", "ecs.c3il", "ecs.r3il", "ecs.g4ie", "ecs.c4ie", "ecs.r4ie"],
  "amd": ["ecs.g3a", "ecs.c3a", "ecs.r3a", "ecs.g3al", "ecs.c3al", "ecs.r3al"],
  "any": [],
};

function findBestMatch(source: InstanceSpec, targetRegion: string, processorPreference: ProcessorPreference = "any"): { match: ByteplusMatch; quality: "exact" | "close" | "upsized" } {
  const targetVcpu = source.vcpu;
  const targetMem = source.memoryGB;
  const preferredCategories = categoryMapping[source.category] || categoryMapping["General Purpose"];
  const processorFilter = processorPrefixMap[processorPreference];

  let bestMatch: ByteplusMatch | null = null;
  let bestScore = Infinity;
  let bestQuality: "exact" | "close" | "upsized" = "close";

  for (const bp of byteplusCatalog) {
    const pricing = getPricingForRegion(bp, targetRegion);
    if (!pricing) continue;

    // Filter by processor preference
    if (processorFilter.length > 0 && !processorFilter.some(prefix => bp.instanceType.startsWith(prefix))) continue;

    const vcpuDiff = bp.vcpu - targetVcpu;
    const memDiff = bp.memoryGB - targetMem;

    // Skip undersized instances
    if (vcpuDiff < 0 || memDiff < 0) continue;

    // Category preference bonus
    const isPreferredCategory = preferredCategories.some(prefix => bp.instanceType.startsWith(prefix));
    const categoryBonus = isPreferredCategory ? 0 : 50; // penalty for non-preferred category

    // Exact match
    if (vcpuDiff === 0 && memDiff === 0) {
      const score = pricing.monthly + categoryBonus;
      if (score < bestScore) {
        bestScore = score;
        bestMatch = {
          instanceType: bp.instanceType,
          vcpu: bp.vcpu,
          memoryGB: bp.memoryGB,
          category: bp.category,
          processor: bp.processor,
          pricePerHour: pricing.postpaid,
          pricePerMonth: pricing.monthly,
          priceYearly1: pricing.yearly,
          priceYearly3: pricing.threeYear,
          region: targetRegion,
        };
        bestQuality = "exact";
      }
      continue;
    }

    // Close/upsized match
    const oversizePenalty = (vcpuDiff * 15) + (memDiff * 3);
    const score = pricing.monthly + oversizePenalty + categoryBonus;

    if (score < bestScore) {
      bestScore = score;
      bestMatch = {
        instanceType: bp.instanceType,
        vcpu: bp.vcpu,
        memoryGB: bp.memoryGB,
        category: bp.category,
        processor: bp.processor,
        pricePerHour: pricing.postpaid,
        pricePerMonth: pricing.monthly,
        priceYearly1: pricing.yearly,
        priceYearly3: pricing.threeYear,
        region: targetRegion,
      };
      bestQuality = vcpuDiff <= 4 && memDiff <= 16 ? "close" : "upsized";
    }
  }

  // Fallback: pick smallest instance if nothing matched
  if (!bestMatch) {
    const sorted = [...byteplusCatalog]
      .filter(bp => getPricingForRegion(bp, targetRegion))
      .sort((a, b) => {
        const pa = getPricingForRegion(a, targetRegion)!;
        const pb = getPricingForRegion(b, targetRegion)!;
        return pa.monthly - pb.monthly;
      });
    if (sorted.length > 0) {
      const bp = sorted[0];
      const pricing = getPricingForRegion(bp, targetRegion)!;
      bestMatch = {
        instanceType: bp.instanceType,
        vcpu: bp.vcpu,
        memoryGB: bp.memoryGB,
        category: bp.category,
        processor: bp.processor,
        pricePerHour: pricing.postpaid,
        pricePerMonth: pricing.monthly,
        priceYearly1: pricing.yearly,
        priceYearly3: pricing.threeYear,
        region: targetRegion,
      };
      bestQuality = "upsized";
    }
  }

  return { match: bestMatch!, quality: bestQuality };
}

function calculateAddOnCosts(vcpu: number, addOns: InstanceAddOnConfig): AddOnCosts {
  const systemDisk = calculateVolumeCost(addOns.systemDiskType, addOns.systemDiskSizeGB, "subscription");
  const dataDisk = addOns.dataDiskCount > 0 && addOns.dataDiskSizeGB > 0
    ? calculateVolumeCost(addOns.dataDiskType, addOns.dataDiskSizeGB * addOns.dataDiskCount, "subscription")
    : { monthly: 0 };
  const os = calculateOSCost(addOns.osType, vcpu, "subscription");
  const eip = addOns.eipEnabled
    ? calculateEIPCost(addOns.eipMode, addOns.eipBandwidthMbps, "subscription")
    : { monthly: 0 };
  const snapshot = addOns.snapshotEnabled && addOns.snapshotSizeGB > 0
    ? calculateSnapshotCost(addOns.snapshotSizeGB)
    : { monthly: 0 };

  const totalAddOnsMonthly = systemDisk.monthly + dataDisk.monthly + os.monthly + eip.monthly + snapshot.monthly;

  return {
    systemDiskMonthly: systemDisk.monthly,
    dataDiskMonthly: dataDisk.monthly,
    osMonthly: os.monthly,
    eipMonthly: eip.monthly,
    snapshotMonthly: snapshot.monthly,
    totalAddOnsMonthly,
  };
}

// Build per-instance add-on config: merge global defaults with per-instance OS and processor
function buildInstanceAddOn(defaultAddOns: InstanceAddOnConfig, instanceOs?: string): InstanceAddOnConfig {
  return {
    ...defaultAddOns,
    osType: (instanceOs as InstanceAddOnConfig["osType"]) || defaultAddOns.osType,
  };
}

export function calculateTCO(provider: CloudProvider, instances: InstanceSpec[], targetRegion: string = "Asia Pacific (Jakarta)", defaultAddOns: InstanceAddOnConfig): TCOResult {
  const comparisons: TCOComparison[] = [];
  let totalSourceMonthly = 0;
  let totalByteplusComputeMonthly = 0;
  let totalByteplusAddOnsMonthly = 0;
  let totalByteplusYearly1 = 0;
  let totalByteplusYearly3 = 0;

  for (const source of instances) {
    const instanceAddOn = buildInstanceAddOn(defaultAddOns, source.os);
    const { match, quality } = findBestMatch(source, targetRegion, instanceAddOn.processorPreference);
    const addOnCosts = calculateAddOnCosts(match.vcpu, instanceAddOn);
    const computeMonthlySavings = source.pricePerMonth - match.pricePerMonth;
    const byteplusTotalMonthly = match.pricePerMonth + addOnCosts.totalAddOnsMonthly;
    const monthlySavings = source.pricePerMonth - byteplusTotalMonthly;
    const yearlySavings = monthlySavings * 12;
    const savingsPercent = source.pricePerMonth > 0
      ? Math.round((monthlySavings / source.pricePerMonth) * 100)
      : 0;

    comparisons.push({
      sourceInstance: source,
      matchedByteplus: match,
      instanceAddOn,
      addOnCosts,
      computeMonthlySavings,
      monthlySavings,
      yearlySavings,
      savingsPercent,
      matchQuality: quality,
    });

    totalSourceMonthly += source.pricePerMonth;
    totalByteplusComputeMonthly += match.pricePerMonth;
    totalByteplusAddOnsMonthly += addOnCosts.totalAddOnsMonthly;
    totalByteplusYearly1 += match.priceYearly1;
    totalByteplusYearly3 += match.priceYearly3;
  }

  const totalByteplusMonthly = totalByteplusComputeMonthly + totalByteplusAddOnsMonthly;
  const totalMonthlySavings = totalSourceMonthly - totalByteplusMonthly;
  const totalYearlySavings = totalMonthlySavings * 12;
  const totalSavingsPercent = totalSourceMonthly > 0
    ? Math.round((totalMonthlySavings / totalSourceMonthly) * 100)
    : 0;

  return {
    provider,
    targetRegion,
    defaultAddOns,
    comparisons,
    totalSourceMonthly,
    totalByteplusMonthly,
    totalByteplusComputeMonthly,
    totalByteplusAddOnsMonthly,
    totalMonthlySavings,
    totalYearlySavings,
    totalSavingsPercent,
    totalByteplusYearly1,
    totalByteplusYearly3,
  };
}
