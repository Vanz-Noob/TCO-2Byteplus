import { InstanceSpec, ByteplusMatch, TCOComparison, TCOResult, CloudProvider, InstanceAddOnConfig, AddOnCosts, ProcessorPreference, ObjectStorageConfig, DEFAULT_TOS_CONFIG, BOMSelection, OSType, VCIWorkload, VKEInfraConfig, VCIWorkloadResult, VCIResult, RDSInstanceConfig, RDSResult, RDSInstanceResult } from "./types";
import { byteplusCatalog, getPricingForRegion } from "./byteplus-catalog";
import { calculateVolumeCost, calculateOSCost, calculateEIPCost, calculateSnapshotCost, calculateTOSCost, calculateVCICost, natGatewayPricing, clbPricing, containerRegistryPricing, vkeClusterPricing, tlsPricing, fileNasPricing, vmpPricing, calculateEIPCost as calcEIP, calculateRDSCost, rdsMySQLSpecs, rdsPostgreSQLSpecs, rdsSQLServerSpecs, rdsRedisSpecs, eipIpConfigFeePerHour } from "./additional-pricing";
import { getCatalog } from "./catalog";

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

// Build per-instance add-on config: merge global defaults with per-instance OS, processor, and disk sizes
function buildInstanceAddOn(defaultAddOns: InstanceAddOnConfig, source: InstanceSpec): InstanceAddOnConfig {
  return {
    ...defaultAddOns,
    osType: source.os || defaultAddOns.osType,
    systemDiskSizeGB: source.systemDiskSizeGB ?? defaultAddOns.systemDiskSizeGB,
    dataDiskSizeGB: source.dataDiskSizeGB ?? defaultAddOns.dataDiskSizeGB,
    dataDiskCount: source.dataDiskCount ?? defaultAddOns.dataDiskCount,
  };
}

export function calculateTCO(provider: CloudProvider, instances: InstanceSpec[], targetRegion: string = "Asia Pacific (Jakarta)", defaultAddOns: InstanceAddOnConfig, tosConfig: ObjectStorageConfig = DEFAULT_TOS_CONFIG): TCOResult {
  const comparisons: TCOComparison[] = [];
  let totalSourceMonthly = 0;
  let totalByteplusComputeMonthly = 0;
  let totalByteplusAddOnsMonthly = 0;
  let totalByteplusYearly1 = 0;
  let totalByteplusYearly3 = 0;

  for (const source of instances) {
    const instanceAddOn = buildInstanceAddOn(defaultAddOns, source);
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

  // Calculate TOS (Object Storage) cost
  let tosMonthlyCost = 0;
  if (tosConfig.enabled) {
    const tosCost = calculateTOSCost(tosConfig.storageClass, tosConfig.capacityGiB, tosConfig.outboundGB, tosConfig.requestsPer10K);
    tosMonthlyCost = tosCost.totalMonthly;
  }

  const totalByteplusMonthly = totalByteplusComputeMonthly + totalByteplusAddOnsMonthly + tosMonthlyCost;
  const totalMonthlySavings = totalSourceMonthly - totalByteplusMonthly;
  const totalYearlySavings = totalMonthlySavings * 12;
  const totalSavingsPercent = totalSourceMonthly > 0
    ? Math.round((totalMonthlySavings / totalSourceMonthly) * 100)
    : 0;

  return {
    provider,
    targetRegion,
    defaultAddOns,
    tosConfig,
    comparisons,
    totalSourceMonthly,
    totalByteplusMonthly,
    totalByteplusComputeMonthly,
    totalByteplusAddOnsMonthly,
    tosMonthlyCost,
    totalMonthlySavings,
    totalYearlySavings,
    totalSavingsPercent,
    totalByteplusYearly1,
    totalByteplusYearly3,
  };
}

// Candidate Byteplus instance for user selection
export interface ByteplusCandidate {
  instanceType: string;
  vcpu: number;
  memoryGB: number;
  category: string;
  processor: string;
  pricePerMonth: number;
  pricePerHour: number;
  priceYearly1: number;
  priceYearly3: number;
  exactMatch: boolean;
}

// Find ALL Byteplus instances matching vCPU/RAM requirements (for user selection)
export function findAllByteplusMatches(
  targetVcpu: number,
  targetMem: number,
  targetRegion: string,
  processorPreference: ProcessorPreference = "any"
): ByteplusCandidate[] {
  const candidates: ByteplusCandidate[] = [];
  const processorFilter = processorPrefixMap[processorPreference];

  for (const bp of byteplusCatalog) {
    const pricing = getPricingForRegion(bp, targetRegion);
    if (!pricing) continue;
    if (processorFilter.length > 0 && !processorFilter.some(prefix => bp.instanceType.startsWith(prefix))) continue;

    // Exact vCPU and RAM match
    if (bp.vcpu === targetVcpu && bp.memoryGB === targetMem) {
      candidates.push({
        instanceType: bp.instanceType, vcpu: bp.vcpu, memoryGB: bp.memoryGB,
        category: bp.category, processor: bp.processor,
        pricePerMonth: pricing.monthly, pricePerHour: pricing.postpaid,
        priceYearly1: pricing.yearly, priceYearly3: pricing.threeYear,
        exactMatch: true,
      });
    }
  }

  // If no exact matches, find closest upsized matches
  if (candidates.length === 0) {
    let bestVcpuDiff = Infinity;
    let bestMemDiff = Infinity;

    for (const bp of byteplusCatalog) {
      const pricing = getPricingForRegion(bp, targetRegion);
      if (!pricing) continue;
      if (processorFilter.length > 0 && !processorFilter.some(prefix => bp.instanceType.startsWith(prefix))) continue;

      const vcpuDiff = bp.vcpu - targetVcpu;
      const memDiff = bp.memoryGB - targetMem;
      if (vcpuDiff < 0 || memDiff < 0) continue;

      if (vcpuDiff < bestVcpuDiff || (vcpuDiff === bestVcpuDiff && memDiff < bestMemDiff)) {
        bestVcpuDiff = vcpuDiff;
        bestMemDiff = memDiff;
      }
    }

    if (bestVcpuDiff !== Infinity) {
      for (const bp of byteplusCatalog) {
        const pricing = getPricingForRegion(bp, targetRegion);
        if (!pricing) continue;
        if (processorFilter.length > 0 && !processorFilter.some(prefix => bp.instanceType.startsWith(prefix))) continue;

        if (bp.vcpu - targetVcpu === bestVcpuDiff && bp.memoryGB - targetMem === bestMemDiff) {
          candidates.push({
            instanceType: bp.instanceType, vcpu: bp.vcpu, memoryGB: bp.memoryGB,
            category: bp.category, processor: bp.processor,
            pricePerMonth: pricing.monthly, pricePerHour: pricing.postpaid,
            priceYearly1: pricing.yearly, priceYearly3: pricing.threeYear,
            exactMatch: false,
          });
        }
      }
    }
  }

  candidates.sort((a, b) => a.pricePerMonth - b.pricePerMonth);
  return candidates;
}

// Generate BOM directly from Byteplus instance selections (no source cloud needed)
export function generateByteplusBOM(
  selections: BOMSelection[],
  targetRegion: string,
  defaultAddOns: InstanceAddOnConfig,
  tosConfig: ObjectStorageConfig = DEFAULT_TOS_CONFIG
): TCOResult {
  const comparisons: TCOComparison[] = [];
  let totalByteplusComputeMonthly = 0;
  let totalByteplusAddOnsMonthly = 0;
  let totalByteplusYearly1 = 0;
  let totalByteplusYearly3 = 0;

  for (const sel of selections) {
    // Find the Byteplus instance in the catalog
    const bpInst = byteplusCatalog.find((i) => i.instanceType === sel.instanceType);
    if (!bpInst) continue;

    const pricing = getPricingForRegion(bpInst, targetRegion);
    if (!pricing) continue;

    // Determine billing type: PAYG (postpaid x 744 hrs) or Subscription (monthly)
    const isSubs = sel.billingType === "subscription";
    const hourlyRate = isSubs ? pricing.monthly / 744 : pricing.postpaid;
    const monthlyRate = isSubs ? pricing.monthly : pricing.postpaid * 744;

    // Create a dummy source spec (price = Byteplus price, so savings = 0)
    const source: InstanceSpec = {
      provider: "aws",
      instanceType: sel.instanceType,
      vcpu: bpInst.vcpu,
      memoryGB: bpInst.memoryGB,
      pricePerHour: hourlyRate,
      pricePerMonth: monthlyRate,
      category: bpInst.category,
      os: (sel.osType as OSType) || "Linux",
      systemDiskSizeGB: sel.systemDiskSizeGB,
      dataDiskSizeGB: sel.dataDiskSizeGB,
      dataDiskCount: sel.dataDiskCount,
    };

    // Create the Byteplus match directly (no matching algorithm needed)
    const match: ByteplusMatch = {
      instanceType: bpInst.instanceType,
      vcpu: bpInst.vcpu,
      memoryGB: bpInst.memoryGB,
      category: bpInst.category,
      processor: bpInst.processor,
      pricePerHour: hourlyRate,
      pricePerMonth: monthlyRate,
      priceYearly1: pricing.yearly,
      priceYearly3: pricing.threeYear,
      region: targetRegion,
    };

    for (let i = 0; i < sel.count; i++) {
      const instanceAddOn = buildInstanceAddOn(defaultAddOns, source);
      const addOnCosts = calculateAddOnCosts(match.vcpu, instanceAddOn);
      const byteplusTotalMonthly = match.pricePerMonth + addOnCosts.totalAddOnsMonthly;

      comparisons.push({
        sourceInstance: source,
        matchedByteplus: match,
        instanceAddOn,
        addOnCosts,
        computeMonthlySavings: 0,
        monthlySavings: 0,
        yearlySavings: 0,
        savingsPercent: 0,
        matchQuality: "exact",
      });

      totalByteplusComputeMonthly += match.pricePerMonth;
      totalByteplusAddOnsMonthly += addOnCosts.totalAddOnsMonthly;
      totalByteplusYearly1 += match.priceYearly1;
      totalByteplusYearly3 += match.priceYearly3;
    }
  }

  // Calculate TOS cost
  let tosMonthlyCost = 0;
  if (tosConfig.enabled) {
    const tosCost = calculateTOSCost(tosConfig.storageClass, tosConfig.capacityGiB, tosConfig.outboundGB, tosConfig.requestsPer10K);
    tosMonthlyCost = tosCost.totalMonthly;
  }

  const totalByteplusMonthly = totalByteplusComputeMonthly + totalByteplusAddOnsMonthly + tosMonthlyCost;
  const totalSourceMonthly = totalByteplusMonthly; // BOM mode: source = Byteplus (no savings)
  const totalMonthlySavings = 0;
  const totalYearlySavings = 0;
  const totalSavingsPercent = 0;

  return {
    provider: "aws", // dummy provider
    targetRegion,
    defaultAddOns,
    tosConfig,
    comparisons,
    totalSourceMonthly,
    totalByteplusMonthly,
    totalByteplusComputeMonthly,
    totalByteplusAddOnsMonthly,
    tosMonthlyCost,
    totalMonthlySavings,
    totalYearlySavings,
    totalSavingsPercent,
    totalByteplusYearly1,
    totalByteplusYearly3,
  };
}

// ==================== VKE CALCULATION ====================
// Calculate VKE costs - supports both VCI (serverless) and ECS node modes
// Source: https://docs.byteplus.com/en/docs/vke/Billing

export function calculateVCI(
  workloads: VCIWorkload[],
  targetRegion: string,
  infraConfig: VKEInfraConfig
): VCIResult {
  const hoursPerMonth = 24 * 30; // 720 hours

  // === Compute: VCI (serverless) or ECS (worker nodes) ===
  const workloadResults: VCIWorkloadResult[] = [];
  let ecsNodeResults: ByteplusMatch[] | undefined;
  let ecsNodeMonthly: number | undefined;
  let totalComputeMonthly = 0;

  if (infraConfig.vkeComputeMode === "ecs") {
    // ECS node mode: use BOMSelections to find Byteplus instances as worker nodes
    const nodeResults: ByteplusMatch[] = [];
    for (const sel of infraConfig.vkeNodeSelections) {
      const spec = byteplusCatalog.find((s) => s.instanceType === sel.instanceType);
      if (spec) {
        const price = getPricingForRegion(spec, targetRegion);
        if (price) {
          const match: ByteplusMatch = {
            instanceType: spec.instanceType,
            vcpu: spec.vcpu,
            memoryGB: spec.memoryGB,
            category: spec.category,
            processor: spec.processor,
            pricePerHour: price.postpaid,
            pricePerMonth: price.monthly * sel.count,
            priceYearly1: price.yearly * sel.count,
            priceYearly3: price.threeYear * sel.count,
            region: targetRegion,
          };
          nodeResults.push(match);
          totalComputeMonthly += match.pricePerMonth;
        }
      }
    }
    ecsNodeResults = nodeResults;
    ecsNodeMonthly = totalComputeMonthly;
  } else {
    // VCI mode: per-second billing
    for (const wl of workloads) {
      const cost = calculateVCICost(
        wl.family, wl.vcpu, wl.memoryGB, wl.replicas,
        wl.runningHoursPerDay, wl.daysPerMonth
      );
      const effectiveHoursPerMonth = wl.runningHoursPerDay * wl.daysPerMonth;
      workloadResults.push({
        workload: wl,
        vcpuCostMonthly: cost.vcpuCostMonthly * wl.replicas,
        memoryCostMonthly: cost.memoryCostMonthly * wl.replicas,
        totalMonthlyPerInstance: cost.totalMonthlyPerInstance,
        totalMonthly: cost.totalMonthly,
        hourlyPerInstance: cost.hourlyPerInstance,
        effectiveHoursPerMonth,
      });
      totalComputeMonthly += cost.totalMonthly;
    }
  }

  // === VKE Cluster Management ($0.09/hr per cluster) ===
  // Source: https://docs.byteplus.com/en/docs/vke/Billing
  const vkeClusterMonthly = vkeClusterPricing.perHour * hoursPerMonth * (infraConfig.vkeClusterCount || 1);

  // === NAT Gateway (Pay-by-CU) ===
  let natGatewayMonthly = 0;
  if (infraConfig.natGatewayEnabled) {
    const instanceFee = natGatewayPricing.instancePerHour * hoursPerMonth;
    const cuFromNewConn = infraConfig.natGatewayNewConnPerSec / natGatewayPricing.newConnectionsPerCU;
    const cuFromConcurrent = infraConfig.natGatewayConcurrentConn / natGatewayPricing.concurrentConnectionsPerCU;
    const cuFromData = infraConfig.natGatewayDataGB / natGatewayPricing.dataPerCU;
    const hourlyCU = Math.max(cuFromNewConn, cuFromConcurrent, cuFromData);
    const cuFee = natGatewayPricing.cuUnitPrice * hourlyCU * hoursPerMonth;
    natGatewayMonthly = instanceFee + cuFee;
  }

  // === CLB ===
  let clbMonthly = 0;
  if (infraConfig.clbEnabled) {
    const specPerHour = infraConfig.clbSpec === "small" ? clbPricing.specSmallPerHour
      : infraConfig.clbSpec === "medium" ? clbPricing.specMediumPerHour
      : clbPricing.specLargePerHour;
    clbMonthly = (clbPricing.instancePerHour + specPerHour) * hoursPerMonth;
  }

  // === EIP ===
  let eipMonthly = 0;
  if (infraConfig.eipEnabled) {
    if (infraConfig.eipBillingMode === "traffic") {
      // Pay-by-data-transfer (PAYG): IP config fee + egress data transfer fee
      const ipConfigMonthly = eipIpConfigFeePerHour * hoursPerMonth; // IP config fee
      const egressMonthly = 0.081 * infraConfig.eipEgressGB;         // Data transfer fee
      eipMonthly = ipConfigMonthly + egressMonthly;
    } else {
      // Pay-by-bandwidth (Subscription): per Mbps/month
      eipMonthly = calcEIP("bandwidth", infraConfig.eipBandwidthMbps, "subscription").monthly;
    }
  }

  // === Container Registry ===
  let containerRegistryMonthly = 0;
  if (infraConfig.crEnabled) {
    containerRegistryMonthly = containerRegistryPricing.instancePerHour * hoursPerMonth
      + containerRegistryPricing.publicNetworkOutflowPerGB * infraConfig.crPublicTrafficGB
      + containerRegistryPricing.storagePerGiBPerMonth * infraConfig.crStorageGiB;
  }

  // === EBS ===
  let ebsMonthly = 0;
  if (infraConfig.ebsEnabled && infraConfig.ebsSizeGB > 0) {
    ebsMonthly = calculateVolumeCost(infraConfig.ebsType, infraConfig.ebsSizeGB, "subscription").monthly;
  }

  // === TLS (Torch Log Service) ===
  let tlsMonthly = 0;
  if (infraConfig.tlsEnabled) {
    tlsMonthly = tlsPricing.writePerGB * infraConfig.tlsWriteGB
      + tlsPricing.storagePerGiBPerMonth * infraConfig.tlsStorageGiB;
  }

  // === FileNAS ===
  let nasMonthly = 0;
  if (infraConfig.nasEnabled) {
    nasMonthly = fileNasPricing.perGiBPerMonth * infraConfig.nasSizeGiB;
  }

  // === VMP (Prometheus Monitoring) ===
  let vmpMonthly = 0;
  if (infraConfig.vmpEnabled) {
    vmpMonthly = vmpPricing.samplesPerMillion * infraConfig.vmpSamplesMillion;
  }

  // === VPC - FREE ===
  const vpcMonthly = 0;

  const totalInfraMonthly = vkeClusterMonthly + natGatewayMonthly + clbMonthly + eipMonthly
    + containerRegistryMonthly + ebsMonthly + tlsMonthly + nasMonthly + vmpMonthly + vpcMonthly;
  const totalMonthly = totalComputeMonthly + totalInfraMonthly;

  return {
    workloads: workloadResults,
    ecsNodeResults,
    ecsNodeMonthly,
    targetRegion,
    infraConfig,
    totalComputeMonthly,
    totalInfraMonthly,
    vkeClusterMonthly,
    natGatewayMonthly,
    clbMonthly,
    eipMonthly,
    containerRegistryMonthly,
    ebsMonthly,
    tlsMonthly,
    nasMonthly,
    vmpMonthly,
    vpcMonthly,
    totalMonthly,
  };
}

// ==================== RDS (DATABASE) CALCULATION ====================
export function calculateRDS(
  instances: RDSInstanceConfig[],
  _targetRegion: string
): RDSResult {
  const results: RDSInstanceResult[] = [];

  for (const inst of instances) {
    const calc = calculateRDSCost({
      engine: inst.engine,
      billingMode: inst.billingMode,
      spec: inst.spec,
      edition: inst.edition,
      nodeCount: inst.nodeCount,
      storageGB: inst.storageGB,
      redisMemoryGiB: inst.redisMemoryGiB,
      redisShards: inst.redisShards,
      redisShardingEnabled: inst.redisShardingEnabled,
    });

    results.push({
      config: inst,
      vcpu: calc.vcpu,
      memoryGB: calc.memoryGB,
      nodeMonthly: calc.nodeMonthly,
      storageMonthly: calc.storageMonthly,
      totalMonthly: calc.totalMonthly,
      totalYearly: calc.totalYearly,
      label: calc.label,
      docUrl: calc.docUrl,
    });
  }

  const totalMonthly = results.reduce((sum, r) => sum + r.totalMonthly, 0);
  const totalYearly = totalMonthly * 12;

  return {
    instances: results,
    totalMonthly,
    totalYearly,
  };
}
