"use client";

import { useState, useRef } from "react";
import { parseConfigText } from "@/lib/parser";
import { calculateTCO, generateByteplusBOM, findAllByteplusMatches, calculateVCI, calculateRDS, ByteplusCandidate } from "@/lib/calculator";
import { TCOResult as TCOResultType, CloudProvider, InstanceSpec, InstanceAddOnConfig, DEFAULT_ADDONS, VolumeType, OSType, EIPBillingMode, FollowUpQuestion, ProcessorPreference, ObjectStorageConfig, DEFAULT_TOS_CONFIG, TOSStorageClass, BOMSelection, VCIWorkload, VKEInfraConfig, DEFAULT_VKE_INFRA, VCIResult, RDSInstanceConfig, RDSResult, DEFAULT_RDS_INSTANCE, InfraServiceConfig } from "@/lib/types";
import { getAvailableRegions, byteplusCatalog, getPricingForRegion } from "@/lib/byteplus-catalog";
import { getCatalog } from "@/lib/catalog";
import { volumePricing, osPricing, eipPricing, tosPricing, vciPricing, natGatewayPricing, clbPricing, containerRegistryPricing, vkeClusterPricing, tlsPricing, fileNasPricing, vmpPricing, VCIInstanceFamily, rdsMySQLSpecs, rdsPostgreSQLSpecs, rdsSQLServerSpecs, ADDONS_PRICING, calcAllAddons } from "@/lib/additional-pricing";
import TCOResultView from "./TCOResultView";
import ThemeToggle from "./theme-toggle";

type InputMode = "manual" | "ai" | "bom";

const EXAMPLES = {
  aws: `AWS EC2 Configuration:\n- 2x m6i.xlarge (4 vCPU, 16 GB RAM)\n- 1x c6i.2xlarge (8 vCPU, 16 GB RAM)\n- 1x r6i.xlarge (4 vCPU, 32 GB RAM)`,
  gcp: `GCP Compute Configuration:\n- 2x n2-standard-4 (4 vCPU, 16 GB RAM)\n- 1x c2-standard-8 (8 vCPU, 32 GB RAM)\n- 1x n2-highmem-4 (4 vCPU, 32 GB RAM)`,
  azure: `Azure VM Configuration:\n- 2x Standard_D4s_v5 (4 vCPU, 16 GB RAM)\n- 1x Standard_F8s_v2 (8 vCPU, 16 GB RAM)\n- 1x Standard_E4s_v5 (4 vCPU, 32 GB RAM)`,
};

const AI_EXAMPLES = [
  "Saya punya 3 server AWS m6i.xlarge dan 2 server c6i.2xlarge, berapa biaya di Byteplus?",
  "Kami butuh 5 VM di Azure, 3 Linux dan 2 Windows, masing-masing 8 vCPU 32GB RAM",
  "GCP setup kami: 2x n2-standard-8 untuk web server, 1x n2-highmem-8 untuk database",
  "Saya ingin migrasi dari AWS. 5 instance t3.xlarge dan 2 instance r6i.xlarge, semua Windows",
];

const REGIONS = getAvailableRegions();

interface LLMResponse {
  provider: CloudProvider | null;
  instances: { instanceType: string; count: number; category: string; os?: string; systemDiskSizeGB?: number; dataDiskSizeGB?: number; dataDiskCount?: number }[];
  addOns?: Partial<InstanceAddOnConfig>;
  needsFollowUp?: boolean;
  followUpQuestions?: FollowUpQuestion[];
  explanation: string;
  understood?: boolean;
}

interface PendingBOMMatch {
  vcpu: number;
  memoryGB: number;
  count: number;
  osType: OSType;
  systemDiskSizeGB?: number;
  dataDiskSizeGB?: number;
  dataDiskCount?: number;
  candidates: ByteplusCandidate[];
  selectedIndex: number;
}

export default function Home() {
  const [inputMode, setInputMode] = useState<InputMode>("ai");
  const [configText, setConfigText] = useState("");
  const [aiMessage, setAiMessage] = useState("");
  const [targetRegion, setTargetRegion] = useState("Asia Pacific (Jakarta)");
  const [addOns, setAddOns] = useState<InstanceAddOnConfig>({ ...DEFAULT_ADDONS });
  const [result, setResult] = useState<TCOResultType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [aiExplanation, setAiExplanation] = useState<string | null>(null);
  const [showAddOns, setShowAddOns] = useState(false);
  const [followUpQuestions, setFollowUpQuestions] = useState<FollowUpQuestion[]>([]);
  const [followUpAnswers, setFollowUpAnswers] = useState<Record<string, string>>({});
  const [pendingLLMResult, setPendingLLMResult] = useState<LLMResponse | null>(null);
  const [showNotUnderstood, setShowNotUnderstood] = useState(false);
  const [notUnderstoodMessage, setNotUnderstoodMessage] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [tosConfig, setTosConfig] = useState<ObjectStorageConfig>({ ...DEFAULT_TOS_CONFIG });
  const [bomSelections, setBomSelections] = useState<BOMSelection[]>([]);
  const [bomSearch, setBomSearch] = useState("");
  const [bomCategory, setBomCategory] = useState<string>("all");
  const [bomAiMessage, setBomAiMessage] = useState("");
  const [bomAiAnalyzing, setBomAiAnalyzing] = useState(false);
  const [bomPendingMatches, setBomPendingMatches] = useState<PendingBOMMatch[]>([]);
  const [bomCpuFilter, setBomCpuFilter] = useState("");
  const [bomRamFilter, setBomRamFilter] = useState("");
  const [vciResult, setVciResult] = useState<VCIResult | null>(null);
  const [rdsInstances, setRdsInstances] = useState<RDSInstanceConfig[]>([]);
  const [rdsResult, setRdsResult] = useState<RDSResult | null>(null);
  const [bomSubMode, setBomSubMode] = useState<"ecs" | "vke" | "rds" | "addons">("ecs");
  const [vciWorkloads, setVciWorkloads] = useState<VCIWorkload[]>([]);
  const [vkeInfra, setVkeInfra] = useState<VKEInfraConfig>({ ...DEFAULT_VKE_INFRA });
  const [kurs] = useState<number>(17000); // IDR per USD

  // Infrastructure Services (Others section)
  const [infraServices, setInfraServices] = useState<InfraServiceConfig>({
    natGateway: { enabled: false, billingMode: "payg", newConnPerSec: 1000, concurrentConn: 10000, dataGB: 10 },
    vpnGateway: { enabled: false, bandwidthMbps: 10, enableIPsec: true, enableSSL: false, billingMode: "payg" },
    ipsecVPN: { enabled: false, dataGB: 100 },
    nlb: { enabled: false, packageType: "small1" },
    clb: { enabled: false, billingMode: "payg", lcuCount: 10 },
    alb: { enabled: false, lcuCount: 5 },
  });

  // Add-ons selection (EBS, FileNAS, TOS, NAT, VPN, LoadBalancer)
  const [addonsSelection, setAddonsSelection] = useState<{
    ebs: { enabled: boolean; billingMode: "payg" | "subs"; sizeGB: number; spec: "PL0" | "PL1" | "PL2" | "FlexPL" };
    filenas: { enabled: boolean; billingMode: "payg" | "subs"; sizeGB: number; spec: "Extreme" };
    tos: { enabled: boolean; billingMode: "payg" | "subs"; storageGB: number; egressGB: number; storageClass: "Standard" | "Infrequent" | "Archive" };
    nat: { enabled: boolean; billingMode: "payg" | "subs"; newConnPerSec: number; concurrentConn: number; dataGB: number; spec: "small" | "medium" | "large" };
    vpn: { enabled: boolean; billingMode: "payg" | "subs"; bandwidthMbps: number; enableIPsec: boolean; enableSSL: boolean };
    lb: { enabled: boolean; billingMode: "payg" | "subs"; type: "nlb" | "clb" | "alb"; lcuCount: number; spec: "small1" | "small2" | "medium" | "large" };
  }>({
    ebs: { enabled: false, billingMode: "payg", sizeGB: 100, spec: "PL0" },
    filenas: { enabled: false, billingMode: "payg", sizeGB: 100, spec: "Extreme" },
    tos: { enabled: false, billingMode: "payg", storageGB: 500, egressGB: 50, storageClass: "Standard" },
    nat: { enabled: false, billingMode: "payg", newConnPerSec: 1000, concurrentConn: 10000, dataGB: 10, spec: "small" },
    vpn: { enabled: false, billingMode: "payg", bandwidthMbps: 10, enableIPsec: true, enableSSL: false },
    lb: { enabled: false, billingMode: "payg", type: "clb", lcuCount: 10, spec: "small1" },
  });

  const resolveAndCalculate = (provider: CloudProvider, instances: { instanceType: string; count: number; category: string; os?: string; systemDiskSizeGB?: number; dataDiskSizeGB?: number; dataDiskCount?: number }[], useAddOns?: InstanceAddOnConfig) => {
    const catalog = getCatalog(provider);
    const resolvedInstances: InstanceSpec[] = [];
    for (const inst of instances) {
      const found = catalog.find((c) => c.instanceType.toLowerCase() === inst.instanceType.toLowerCase());
      if (found) {
        for (let i = 0; i < inst.count; i++) {
          resolvedInstances.push({
            ...found,
            os: (inst.os as OSType) || "Linux",
            systemDiskSizeGB: inst.systemDiskSizeGB,
            dataDiskSizeGB: inst.dataDiskSizeGB,
            dataDiskCount: inst.dataDiskCount,
          });
        }
      }
    }
    if (resolvedInstances.length === 0) {
      setError("Instance type tidak ditemukan di katalog. Pastikan nama instance type benar.");
      return;
    }
    const tcoResult = calculateTCO(provider, resolvedInstances, targetRegion, useAddOns || addOns, tosConfig);
    setResult(tcoResult);
  };

  const handleManualCalculate = () => {
    if (!configText.trim()) { setError("Silakan masukkan konfigurasi cloud terlebih dahulu."); setResult(null); return; }
    setIsCalculating(true); setError(null); setAiExplanation(null); setFollowUpQuestions([]);
    setTimeout(() => {
      const parsed = parseConfigText(configText);
      if (!parsed) { setError("Tidak dapat mendeteksi provider cloud atau instance type."); setResult(null); setIsCalculating(false); return; }
      resolveAndCalculate(parsed.provider, parsed.instances.map(i => ({ instanceType: i.instanceType, count: 1, category: i.category })));
      setIsCalculating(false);
    }, 300);
  };

  const handleAICalculate = async (followUpContext?: string) => {
    const msg = followUpContext || aiMessage;
    if (!msg.trim()) { setError("Silakan deskripsikan kebutuhan cloud Anda."); setResult(null); return; }
    setIsCalculating(true); setError(null); setAiExplanation(null); setFollowUpQuestions([]); setPendingLLMResult(null);
    try {
      const res = await fetch("/api/parse-config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: msg }) });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Gagal memproses dengan AI."); setIsCalculating(false); return; }
      const llmResult = data as LLMResponse;

      // Check if AI understood the request
      if (llmResult.understood === false) {
        setNotUnderstoodMessage(llmResult.explanation || "Maaf, saya tidak dapat memahami permintaan Anda. Silakan deskripsikan kebutuhan VM/instance cloud Anda dengan lebih detail.");
        setShowNotUnderstood(true);
        setIsCalculating(false);
        return;
      }

      if (!llmResult.instances || llmResult.instances.length === 0) { setError("AI tidak dapat mengidentifikasi konfigurasi cloud. Coba sebutkan jumlah VM, spesifikasi (vCPU/RAM), dan OS yang dibutuhkan."); setIsCalculating(false); return; }

      // If provider is null, default to AWS (no follow-up question)
      if (!llmResult.provider) {
        llmResult.provider = "aws";
      }

      setAiExplanation(llmResult.explanation);

      // Check for follow-up questions
      if (llmResult.needsFollowUp && llmResult.followUpQuestions && llmResult.followUpQuestions.length > 0) {
        setFollowUpQuestions(llmResult.followUpQuestions);
        setPendingLLMResult(llmResult);
        setIsCalculating(false);
        return;
      }

      // Merge LLM addOns
      if (llmResult.addOns) {
        const mergedAddOns = { ...addOns, ...llmResult.addOns };
        setAddOns(mergedAddOns);
        resolveAndCalculate(llmResult.provider, llmResult.instances, mergedAddOns);
      } else {
        resolveAndCalculate(llmResult.provider, llmResult.instances, addOns);
      }
    } catch { setError("Gagal terhubung ke AI service."); }
    setIsCalculating(false);
  };

  const handleFollowUpSubmit = () => {
    if (!pendingLLMResult) return;
    // Build context from follow-up answers
    const answers = Object.entries(followUpAnswers).map(([field, answer]) => `${field}: ${answer}`).join(", ");
    const context = `${aiMessage}\n\nClarification: ${answers}`;
    setFollowUpQuestions([]);
    setFollowUpAnswers({});
    setPendingLLMResult(null);

    // If user changed provider in follow-up, re-send to LLM for proper instance mapping
    const providerAnswer = followUpAnswers["provider"];
    if (providerAnswer) {
      const providerMap: Record<string, string> = { "AWS": "AWS", "GCP": "GCP", "Azure": "Azure" };
      const newProvider = providerMap[providerAnswer]?.toLowerCase() as CloudProvider | undefined;
      if (newProvider && newProvider !== pendingLLMResult.provider) {
        // Re-send with explicit provider so LLM maps to correct instance types
        handleAICalculate(context);
        return;
      }
    }

    // Otherwise, calculate with current result
    const llmResult = pendingLLMResult;
    if (llmResult.addOns) {
      const mergedAddOns = { ...addOns, ...llmResult.addOns };
      setAddOns(mergedAddOns);
      resolveAndCalculate(llmResult.provider!, llmResult.instances, mergedAddOns);
    } else {
      resolveAndCalculate(llmResult.provider!, llmResult.instances, addOns);
    }
    setIsCalculating(false);
  };

  const handleCalculate = () => {
    setFollowUpQuestions([]);
    setPendingLLMResult(null);
    if (inputMode === "manual") handleManualCalculate();
    else if (inputMode === "bom") {
      // Always use handleBOMGenerate for all sub-modes (ecs, vke, rds)
      // It handles ECS, VKE, and RDS calculations together
      handleBOMGenerate();
    }
    else handleAICalculate();
  };

  const addVCIWorkload = () => {
    const newId = `wl${Date.now()}`;
    setVciWorkloads([...vciWorkloads, { id: newId, name: `workload-${vciWorkloads.length + 1}`, family: "vci.u1", vcpu: 2, memoryGB: 4, replicas: 1, runningHoursPerDay: 24, daysPerMonth: 30 }]);
  };

  const updateVCIWorkload = (id: string, field: keyof VCIWorkload, value: string | number | VCIInstanceFamily) => {
    setVciWorkloads(vciWorkloads.map((w) => w.id === id ? { ...w, [field]: value } : w));
  };

  const removeVCIWorkload = (id: string) => {
    setVciWorkloads(vciWorkloads.filter((w) => w.id !== id));
  };

  const handleBOMGenerate = () => {
    setError(null);
    // Validate based on what's selected (VKE is detected regardless of current tab)
    const hasECS = bomSelections.length > 0;
    const hasVKE = vkeInfra.vkeComputeMode === "vci"
      ? vciWorkloads.length > 0
      : vkeInfra.vkeNodeSelections.length > 0;
    const hasRDS = rdsInstances.length > 0;
    const hasAddons = Object.values(addonsSelection).some((a: any) => a.enabled);
    const hasInfraServices = Object.values(infraServices).some((s: any) => s.enabled);

    if (!hasECS && !hasVKE && !hasRDS && !hasAddons && !hasInfraServices) {
      setError("Pilih minimal 1 instance ECS, VKE workload, RDS database, atau infrastruktur addon untuk generate BOM.");
      return;
    }

    // Validate VKE workloads if VKE compute is present
    if (hasVKE && vkeInfra.vkeComputeMode === "vci") {
      const valid = vciWorkloads.every((w) => w.vcpu > 0 && w.memoryGB > 0 && w.replicas > 0);
      if (!valid) { setError("Semua VCI workload harus memiliki vCPU > 0, Memory > 0, dan Replicas > 0."); return; }
    }

    setIsCalculating(true);
    try {
      // 1. Calculate ECS (if selections exist)
      if (hasECS) {
        const tcoResult = generateByteplusBOM(bomSelections, targetRegion, addOns, tosConfig);
        setResult(tcoResult);
      } else {
        // Create a minimal result object so ByteplusBOM always renders
        // This allows VKE and RDS tables to show even without ECS selections
        setResult({
          provider: "aws" as CloudProvider,
          targetRegion,
          defaultAddOns: addOns,
          tosConfig,
          comparisons: [],
          totalSourceMonthly: 0,
          totalByteplusMonthly: 0,
          totalByteplusComputeMonthly: 0,
          totalByteplusAddOnsMonthly: 0,
          tosMonthlyCost: 0,
          totalMonthlySavings: 0,
          totalYearlySavings: 0,
          totalSavingsPercent: 0,
          totalByteplusYearly1: 0,
          totalByteplusYearly3: 0,
        });
      }

      // 2. Calculate VKE (only if in VKE mode and has workloads/nodes)
      if (hasVKE) {
        const vciRes = calculateVCI(vciWorkloads, targetRegion, vkeInfra);
        setVciResult(vciRes);
      } else {
        setVciResult(null);
      }

      // 3. Calculate RDS (only if instances exist)
      if (hasRDS) {
        const rdsRes = calculateRDS(rdsInstances, targetRegion);
        setRdsResult(rdsRes);
      } else {
        setRdsResult(null);
      }

      setAiExplanation(null);
    } catch (e) {
      setError("Terjadi kesalahan saat menghitung BOM: " + (e instanceof Error ? e.message : "unknown error"));
    }
    setIsCalculating(false);
  };

  const handleBomAIAnalyze = async () => {
    if (!bomAiMessage.trim()) { setError("Silakan deskripsikan kebutuhan VM Anda."); return; }
    setBomAiAnalyzing(true); setError(null); setBomPendingMatches([]); setResult(null);
    try {
      const res = await fetch("/api/parse-config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: bomAiMessage }) });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Gagal memproses dengan AI."); setBomAiAnalyzing(false); return; }
      const llmResult = data as LLMResponse;

      if (llmResult.understood === false) {
        setNotUnderstoodMessage(llmResult.explanation || "Maaf, saya tidak dapat memahami permintaan Anda.");
        setShowNotUnderstood(true);
        setBomAiAnalyzing(false);
        return;
      }

      if (!llmResult.instances || llmResult.instances.length === 0) {
        setError("AI tidak dapat mengidentifikasi instance. Coba sebutkan jumlah VM, vCPU, RAM, dan OS.");
        setBomAiAnalyzing(false);
        return;
      }

      const provider = llmResult.provider || "aws";
      const mergedAddOns = llmResult.addOns ? { ...addOns, ...llmResult.addOns } : addOns;
      if (llmResult.addOns) setAddOns(mergedAddOns);

      // For each parsed instance, find ALL matching Byteplus candidates
      const catalog = getCatalog(provider);
      const pending: PendingBOMMatch[] = [];

      for (const inst of llmResult.instances) {
        const found = catalog.find((c) => c.instanceType.toLowerCase() === inst.instanceType.toLowerCase());
        if (!found) continue;

        const candidates = findAllByteplusMatches(found.vcpu, found.memoryGB, targetRegion, mergedAddOns.processorPreference);
        if (candidates.length === 0) continue;

        pending.push({
          vcpu: found.vcpu,
          memoryGB: found.memoryGB,
          count: inst.count,
          osType: (inst.os as OSType) || "Linux",
          systemDiskSizeGB: inst.systemDiskSizeGB,
          dataDiskSizeGB: inst.dataDiskSizeGB,
          dataDiskCount: inst.dataDiskCount,
          candidates,
          selectedIndex: 0,
        });
      }

      if (pending.length === 0) {
        setError("AI tidak dapat menemukan instance Byteplus yang sesuai.");
        setBomAiAnalyzing(false);
        return;
      }

      // Check if any pending match has multiple candidates
      const hasMultiple = pending.some((p) => p.candidates.length > 1);

      if (hasMultiple) {
        // Show candidate selection UI
        setBomPendingMatches(pending);
      } else {
        // All have only 1 candidate, auto-generate BOM
        const selections: BOMSelection[] = pending.map((p) => ({
          instanceType: p.candidates[0].instanceType,
          count: p.count,
          systemDiskSizeGB: p.systemDiskSizeGB || mergedAddOns.systemDiskSizeGB,
          dataDiskSizeGB: p.dataDiskSizeGB,
          dataDiskCount: p.dataDiskCount,
          osType: p.osType,
        }));
        setBomSelections(selections);
        const tcoResult = generateByteplusBOM(selections, targetRegion, mergedAddOns, tosConfig);
        setResult(tcoResult);
        setAiExplanation(null);
      }
    } catch {
      setError("Gagal terhubung ke AI service.");
    }
    setBomAiAnalyzing(false);
  };

  const handleBomConfirmSelections = () => {
    if (bomPendingMatches.length === 0) return;
    const selections: BOMSelection[] = bomPendingMatches.map((p) => ({
      instanceType: p.candidates[p.selectedIndex].instanceType,
      count: p.count,
      systemDiskSizeGB: p.systemDiskSizeGB || addOns.systemDiskSizeGB,
      dataDiskSizeGB: p.dataDiskSizeGB,
      dataDiskCount: p.dataDiskCount,
      osType: p.osType,
    }));
    setBomSelections(selections);
    setBomPendingMatches([]);
    const tcoResult = generateByteplusBOM(selections, targetRegion, addOns, tosConfig);
    setResult(tcoResult);
    setAiExplanation(null);
  };

  const loadExample = (provider: "aws" | "gcp" | "azure") => { setConfigText(EXAMPLES[provider]); setResult(null); setError(null); setAiExplanation(null); setFollowUpQuestions([]); };
  const loadAIExample = (idx: number) => { setAiMessage(AI_EXAMPLES[idx]); setResult(null); setError(null); setAiExplanation(null); setFollowUpQuestions([]); };

  return (
    <div className="min-h-screen bg-[var(--bg-primary)]">
      <header className="border-b border-[var(--border-color)] bg-[var(--bg-secondary)]">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-white text-lg">T</div>
            <div>
              <h1 className="text-xl font-bold text-[var(--text-primary)]">TCO to Byteplus</h1>
              <p className="text-xs text-[var(--text-secondary)]">Total Cost of Ownership Calculator</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="px-3 py-1 rounded-full text-xs font-medium bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">ECS / VKE / Compute</span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        <div className="text-center mb-10">
          <h2 className="text-3xl font-bold text-[var(--text-primary)] mb-3">Bandingkan TCO Cloud ke Byteplus</h2>
          <p className="text-[var(--text-secondary)] max-w-2xl mx-auto">Deskripsikan kebutuhan compute Anda atau paste konfigurasi dari AWS, GCP, atau Azure dan dapatkan estimasi penghematan biaya jika migrasi ke Byteplus Cloud.</p>
        </div>

        {/* Input Mode Toggle */}
        <div className="flex justify-center mb-6">
          <div className="inline-flex rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] p-1">
            <button onClick={() => { setInputMode("ai"); setResult(null); setError(null); setAiExplanation(null); setFollowUpQuestions([]); setVciResult(null); }} className={`px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${inputMode === "ai" ? "bg-indigo-600 text-white" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`}>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg> AI Assist
            </button>
            <button onClick={() => { setInputMode("manual"); setResult(null); setError(null); setAiExplanation(null); setFollowUpQuestions([]); setVciResult(null); }} className={`px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${inputMode === "manual" ? "bg-indigo-600 text-white" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`}>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg> Manual
            </button>
            <button onClick={() => { setInputMode("bom"); setResult(null); setError(null); setAiExplanation(null); setFollowUpQuestions([]); setBomSelections([]); setBomPendingMatches([]); setVciResult(null); }} className={`px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${inputMode === "bom" ? "bg-green-600 text-white" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`}>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg> BOM
            </button>
          </div>
        </div>

        {/* AI Mode */}
        {inputMode === "ai" && (
          <div className="space-y-4 mb-8">
            <div className="flex flex-wrap justify-center gap-2">
              {AI_EXAMPLES.map((ex, idx) => (
                <button key={idx} onClick={() => loadAIExample(idx)} className="px-3 py-1.5 rounded-full text-xs text-[var(--text-secondary)] bg-[var(--bg-card)] border border-[var(--border-color)] hover:border-indigo-500/30 hover:text-indigo-400 transition-colors truncate max-w-xs">{ex}</button>
              ))}
            </div>
            <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] p-6">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-6 h-6 rounded-full bg-indigo-600 flex items-center justify-center"><svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg></div>
                <label className="text-sm font-medium text-[var(--text-secondary)]">Deskripsikan kebutuhan cloud Anda</label>
              </div>
              <textarea ref={inputRef} value={aiMessage} onChange={(e) => { setAiMessage(e.target.value); setError(null); }} placeholder="Contoh: Saya butuh 5 VM di AWS, 3 Linux dan 2 Windows, masing-masing 4 vCPU 16GB RAM" className="w-full h-32 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-4 py-3 text-sm text-[var(--text-primary)] placeholder-[var(--text-secondary)]/50 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 resize-none" />
              <p className="text-xs text-[var(--text-secondary)] mt-2">Default: OS Linux (free), 1 EIP per ECS (PAYG traffic 200Mbps). AI akan bertanya jika ada yang perlu diklarifikasi.</p>
            </div>
          </div>
        )}

        {/* Manual Mode */}
        {inputMode === "manual" && (
          <div className="space-y-4 mb-8">
            <div className="flex justify-center gap-3">
              <button onClick={() => loadExample("aws")} className="px-4 py-2 rounded-lg text-sm font-medium bg-[#FF9900]/10 text-[#FF9900] border border-[#FF9900]/20 hover:bg-[#FF9900]/20 transition-colors">AWS EC2</button>
              <button onClick={() => loadExample("gcp")} className="px-4 py-2 rounded-lg text-sm font-medium bg-[#4285F4]/10 text-[#4285F4] border border-[#4285F4]/20 hover:bg-[#4285F4]/20 transition-colors">GCP Compute</button>
              <button onClick={() => loadExample("azure")} className="px-4 py-2 rounded-lg text-sm font-medium bg-[#0078D4]/10 text-[#0078D4] border border-[#0078D4]/20 hover:bg-[#0078D4]/20 transition-colors">Azure VM</button>
            </div>
            <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] p-6">
              <div className="flex items-center justify-between mb-4">
                <label className="text-sm font-medium text-[var(--text-secondary)]">Paste konfigurasi cloud Anda</label>
                <span className="text-xs text-[var(--text-secondary)]">Format: nama instance type</span>
              </div>
              <textarea value={configText} onChange={(e) => { setConfigText(e.target.value); setError(null); }} placeholder={`Contoh:\nAWS EC2 Configuration:\n- 2x m6i.xlarge\n- 1x c6i.2xlarge`} className="w-full h-48 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-4 py-3 text-sm text-[var(--text-primary)] placeholder-[var(--text-secondary)]/50 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 resize-none font-mono" />
            </div>
          </div>
        )}

        {/* BOM Mode */}
        {inputMode === "bom" && (
          <div className="space-y-4 mb-8">
            {/* BOM Sub-mode Selector: ECS vs VKE */}
            <div className="flex gap-2">
              <button onClick={() => { setBomSubMode("ecs"); setError(null); }} className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${bomSubMode === "ecs" ? "bg-indigo-600 text-white" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border border-[var(--border-color)] hover:text-[var(--text-primary)]"}`}>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg> ECS (VM)
              </button>
              <button onClick={() => { setBomSubMode("vke"); setError(null); }} className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${bomSubMode === "vke" ? "bg-purple-600 text-white" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border border-[var(--border-color)] hover:text-[var(--text-primary)]"}`}>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.384-.477a6 6 0 00-3.47.477l-3.343 1.5a2 2 0 00-.957.894L4.5 20.5h6.5m8-5l-1.5-2.5a2 2 0 00-1.022-.547l-2.384-.477a6 6 0 00-3.47.477L8.5 14.5m11 1l-3.5 5m-7-5l-3.5 5" /></svg> VKE (Container)
              </button>
              <button onClick={() => { setBomSubMode("rds"); setError(null); }} className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${bomSubMode === "rds" ? "bg-amber-600/20 text-amber-400 border-amber-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)] hover:text-[var(--text-primary)]"}`}>
                Database (RDS)
              </button>
              <button onClick={() => { setBomSubMode("addons"); setError(null); }} className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${bomSubMode === "addons" ? "bg-cyan-600/20 text-cyan-400 border-cyan-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)] hover:text-[var(--text-primary)]"}`}>
                Add-ons
              </button>
            </div>

            {/* === BOM: ECS Sub-mode === */}
            {bomSubMode === "ecs" && (
            <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] p-6">
              <div className="flex items-center gap-2 mb-4">
                <div className="w-6 h-6 rounded-full bg-green-600 flex items-center justify-center"><svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg></div>
                <label className="text-sm font-medium text-[var(--text-secondary)]">Pilih instance Byteplus untuk Bill of Materials</label>
              </div>

              {/* AI Analyze - describe needs in natural language */}
              <div className="bg-green-500/5 border border-green-500/20 rounded-lg p-4 mb-4">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-5 h-5 rounded-full bg-green-600 flex items-center justify-center"><svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg></div>
                  <label className="text-xs font-medium text-green-400">AI Analyze - deskripsikan kebutuhan Anda</label>
                </div>
                <textarea value={bomAiMessage} onChange={(e) => { setBomAiMessage(e.target.value); setError(null); }} disabled={bomAiAnalyzing} placeholder="Contoh: Saya butuh 2 vm, 2core 4gb ram 60gb ssd dan 2core 4gb ram 100gb ssd" className="w-full h-20 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-3 py-2 text-xs text-[var(--text-primary)] placeholder-[var(--text-secondary)]/50 focus:outline-none focus:ring-2 focus:ring-green-500/50 resize-none disabled:opacity-50" />
                <div className="flex items-center justify-between mt-2">
                  <p className="text-[10px] text-[var(--text-secondary)]">AI akan memilih instance Byteplus yang sesuai. Anda bisa menyesuaikan manual di bawah.</p>
                  <button onClick={handleBomAIAnalyze} disabled={bomAiAnalyzing} className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-green-600 text-white hover:bg-green-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5 shrink-0">
                    {bomAiAnalyzing ? (
                      <><svg className="animate-spin h-3.5 w-3.5" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>Analyzing...</>
                    ) : (
                      <><svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>AI Analyze</>
                    )}
                  </button>
                </div>

                {/* Progress Bar */}
                {bomAiAnalyzing && (
                  <div className="mt-3 space-y-2">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 bg-[var(--bg-primary)] rounded-full overflow-hidden border border-green-500/20">
                        <div className="h-full bg-gradient-to-r from-green-600 to-emerald-400 rounded-full animate-pulse" style={{ width: "100%", transition: "width 0.5s ease-in-out" }} />
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-green-400/70">
                      <svg className="animate-spin h-3 w-3" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                      <span>AI sedang menganalisis kebutuhan Anda dan mencocokkan dengan instance Byteplus...</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Candidate Selection - shown when AI finds multiple matching instances */}
              {bomPendingMatches.length > 0 && (
                <div className="bg-amber-500/5 border border-amber-500/20 rounded-lg p-4 mb-4">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-5 h-5 rounded-full bg-amber-500 flex items-center justify-center"><svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg></div>
                    <label className="text-xs font-medium text-amber-400">Pilih Instance - Pilih kategori yang sesuai untuk setiap VM</label>
                  </div>
                  <div className="space-y-3">
                    {bomPendingMatches.map((pm, pmIdx) => (
                      <div key={pmIdx} className="bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50">
                        <div className="flex items-center gap-2 mb-2">
                          <span className="text-xs font-semibold text-[var(--text-primary)]">VM {pmIdx + 1}</span>
                          <span className="text-[10px] text-[var(--text-secondary)]">{pm.vcpu} vCPU / {pm.memoryGB} GB RAM</span>
                          <span className="text-[10px] text-[var(--text-secondary)]">x{pm.count}</span>
                          <span className="text-[10px] text-[var(--text-secondary)]">{pm.osType}</span>
                          {pm.systemDiskSizeGB && <span className="text-[10px] text-[var(--text-secondary)]">{pm.systemDiskSizeGB}GB SSD</span>}
                          {!pm.candidates[0].exactMatch && <span className="text-[10px] text-amber-400/70">(upsized)</span>}
                        </div>
                        <div className="space-y-1.5">
                          {pm.candidates.map((cand, cIdx) => (
                            <button key={cIdx} onClick={() => { const next = [...bomPendingMatches]; next[pmIdx] = { ...pm, selectedIndex: cIdx }; setBomPendingMatches(next); }} className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left transition-colors border ${pm.selectedIndex === cIdx ? "bg-green-600/15 border-green-500/40" : "bg-[var(--bg-card)] border-[var(--border-color)] hover:border-green-500/20"}`}>
                              <div className="flex items-center gap-3">
                                <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${pm.selectedIndex === cIdx ? "border-green-500 bg-green-500" : "border-[var(--border-color)]"}`}>
                                  {pm.selectedIndex === cIdx && <div className="w-2 h-2 rounded-full bg-white" />}
                                </div>
                                <span className="text-xs font-mono text-[var(--text-primary)]">{cand.instanceType}</span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">{cand.category}</span>
                                <span className="text-[10px] text-[var(--text-secondary)]">{cand.processor}</span>
                              </div>
                              <span className="text-xs text-green-400 font-medium">${cand.pricePerMonth.toFixed(2)}/mo</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                    <button onClick={handleBomConfirmSelections} className="w-full px-4 py-2.5 rounded-lg text-sm font-semibold bg-green-600 text-white hover:bg-green-500 transition-colors flex items-center justify-center gap-2">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                      Konfirmasi & Generate BOM
                    </button>
                  </div>
                </div>
              )}

              {/* Divider */}
              <div className="flex items-center gap-3 mb-4">
                <div className="h-px bg-[var(--border-color)] flex-1" />
                <span className="text-[10px] text-[var(--text-secondary)] font-medium">atau pilih manual</span>
                <div className="h-px bg-[var(--border-color)] flex-1" />
              </div>

              {/* Search + Category + Core/RAM Filter */}
              <div className="flex gap-3 mb-4 flex-wrap">
                <input type="text" value={bomSearch} onChange={(e) => setBomSearch(e.target.value)} placeholder="Cari instance type..." className="flex-1 min-w-[150px] bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-3 py-2 text-xs text-[var(--text-primary)] placeholder-[var(--text-secondary)]/50 focus:outline-none focus:ring-2 focus:ring-green-500/50" />
                <select value={bomCategory} onChange={(e) => setBomCategory(e.target.value)} className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-green-500/50">
                  <option value="all">All Categories</option>
                  {[...new Set(byteplusCatalog.map((i) => i.category))].sort().map((cat) => (<option key={cat} value={cat}>{cat}</option>))}
                </select>
                <div className="flex items-center gap-1">
                  <input type="number" min={1} max={200} value={bomCpuFilter} onChange={(e) => setBomCpuFilter(e.target.value)} placeholder="vCPU" className="w-16 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-2 py-2 text-xs text-[var(--text-primary)] placeholder-[var(--text-secondary)]/50 focus:outline-none focus:ring-2 focus:ring-green-500/50 text-center" />
                  <span className="text-[10px] text-[var(--text-secondary)]">core</span>
                </div>
                <div className="flex items-center gap-1">
                  <input type="number" min={1} max={2000} value={bomRamFilter} onChange={(e) => setBomRamFilter(e.target.value)} placeholder="RAM" className="w-16 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-2 py-2 text-xs text-[var(--text-primary)] placeholder-[var(--text-secondary)]/50 focus:outline-none focus:ring-2 focus:ring-green-500/50 text-center" />
                  <span className="text-[10px] text-[var(--text-secondary)]">GB</span>
                </div>
                {(bomCpuFilter || bomRamFilter) && (
                  <button onClick={() => { setBomCpuFilter(""); setBomRamFilter(""); }} className="px-2 py-2 rounded-lg text-[10px] text-red-400 hover:text-red-300 border border-red-500/20 hover:border-red-500/30 transition-colors">Clear</button>
                )}
              </div>

              {/* Instance List */}
              <div className="max-h-64 overflow-y-auto bg-[var(--bg-primary)] rounded-lg border border-[var(--border-color)]">
                {byteplusCatalog
                  .filter((i) => {
                    const hasRegion = i.regions[targetRegion] || i.regions["Asia Pacific (Jakarta)"];
                    if (!hasRegion) return false;
                    if (bomCategory !== "all" && i.category !== bomCategory) return false;
                    if (bomSearch && !i.instanceType.toLowerCase().includes(bomSearch.toLowerCase())) return false;
                    if (bomCpuFilter && i.vcpu !== parseInt(bomCpuFilter)) return false;
                    if (bomRamFilter && i.memoryGB !== parseInt(bomRamFilter)) return false;
                    return true;
                  })
                  .slice(0, 100)
                  .map((inst) => {
                    const pricing = getPricingForRegion(inst, targetRegion);
                    return (
                      <div key={inst.instanceType} className="flex items-center justify-between px-3 py-2 border-b border-[var(--border-color)]/30 hover:bg-[var(--bg-card)]/50 transition-colors">
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-mono text-[var(--text-primary)]">{inst.instanceType}</span>
                          <span className="text-[10px] text-[var(--text-secondary)]">{inst.vcpu}C / {inst.memoryGB}GB</span>
                          <span className="text-[10px] text-[var(--text-secondary)]">{inst.category}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-green-400">${pricing?.monthly.toFixed(2)}/mo</span>
                          <button onClick={() => { setBomSelections([...bomSelections, { instanceType: inst.instanceType, count: 1, billingType: "payg" }]); }} className="px-2 py-1 rounded text-[10px] font-medium transition-colors bg-green-600/20 text-green-400 border border-green-500/30 hover:bg-green-600/30">
                            + Add
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>

              {/* Selected Instances */}
              {bomSelections.length > 0 && (
                <div className="mt-4 space-y-2">
                  <p className="text-xs font-medium text-[var(--text-secondary)] mb-2">Selected Instances ({bomSelections.length})</p>
                  {bomSelections.map((sel, idx) => {
                    const inst = byteplusCatalog.find((i) => i.instanceType === sel.instanceType);
                    const pricing = inst ? getPricingForRegion(inst, targetRegion) : null;
                    const isSubs = sel.billingType === "subscription";
                    const paygHours = isSubs ? 744 : (sel.customHoursPerMonth && sel.customHoursPerMonth > 0 ? sel.customHoursPerMonth : 744);
                    const monthlyPrice = isSubs ? (pricing?.monthly || 0) : (pricing?.postpaid || 0) * paygHours;
                    const hourlyPrice = isSubs ? (pricing?.monthly || 0) / 744 : (pricing?.postpaid || 0);
                    return (
                      <div key={idx} className="flex items-center gap-3 bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50 flex-wrap">
                        <button onClick={() => { setBomSelections(bomSelections.filter((_, i) => i !== idx)); }} className="text-red-400 hover:text-red-300 transition-colors shrink-0" title="Remove">
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                        </button>
                        <span className="text-xs font-mono text-[var(--text-primary)] flex-1">{sel.instanceType}</span>
                        <span className="text-[10px] text-[var(--text-secondary)]">{inst?.vcpu}C/{inst?.memoryGB}GB</span>
                        {/* Billing Type Toggle */}
                        <div className="flex items-center gap-1">
                          <button onClick={() => { const next = [...bomSelections]; next[idx] = { ...sel, billingType: "payg" }; setBomSelections(next); }} className={`px-2 py-1 rounded text-[10px] font-medium border transition-colors ${!isSubs ? "bg-orange-600/20 text-orange-400 border-orange-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>PAYG</button>
                          <button onClick={() => { const next = [...bomSelections]; next[idx] = { ...sel, billingType: "subscription" }; setBomSelections(next); }} className={`px-2 py-1 rounded text-[10px] font-medium border transition-colors ${isSubs ? "bg-blue-600/20 text-blue-400 border-blue-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>SUBS</button>
                        </div>
                        {/* PAYG Custom Hours Input (only for PAYG billing) */}
                        {!isSubs && (
                          <div className="flex items-center gap-1" title="Jumlah jam penggunaan per bulan (default 744 = 24h × 31d)">
                            <input type="number" min={1} max={744} value={paygHours} onChange={(e) => { const next = [...bomSelections]; next[idx] = { ...sel, customHoursPerMonth: Math.min(744, Math.max(1, parseInt(e.target.value) || 744)) }; setBomSelections(next); }} className="w-16 bg-[var(--bg-card)] border border-orange-500/30 rounded px-2 py-1 text-xs text-orange-400 text-center font-mono" />
                            <span className="text-[10px] text-[var(--text-secondary)]">hrs/mo</span>
                          </div>
                        )}
                        <div className="flex items-center gap-1">
                          <input type="number" min={1} max={100} value={sel.count} onChange={(e) => { const next = [...bomSelections]; next[idx] = { ...sel, count: parseInt(e.target.value) || 1 }; setBomSelections(next); }} className="w-14 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                          <span className="text-[10px] text-[var(--text-secondary)]">qty</span>
                        </div>
                        <select value={sel.osType || "Linux"} onChange={(e) => { const next = [...bomSelections]; next[idx] = { ...sel, osType: e.target.value as any }; setBomSelections(next); }} className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)]">
                          <option value="Linux">Linux</option>
                          <option value="Windows">Windows</option>
                          <option value="RHEL">RHEL</option>
                          <option value="SUSE">SUSE</option>
                        </select>
                        <span className="text-xs text-green-400 font-medium">${(monthlyPrice * sel.count).toFixed(2)}/mo</span>
                        <span className="text-[10px] text-[var(--text-secondary)]">${hourlyPrice.toFixed(4)}/hr{!isSubs && paygHours !== 744 ? ` ×${paygHours}h` : ""}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Add-on Config (collapsible) - Disk, EIP, Snapshot, Object Storage */}
              <details className="mt-4">
                <summary className="text-xs font-medium text-[var(--text-secondary)] cursor-pointer hover:text-[var(--text-primary)]">Add-on Settings (Disk, EIP, Snapshot, Object Storage)</summary>
                <div className="mt-3 space-y-4">
                  {/* Disk Settings */}
                  <div className="bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50">
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-medium text-[var(--text-primary)]">Disk (EBS)</label>
                      <button onClick={() => setAddOns({ ...addOns, systemDiskSizeGB: addOns.systemDiskSizeGB > 0 ? 0 : 40 })} className={`px-2 py-1 rounded text-[10px] font-medium border ${addOns.systemDiskSizeGB > 0 ? "bg-yellow-600/20 text-yellow-400 border-yellow-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>{addOns.systemDiskSizeGB > 0 ? "ON" : "OFF"}</button>
                    </div>
                    {addOns.systemDiskSizeGB > 0 && (
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-[10px] text-[var(--text-secondary)] block mb-1">System Disk Type</label>
                          <select value={addOns.systemDiskType} onChange={(e) => setAddOns({ ...addOns, systemDiskType: e.target.value as any })} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)]">
                            {volumePricing.map((v) => (<option key={v.type} value={v.type}>{v.label}</option>))}
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] text-[var(--text-secondary)] block mb-1">System Disk Size (GB)</label>
                          <input type="number" min={20} max={2048} value={addOns.systemDiskSizeGB} onChange={(e) => setAddOns({ ...addOns, systemDiskSizeGB: parseInt(e.target.value) || 40 })} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                        </div>
                        <div>
                          <label className="text-[10px] text-[var(--text-secondary)] block mb-1">Data Disk Type</label>
                          <select value={addOns.dataDiskType} onChange={(e) => setAddOns({ ...addOns, dataDiskType: e.target.value as any })} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)]">
                            {volumePricing.map((v) => (<option key={v.type} value={v.type}>{v.label}</option>))}
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] text-[var(--text-secondary)] block mb-1">Data Disk Size (GB, max 10TB)</label>
                          <input type="number" min={0} max={10240} value={addOns.dataDiskSizeGB} onChange={(e) => setAddOns({ ...addOns, dataDiskSizeGB: parseInt(e.target.value) || 0, dataDiskCount: (parseInt(e.target.value) || 0) > 0 ? 1 : 0 })} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                        </div>
                        {/* Snapshot */}
                        <div className="col-span-2 flex items-center gap-2 pt-2 border-t border-[var(--border-color)]/30">
                          <label className="text-[10px] text-[var(--text-secondary)]">Snapshot</label>
                          <button onClick={() => setAddOns({ ...addOns, snapshotEnabled: !addOns.snapshotEnabled, snapshotSizeGB: !addOns.snapshotEnabled ? addOns.systemDiskSizeGB + addOns.dataDiskSizeGB : 0 })} className={`px-2 py-1 rounded text-[10px] font-medium border ${addOns.snapshotEnabled ? "bg-cyan-600/20 text-cyan-400 border-cyan-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>{addOns.snapshotEnabled ? "ON" : "OFF"}</button>
                          {addOns.snapshotEnabled && <span className="text-[10px] text-[var(--text-secondary)]">{addOns.snapshotSizeGB} GB ($0.017/GiB/mo)</span>}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* EIP Settings */}
                  <div className="bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50">
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-medium text-[var(--text-primary)]">Elastic IP (EIP)</label>
                      <button onClick={() => setAddOns({ ...addOns, eipEnabled: !addOns.eipEnabled })} className={`px-2 py-1 rounded text-[10px] font-medium border ${addOns.eipEnabled ? "bg-orange-600/20 text-orange-400 border-orange-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>{addOns.eipEnabled ? "ON" : "OFF"}</button>
                    </div>
                    {addOns.eipEnabled && (
                      <div className="space-y-2">
                        {/* Metering mode */}
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-[var(--text-secondary)]">Mode:</span>
                          <button onClick={() => setAddOns({ ...addOns, eipMode: "traffic", eipEgressGB: addOns.eipEgressGB || 50 })} className={`px-2 py-1 rounded text-[10px] font-medium border ${addOns.eipMode === "traffic" ? "bg-orange-600/20 text-orange-400 border-orange-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>Pay-by-data-transfer</button>
                          <button onClick={() => setAddOns({ ...addOns, eipMode: "bandwidth" })} className={`px-2 py-1 rounded text-[10px] font-medium border ${addOns.eipMode === "bandwidth" ? "bg-blue-600/20 text-blue-400 border-blue-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>Pay-by-bandwidth</button>
                        </div>
                        {addOns.eipMode === "traffic" ? (
                          <div className="flex items-center gap-2">
                            <label className="text-[10px] text-[var(--text-secondary)]">Egress (GB/mo):</label>
                            <input type="number" min={0} max={10000} value={addOns.eipEgressGB} onChange={(e) => setAddOns({ ...addOns, eipEgressGB: parseInt(e.target.value) || 0 })} className="w-20 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                            <span className="text-[10px] text-[var(--text-secondary)]">$0.09/GB + $0.006/hr IP fee</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <label className="text-[10px] text-[var(--text-secondary)]">Bandwidth (Mbps):</label>
                            <input type="number" min={1} max={1000} value={addOns.eipBandwidthMbps} onChange={(e) => setAddOns({ ...addOns, eipBandwidthMbps: parseInt(e.target.value) || 1 })} className="w-20 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                            <span className="text-[10px] text-[var(--text-secondary)]">Tiered: 1-5Mbps $0.006/hr, {'>'}5Mbps $0.02/hr</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Object Storage */}
                  <div className="bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50">
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-medium text-[var(--text-primary)]">Object Storage (TOS)</label>
                      <button onClick={() => setTosConfig({ ...tosConfig, enabled: !tosConfig.enabled })} className={`px-2 py-1 rounded text-[10px] font-medium border ${tosConfig.enabled ? "bg-green-600/20 text-green-400 border-green-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>{tosConfig.enabled ? "ON" : "OFF"}</button>
                    </div>
                    {tosConfig.enabled && (
                      <div className="flex gap-2 items-center">
                        <select value={tosConfig.storageClass} onChange={(e) => setTosConfig({ ...tosConfig, storageClass: e.target.value as TOSStorageClass })} className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-[10px] text-[var(--text-primary)]">
                          {tosPricing.map((t) => (<option key={t.storageClass} value={t.storageClass}>{t.label}</option>))}
                        </select>
                        <input type="number" min={1} value={tosConfig.capacityGiB} onChange={(e) => setTosConfig({ ...tosConfig, capacityGiB: parseInt(e.target.value) || 0 })} className="w-16 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-[10px] text-[var(--text-primary)] text-center" />
                        <span className="text-[10px] text-[var(--text-secondary)]">GiB</span>
                      </div>
                    )}
                  </div>
                </div>
              </details>

              {/* Infrastructure Services Sizing */}
              <details className="mt-4">
                <summary className="text-xs font-medium text-[var(--text-secondary)] cursor-pointer hover:text-[var(--text-primary)]">Infrastructure Services (NAT Gateway, VPN, NLB, CLB, ALB)</summary>
                <div className="mt-3 space-y-3">
                  {/* NAT Gateway */}
                  <div className="flex items-center gap-3 bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50 flex-wrap">
                    <input type="checkbox" checked={infraServices.natGateway.enabled} onChange={(e) => setInfraServices({ ...infraServices, natGateway: { ...infraServices.natGateway, enabled: e.target.checked } })} className="w-4 h-4 accent-indigo-500" />
                    <span className="text-xs font-medium text-[var(--text-primary)]">NAT Gateway</span>
                    <select value={infraServices.natGateway.billingMode} onChange={(e) => setInfraServices({ ...infraServices, natGateway: { ...infraServices.natGateway, billingMode: e.target.value as any } })} className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)]">
                      <option value="payg">Pay-by-CU</option>
                      <option value="subscription">Subscription</option>
                    </select>
                    {infraServices.natGateway.billingMode === "payg" ? (
                      <>
                        <input type="number" min={1} placeholder="CPS" value={infraServices.natGateway.newConnPerSec} onChange={(e) => setInfraServices({ ...infraServices, natGateway: { ...infraServices.natGateway, newConnPerSec: parseInt(e.target.value) || 1000 } })} className="w-20 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                        <span className="text-[10px] text-[var(--text-secondary)]">conn/sec</span>
                        <input type="number" min={1} placeholder="Concurrent" value={infraServices.natGateway.concurrentConn} onChange={(e) => setInfraServices({ ...infraServices, natGateway: { ...infraServices.natGateway, concurrentConn: parseInt(e.target.value) || 10000 } })} className="w-24 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                        <span className="text-[10px] text-[var(--text-secondary)]">max conn</span>
                        <input type="number" min={1} placeholder="Data GB" value={infraServices.natGateway.dataGB} onChange={(e) => setInfraServices({ ...infraServices, natGateway: { ...infraServices.natGateway, dataGB: parseInt(e.target.value) || 10 } })} className="w-20 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                        <span className="text-[10px] text-[var(--text-secondary)]">GB</span>
                      </>
                    ) : (
                      <select value={infraServices.natGateway.spec} onChange={(e) => setInfraServices({ ...infraServices, natGateway: { ...infraServices.natGateway, spec: e.target.value as any } })} className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)]">
                        <option value="small">Small ($145.45/mo)</option>
                        <option value="medium">Medium ($290.90/mo)</option>
                        <option value="large">Large ($581.80/mo)</option>
                      </select>
                    )}
                  </div>

                  {/* VPN Gateway */}
                  <div className="flex items-center gap-3 bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50 flex-wrap">
                    <input type="checkbox" checked={infraServices.vpnGateway.enabled} onChange={(e) => setInfraServices({ ...infraServices, vpnGateway: { ...infraServices.vpnGateway, enabled: e.target.checked } })} className="w-4 h-4 accent-indigo-500" />
                    <span className="text-xs font-medium text-[var(--text-primary)]">VPN Gateway</span>
                    <input type="number" min={1} value={infraServices.vpnGateway.bandwidthMbps} onChange={(e) => setInfraServices({ ...infraServices, vpnGateway: { ...infraServices.vpnGateway, bandwidthMbps: parseInt(e.target.value) || 10 } })} className="w-16 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                    <span className="text-[10px] text-[var(--text-secondary)]">Mbps</span>
                    <label className="flex items-center gap-1 text-[10px] text-[var(--text-secondary)]"><input type="checkbox" checked={infraServices.vpnGateway.enableIPsec} onChange={(e) => setInfraServices({ ...infraServices, vpnGateway: { ...infraServices.vpnGateway, enableIPsec: e.target.checked } })} className="w-3 h-3" /> IPsec</label>
                    <label className="flex items-center gap-1 text-[10px] text-[var(--text-secondary)]"><input type="checkbox" checked={infraServices.vpnGateway.enableSSL} onChange={(e) => setInfraServices({ ...infraServices, vpnGateway: { ...infraServices.vpnGateway, enableSSL: e.target.checked } })} className="w-3 h-3" /> SSL</label>
                  </div>

                  {/* IPSec VPN */}
                  <div className="flex items-center gap-3 bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50 flex-wrap">
                    <input type="checkbox" checked={infraServices.ipsecVPN.enabled} onChange={(e) => setInfraServices({ ...infraServices, ipsecVPN: { ...infraServices.ipsecVPN, enabled: e.target.checked } })} className="w-4 h-4 accent-indigo-500" />
                    <span className="text-xs font-medium text-[var(--text-primary)]">IPSec VPN (via TR)</span>
                    <input type="number" min={1} value={infraServices.ipsecVPN.dataGB} onChange={(e) => setInfraServices({ ...infraServices, ipsecVPN: { ...infraServices.ipsecVPN, dataGB: parseInt(e.target.value) || 100 } })} className="w-20 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                    <span className="text-[10px] text-[var(--text-secondary)]">GB data/mo</span>
                  </div>

                  {/* NLB */}
                  <div className="flex items-center gap-3 bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50 flex-wrap">
                    <input type="checkbox" checked={infraServices.nlb.enabled} onChange={(e) => setInfraServices({ ...infraServices, nlb: { ...infraServices.nlb, enabled: e.target.checked } })} className="w-4 h-4 accent-indigo-500" />
                    <span className="text-xs font-medium text-[var(--text-primary)]">NLB</span>
                    <select value={infraServices.nlb.packageType} onChange={(e) => setInfraServices({ ...infraServices, nlb: { ...infraServices.nlb, packageType: e.target.value as any } })} className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)]">
                      <option value="small1">Small I (5K LCU, $24.50)</option>
                      <option value="small2">Small II (10K LCU, $49)</option>
                      <option value="medium">Medium (50K LCU, $240)</option>
                      <option value="large">Large (100K LCU, $475)</option>
                    </select>
                  </div>

                  {/* CLB */}
                  <div className="flex items-center gap-3 bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50 flex-wrap">
                    <input type="checkbox" checked={infraServices.clb.enabled} onChange={(e) => setInfraServices({ ...infraServices, clb: { ...infraServices.clb, enabled: e.target.checked } })} className="w-4 h-4 accent-indigo-500" />
                    <span className="text-xs font-medium text-[var(--text-primary)]">CLB</span>
                    <select value={infraServices.clb.billingMode} onChange={(e) => setInfraServices({ ...infraServices, clb: { ...infraServices.clb, billingMode: e.target.value as any } })} className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)]">
                      <option value="payg">Pay-by-CU</option>
                      <option value="subscription">Subscription</option>
                    </select>
                    {infraServices.clb.billingMode === "payg" ? (
                      <>
                        <input type="number" min={1} value={infraServices.clb.lcuCount} onChange={(e) => setInfraServices({ ...infraServices, clb: { ...infraServices.clb, lcuCount: parseInt(e.target.value) || 10 } })} className="w-16 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                        <span className="text-[10px] text-[var(--text-secondary)]">LCU/hr</span>
                      </>
                    ) : (
                      <select value={infraServices.clb.spec} onChange={(e) => setInfraServices({ ...infraServices, clb: { ...infraServices.clb, spec: e.target.value as any } })} className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)]">
                        <option value="small1">Small I ($54/mo)</option>
                        <option value="small2">Small II ($108/mo)</option>
                        <option value="medium">Medium ($324/mo)</option>
                        <option value="large">Large ($648/mo)</option>
                      </select>
                    )}
                  </div>

                  {/* ALB */}
                  <div className="flex items-center gap-3 bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50 flex-wrap">
                    <input type="checkbox" checked={infraServices.alb.enabled} onChange={(e) => setInfraServices({ ...infraServices, alb: { ...infraServices.alb, enabled: e.target.checked } })} className="w-4 h-4 accent-indigo-500" />
                    <span className="text-xs font-medium text-[var(--text-primary)]">ALB</span>
                    <input type="number" min={1} value={infraServices.alb.lcuCount} onChange={(e) => setInfraServices({ ...infraServices, alb: { ...infraServices.alb, lcuCount: parseInt(e.target.value) || 5 } })} className="w-16 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                    <span className="text-[10px] text-[var(--text-secondary)]">LCU/hr</span>
                  </div>
                </div>
              </details>
            </div>
            )}

            {/* === BOM: VKE Sub-mode === */}
            {bomSubMode === "vke" && (
              <div className="bg-[var(--bg-card)] rounded-xl border border-purple-500/30 p-6">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-6 h-6 rounded-full bg-purple-600 flex items-center justify-center"><svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.384-.477a6 6 0 00-3.47.477l-3.343 1.5a2 2 0 00-.957.894L4.5 20.5h6.5m8-5l-1.5-2.5a2 2 0 00-1.022-.547l-2.384-.477a6 6 0 00-3.47.477L8.5 14.5m11 1l-3.5 5m-7-5l-3.5 5" /></svg></div>
                  <label className="text-sm font-medium text-[var(--text-secondary)]">Byteplus VKE - Vital Container Instance (VCI) Workloads</label>
                </div>
                <p className="text-[10px] text-[var(--text-secondary)] mb-4">
                  VKE (Vital Kubernetes Engine) adalah managed Kubernetes. Worker nodes bisa berupa VCI (serverless) atau ECS instances.
                  <br/>Sumber: <a href="https://docs.byteplus.com/en/docs/vke/Billing" target="_blank" rel="noopener" className="text-purple-400 hover:underline">Byteplus VKE Billing</a>
                </p>

                {/* Compute Mode Toggle: VCI vs ECS Nodes */}
                <div className="flex items-center gap-3 mb-4 bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">Worker Node:</span>
                  <button onClick={() => setVkeInfra({ ...vkeInfra, vkeComputeMode: "vci" })} className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${vkeInfra.vkeComputeMode === "vci" ? "bg-purple-600/20 text-purple-400 border-purple-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)] hover:text-[var(--text-primary)]"}`}>
                    VCI (Serverless)
                  </button>
                  <button onClick={() => setVkeInfra({ ...vkeInfra, vkeComputeMode: "ecs" })} className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${vkeInfra.vkeComputeMode === "ecs" ? "bg-indigo-600/20 text-indigo-400 border-indigo-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)] hover:text-[var(--text-primary)]"}`}>
                    ECS Nodes (VM)
                  </button>
                  <span className="text-[10px] text-[var(--text-secondary)] ml-auto">
                    {vkeInfra.vkeComputeMode === "vci" ? "Per-second billing, serverless" : "ECS instances as worker nodes, pay-as-you-go"}
                  </span>
                </div>

                {/* Cluster Count */}
                <div className="flex items-center gap-2 mb-4">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">VKE Cluster Count:</label>
                  <input type="number" min={1} max={20} value={vkeInfra.vkeClusterCount} onChange={(e) => setVkeInfra({ ...vkeInfra, vkeClusterCount: parseInt(e.target.value) || 1 })} className="w-16 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                  <span className="text-[10px] text-[var(--text-secondary)]">x $0.09/hr = ${(vkeClusterPricing.perHour * 720 * (vkeInfra.vkeClusterCount || 1)).toFixed(2)}/mo</span>
                </div>

                {/* VCI Pricing Info Cards - only in VCI mode */}
                {vkeInfra.vkeComputeMode === "vci" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
                  {vciPricing.map((p) => (
                    <div key={p.family} className="bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-semibold text-[var(--text-primary)]">{p.family}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-purple-500/10 text-purple-400 border border-purple-500/20">General Purpose</span>
                      </div>
                      <div className="flex gap-4">
                        <div>
                          <p className="text-[10px] text-[var(--text-secondary)]">vCPU</p>
                          <p className="text-xs font-mono text-[var(--text-primary)]">${p.vcpuPerHourPerCore.toFixed(8)}/hr</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[var(--text-secondary)]">Memory</p>
                          <p className="text-xs font-mono text-[var(--text-primary)]">${p.memoryPerHourPerGiB.toFixed(8)}/hr/GiB</p>
                        </div>
                      </div>
                      <p className="text-[10px] text-[var(--text-secondary)] mt-1">{p.description}</p>
                    </div>
                  ))}
                </div>
                )}

                {/* === VCI Mode: Workload List === */}
                {vkeInfra.vkeComputeMode === "vci" && (
                <div className="space-y-3">
                  {vciWorkloads.map((wl) => (
                    <div key={wl.id} className="bg-[var(--bg-primary)] rounded-lg p-4 border border-[var(--border-color)]/50">
                      <div className="flex items-center gap-2 mb-3">
                        <span className="text-xs font-semibold text-[var(--text-primary)]">Workload</span>
                        <button onClick={() => removeVCIWorkload(wl.id)} className="text-red-400 hover:text-red-300 transition-colors shrink-0 ml-auto" title="Remove">
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                        </button>
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
                        <div>
                          <label className="text-[10px] text-[var(--text-secondary)] block mb-1">Name</label>
                          <input type="text" value={wl.name} onChange={(e) => updateVCIWorkload(wl.id, "name", e.target.value)} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1.5 text-xs text-[var(--text-primary)]" />
                        </div>
                        <div>
                          <label className="text-[10px] text-[var(--text-secondary)] block mb-1">Instance Family</label>
                          <select value={wl.family} onChange={(e) => updateVCIWorkload(wl.id, "family", e.target.value as VCIInstanceFamily)} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1.5 text-xs text-[var(--text-primary)]">
                            {vciPricing.map((p) => (<option key={p.family} value={p.family}>{p.family}</option>))}
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] text-[var(--text-secondary)] block mb-1">vCPU</label>
                          <input type="number" min={1} max={200} value={wl.vcpu} onChange={(e) => updateVCIWorkload(wl.id, "vcpu", parseInt(e.target.value) || 1)} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1.5 text-xs text-[var(--text-primary)] text-center" />
                        </div>
                        <div>
                          <label className="text-[10px] text-[var(--text-secondary)] block mb-1">Memory (GiB)</label>
                          <input type="number" min={1} max={2000} value={wl.memoryGB} onChange={(e) => updateVCIWorkload(wl.id, "memoryGB", parseInt(e.target.value) || 1)} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1.5 text-xs text-[var(--text-primary)] text-center" />
                        </div>
                        <div>
                          <label className="text-[10px] text-[var(--text-secondary)] block mb-1">Replicas</label>
                          <input type="number" min={1} max={1000} value={wl.replicas} onChange={(e) => updateVCIWorkload(wl.id, "replicas", parseInt(e.target.value) || 1)} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1.5 text-xs text-[var(--text-primary)] text-center" />
                        </div>
                        <div>
                          <label className="text-[10px] text-[var(--text-secondary)] block mb-1">Hours/Day</label>
                          <input type="number" min={1} max={24} value={wl.runningHoursPerDay} onChange={(e) => updateVCIWorkload(wl.id, "runningHoursPerDay", parseInt(e.target.value) || 24)} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1.5 text-xs text-[var(--text-primary)] text-center" />
                        </div>
                        <div>
                          <label className="text-[10px] text-[var(--text-secondary)] block mb-1">Days/Month</label>
                          <input type="number" min={1} max={31} value={wl.daysPerMonth} onChange={(e) => updateVCIWorkload(wl.id, "daysPerMonth", parseInt(e.target.value) || 30)} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1.5 text-xs text-[var(--text-primary)] text-center" />
                        </div>
                      </div>
                    </div>
                  ))}
                  <button onClick={addVCIWorkload} className="w-full px-4 py-2.5 rounded-lg text-sm font-medium bg-purple-600/20 text-purple-400 border border-purple-500/30 hover:bg-purple-600/30 transition-colors flex items-center justify-center gap-2">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                    Add Workload
                  </button>
                </div>
                )}

                {/* === ECS Mode: Node Picker === */}
                {vkeInfra.vkeComputeMode === "ecs" && (
                <div className="space-y-3">
                  <p className="text-[10px] text-[var(--text-secondary)]">Pilih ECS instances sebagai worker nodes untuk VKE cluster. Harga mengikuti ECS pay-as-you-go.</p>
                  {/* Search + Category Filter */}
                  <div className="flex gap-3 mb-2 flex-wrap">
                    <input type="text" value={bomSearch} onChange={(e) => setBomSearch(e.target.value)} placeholder="Cari instance type..." className="flex-1 min-w-[150px] bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-3 py-2 text-xs text-[var(--text-primary)] placeholder-[var(--text-secondary)]/50 focus:outline-none focus:ring-2 focus:ring-indigo-500/50" />
                    <select value={bomCategory} onChange={(e) => setBomCategory(e.target.value)} className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/50">
                      <option value="all">All Categories</option>
                      {[...new Set(byteplusCatalog.map((i) => i.category))].sort().map((cat) => (<option key={cat} value={cat}>{cat}</option>))}
                    </select>
                    <div className="flex items-center gap-1">
                      <input type="number" min={1} max={200} value={bomCpuFilter} onChange={(e) => setBomCpuFilter(e.target.value)} placeholder="vCPU" className="w-16 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-2 py-2 text-xs text-[var(--text-primary)] placeholder-[var(--text-secondary)]/50 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 text-center" />
                      <span className="text-[10px] text-[var(--text-secondary)]">core</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <input type="number" min={1} max={2000} value={bomRamFilter} onChange={(e) => setBomRamFilter(e.target.value)} placeholder="RAM" className="w-16 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-2 py-2 text-xs text-[var(--text-primary)] placeholder-[var(--text-secondary)]/50 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 text-center" />
                      <span className="text-[10px] text-[var(--text-secondary)]">GB</span>
                    </div>
                    {(bomCpuFilter || bomRamFilter) && (
                      <button onClick={() => { setBomCpuFilter(""); setBomRamFilter(""); }} className="px-2 py-2 rounded-lg text-[10px] text-red-400 hover:text-red-300 border border-red-500/20 hover:border-red-500/30 transition-colors">Clear</button>
                    )}
                  </div>

                  {/* Instance List */}
                  <div className="max-h-64 overflow-y-auto bg-[var(--bg-primary)] rounded-lg border border-[var(--border-color)]">
                    {byteplusCatalog
                      .filter((i) => {
                        const hasRegion = i.regions[targetRegion] || i.regions["Asia Pacific (Jakarta)"];
                        if (!hasRegion) return false;
                        if (bomCategory !== "all" && i.category !== bomCategory) return false;
                        if (bomSearch && !i.instanceType.toLowerCase().includes(bomSearch.toLowerCase())) return false;
                        if (bomCpuFilter && i.vcpu !== parseInt(bomCpuFilter)) return false;
                        if (bomRamFilter && i.memoryGB !== parseInt(bomRamFilter)) return false;
                        return true;
                      })
                      .slice(0, 100)
                      .map((inst) => {
                        const pricing = getPricingForRegion(inst, targetRegion);
                        return (
                          <div key={inst.instanceType} className="flex items-center justify-between px-3 py-2 border-b border-[var(--border-color)]/30 hover:bg-[var(--bg-card)]/50 transition-colors">
                            <div className="flex items-center gap-3">
                              <span className="text-xs font-mono text-[var(--text-primary)]">{inst.instanceType}</span>
                              <span className="text-[10px] text-[var(--text-secondary)]">{inst.vcpu}C / {inst.memoryGB}GB</span>
                              <span className="text-[10px] text-[var(--text-secondary)]">{inst.category}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] text-green-400">${pricing?.monthly.toFixed(2)}/mo</span>
                              <button onClick={() => setVkeInfra({ ...vkeInfra, vkeNodeSelections: [...vkeInfra.vkeNodeSelections, { instanceType: inst.instanceType, count: 1 }] })} className="px-2 py-1 rounded text-[10px] font-medium transition-colors bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 hover:bg-indigo-600/30">
                                + Add
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>

                  {/* Selected Nodes */}
                  {vkeInfra.vkeNodeSelections.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-[var(--text-secondary)] mb-2">Selected Worker Nodes ({vkeInfra.vkeNodeSelections.length})</p>
                      {vkeInfra.vkeNodeSelections.map((sel, idx) => {
                        const inst = byteplusCatalog.find((i) => i.instanceType === sel.instanceType);
                        const pricing = inst ? getPricingForRegion(inst, targetRegion) : null;
                        return (
                          <div key={idx} className="flex items-center gap-3 bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50">
                            <button onClick={() => { const next = [...vkeInfra.vkeNodeSelections]; next.splice(idx, 1); setVkeInfra({ ...vkeInfra, vkeNodeSelections: next }); }} className="text-red-400 hover:text-red-300 transition-colors shrink-0" title="Remove">
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                            <span className="text-xs font-mono text-[var(--text-primary)] flex-1">{sel.instanceType}</span>
                            <span className="text-[10px] text-[var(--text-secondary)]">{inst?.vcpu}C/{inst?.memoryGB}GB</span>
                            <div className="flex items-center gap-1">
                              <input type="number" min={1} max={100} value={sel.count} onChange={(e) => { const next = [...vkeInfra.vkeNodeSelections]; next[idx] = { ...sel, count: parseInt(e.target.value) || 1 }; setVkeInfra({ ...vkeInfra, vkeNodeSelections: next }); }} className="w-14 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                              <span className="text-[10px] text-[var(--text-secondary)]">qty</span>
                            </div>
                            <span className="text-xs text-green-400 font-medium">${((pricing?.monthly || 0) * sel.count).toFixed(2)}/mo</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                )}

                {/* VKE Infrastructure Settings */}
                <details className="mt-4">
                  <summary className="text-xs font-medium text-[var(--text-secondary)] cursor-pointer hover:text-[var(--text-primary)]">VKE Infrastructure Settings (NAT Gateway, CLB, EIP, CR, EBS, TLS, NAS, VMP)</summary>
                  <div className="mt-3 space-y-3">
                    <div className="bg-purple-500/5 border border-purple-500/20 rounded-lg p-3">
                      <p className="text-[10px] text-[var(--text-secondary)]">
                        VKE uses multiple Byteplus services.{" "}
                        <a href="https://docs.byteplus.com/en/docs/vke/Billing" target="_blank" rel="noopener" className="text-purple-400 hover:underline">Documentation</a>
                      </p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {/* NAT Gateway */}
                      <div className="bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50">
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-xs font-medium text-[var(--text-primary)]">{natGatewayPricing.label}</label>
                          <button onClick={() => setVkeInfra({ ...vkeInfra, natGatewayEnabled: !vkeInfra.natGatewayEnabled })} className={`px-2 py-1 rounded text-[10px] font-medium border ${vkeInfra.natGatewayEnabled ? "bg-purple-600/20 text-purple-400 border-purple-500/30" : "bg-[var(--bg-primary)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>{vkeInfra.natGatewayEnabled ? "ON" : "OFF"}</button>
                        </div>
                        {vkeInfra.natGatewayEnabled && (
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <input type="number" min={0} value={vkeInfra.natGatewayNewConnPerSec} onChange={(e) => setVkeInfra({ ...vkeInfra, natGatewayNewConnPerSec: parseInt(e.target.value) || 0 })} className="w-20 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-[10px] text-[var(--text-primary)] text-center" />
                              <span className="text-[10px] text-[var(--text-secondary)]">new conn/sec</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <input type="number" min={0} value={vkeInfra.natGatewayConcurrentConn} onChange={(e) => setVkeInfra({ ...vkeInfra, natGatewayConcurrentConn: parseInt(e.target.value) || 0 })} className="w-20 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-[10px] text-[var(--text-primary)] text-center" />
                              <span className="text-[10px] text-[var(--text-secondary)]">concurrent conn</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <input type="number" min={0} value={vkeInfra.natGatewayDataGB} onChange={(e) => setVkeInfra({ ...vkeInfra, natGatewayDataGB: parseInt(e.target.value) || 0 })} className="w-20 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-[10px] text-[var(--text-primary)] text-center" />
                              <span className="text-[10px] text-[var(--text-secondary)]">GB data/mo</span>
                            </div>
                          </div>
                        )}
                        <p className="text-[10px] text-[var(--text-secondary)] mt-1">${natGatewayPricing.instancePerHour}/hr instance + ${natGatewayPricing.cuUnitPrice}/CU.</p>
                      </div>
                      {/* CLB */}
                      <div className="bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50">
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-xs font-medium text-[var(--text-primary)]">{clbPricing.label}</label>
                          <button onClick={() => setVkeInfra({ ...vkeInfra, clbEnabled: !vkeInfra.clbEnabled })} className={`px-2 py-1 rounded text-[10px] font-medium border ${vkeInfra.clbEnabled ? "bg-purple-600/20 text-purple-400 border-purple-500/30" : "bg-[var(--bg-primary)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>{vkeInfra.clbEnabled ? "ON" : "OFF"}</button>
                        </div>
                        {vkeInfra.clbEnabled && (
                          <select value={vkeInfra.clbSpec} onChange={(e) => setVkeInfra({ ...vkeInfra, clbSpec: e.target.value as "small" | "medium" | "large" })} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-[10px] text-[var(--text-primary)]">
                            <option value="small">Small (${clbPricing.specSmallPerHour}/hr)</option>
                            <option value="medium">Medium (${clbPricing.specMediumPerHour}/hr)</option>
                            <option value="large">Large (${clbPricing.specLargePerHour}/hr)</option>
                          </select>
                        )}
                      </div>
                      {/* EIP */}
                      <div className="bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50">
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-xs font-medium text-[var(--text-primary)]">EIP (Cluster API)</label>
                          <button onClick={() => setVkeInfra({ ...vkeInfra, eipEnabled: !vkeInfra.eipEnabled })} className={`px-2 py-1 rounded text-[10px] font-medium border ${vkeInfra.eipEnabled ? "bg-purple-600/20 text-purple-400 border-purple-500/30" : "bg-[var(--bg-primary)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>{vkeInfra.eipEnabled ? "ON" : "OFF"}</button>
                        </div>
                        {vkeInfra.eipEnabled && (
                          <div className="space-y-2">
                            {/* EIP Billing Mode Toggle */}
                            <div className="flex items-center gap-2">
                              <button onClick={() => setVkeInfra({ ...vkeInfra, eipBillingMode: "traffic" })} className={`px-2 py-1 rounded text-[10px] font-medium border ${vkeInfra.eipBillingMode === "traffic" ? "bg-orange-600/20 text-orange-400 border-orange-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>PAYG (Egress)</button>
                              <button onClick={() => setVkeInfra({ ...vkeInfra, eipBillingMode: "bandwidth" })} className={`px-2 py-1 rounded text-[10px] font-medium border ${vkeInfra.eipBillingMode === "bandwidth" ? "bg-blue-600/20 text-blue-400 border-blue-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>Subs (Bandwidth)</button>
                            </div>
                            {/* PAYG mode: egress input */}
                            {vkeInfra.eipBillingMode === "traffic" ? (
                              <div className="flex items-center gap-2">
                                <input type="number" min={0} max={10000} value={vkeInfra.eipEgressGB} onChange={(e) => setVkeInfra({ ...vkeInfra, eipEgressGB: parseInt(e.target.value) || 0 })} className="w-20 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-[10px] text-[var(--text-primary)] text-center" />
                                <span className="text-[10px] text-[var(--text-secondary)]">GB egress/mo ($0.09/GB + $0.006/hr IP fee)</span>
                              </div>
                            ) : (
                              /* Subscription mode: bandwidth input */
                              <div className="flex items-center gap-2">
                                <input type="number" min={1} max={1000} value={vkeInfra.eipBandwidthMbps} onChange={(e) => setVkeInfra({ ...vkeInfra, eipBandwidthMbps: parseInt(e.target.value) || 200 })} className="w-20 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-[10px] text-[var(--text-primary)] text-center" />
                                <span className="text-[10px] text-[var(--text-secondary)]">Mbps ($11.5/mo per Mbps)</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      {/* Container Registry */}
                      <div className="bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50">
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-xs font-medium text-[var(--text-primary)]">Container Registry (CR)</label>
                          <button onClick={() => setVkeInfra({ ...vkeInfra, crEnabled: !vkeInfra.crEnabled })} className={`px-2 py-1 rounded text-[10px] font-medium border ${vkeInfra.crEnabled ? "bg-purple-600/20 text-purple-400 border-purple-500/30" : "bg-[var(--bg-primary)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>{vkeInfra.crEnabled ? "ON" : "OFF"}</button>
                        </div>
                        {vkeInfra.crEnabled && (
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <input type="number" min={1} value={vkeInfra.crStorageGiB} onChange={(e) => setVkeInfra({ ...vkeInfra, crStorageGiB: parseInt(e.target.value) || 0 })} className="w-20 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-[10px] text-[var(--text-primary)] text-center" />
                              <span className="text-[10px] text-[var(--text-secondary)]">GiB storage</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <input type="number" min={0} value={vkeInfra.crPublicTrafficGB} onChange={(e) => setVkeInfra({ ...vkeInfra, crPublicTrafficGB: parseInt(e.target.value) || 0 })} className="w-20 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-[10px] text-[var(--text-primary)] text-center" />
                              <span className="text-[10px] text-[var(--text-secondary)]">GB traffic/mo</span>
                            </div>
                          </div>
                        )}
                        <p className="text-[10px] text-[var(--text-secondary)] mt-1">${containerRegistryPricing.instancePerHour}/hr instance + ${containerRegistryPricing.storagePerGiBPerMonth}/GiB/mo.</p>
                      </div>
                      {/* EBS */}
                      <div className="bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50">
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-xs font-medium text-[var(--text-primary)]">EBS (Persistent Vol)</label>
                          <button onClick={() => setVkeInfra({ ...vkeInfra, ebsEnabled: !vkeInfra.ebsEnabled })} className={`px-2 py-1 rounded text-[10px] font-medium border ${vkeInfra.ebsEnabled ? "bg-purple-600/20 text-purple-400 border-purple-500/30" : "bg-[var(--bg-primary)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>{vkeInfra.ebsEnabled ? "ON" : "OFF"}</button>
                        </div>
                        {vkeInfra.ebsEnabled && (
                          <div className="space-y-2">
                            <select value={vkeInfra.ebsType} onChange={(e) => setVkeInfra({ ...vkeInfra, ebsType: e.target.value as VolumeType })} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-[10px] text-[var(--text-primary)]">
                              {volumePricing.map((v) => (<option key={v.type} value={v.type}>{v.label}</option>))}
                            </select>
                            <div className="flex items-center gap-2">
                              <input type="number" min={1} value={vkeInfra.ebsSizeGB} onChange={(e) => setVkeInfra({ ...vkeInfra, ebsSizeGB: parseInt(e.target.value) || 0 })} className="w-20 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-[10px] text-[var(--text-primary)] text-center" />
                              <span className="text-[10px] text-[var(--text-secondary)]">GB total</span>
                            </div>
                          </div>
                        )}
                      </div>
                      {/* VPC - Free */}
                      <div className="bg-[var(--bg-primary)] rounded-lg p-3 border border-green-500/20">
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-xs font-medium text-[var(--text-primary)]">VPC</label>
                          <span className="px-2 py-1 rounded text-[10px] font-medium bg-green-600/20 text-green-400 border border-green-500/30">FREE</span>
                        </div>
                        <p className="text-[10px] text-[var(--text-secondary)]">VPC, Subnet, Route Table, Security Group - all free.</p>
                      </div>
                      {/* TLS (Torch Log Service) */}
                      <div className="bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50">
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-xs font-medium text-[var(--text-primary)]">{tlsPricing.label}</label>
                          <button onClick={() => setVkeInfra({ ...vkeInfra, tlsEnabled: !vkeInfra.tlsEnabled })} className={`px-2 py-1 rounded text-[10px] font-medium border ${vkeInfra.tlsEnabled ? "bg-purple-600/20 text-purple-400 border-purple-500/30" : "bg-[var(--bg-primary)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>{vkeInfra.tlsEnabled ? "ON" : "OFF"}</button>
                        </div>
                        {vkeInfra.tlsEnabled && (
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <input type="number" min={0} value={vkeInfra.tlsWriteGB} onChange={(e) => setVkeInfra({ ...vkeInfra, tlsWriteGB: parseInt(e.target.value) || 0 })} className="w-20 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-[10px] text-[var(--text-primary)] text-center" />
                              <span className="text-[10px] text-[var(--text-secondary)]">GB write/mo</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <input type="number" min={0} value={vkeInfra.tlsStorageGiB} onChange={(e) => setVkeInfra({ ...vkeInfra, tlsStorageGiB: parseInt(e.target.value) || 0 })} className="w-20 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-[10px] text-[var(--text-primary)] text-center" />
                              <span className="text-[10px] text-[var(--text-secondary)]">GiB storage</span>
                            </div>
                          </div>
                        )}
                        <p className="text-[10px] text-[var(--text-secondary)] mt-1">${tlsPricing.writePerGB}/GB write + ${tlsPricing.storagePerGiBPerMonth}/GiB/mo.</p>
                      </div>
                      {/* FileNAS */}
                      <div className="bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50">
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-xs font-medium text-[var(--text-primary)]">{fileNasPricing.label}</label>
                          <button onClick={() => setVkeInfra({ ...vkeInfra, nasEnabled: !vkeInfra.nasEnabled })} className={`px-2 py-1 rounded text-[10px] font-medium border ${vkeInfra.nasEnabled ? "bg-purple-600/20 text-purple-400 border-purple-500/30" : "bg-[var(--bg-primary)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>{vkeInfra.nasEnabled ? "ON" : "OFF"}</button>
                        </div>
                        {vkeInfra.nasEnabled && (
                          <div className="flex items-center gap-2">
                            <input type="number" min={1} value={vkeInfra.nasSizeGiB} onChange={(e) => setVkeInfra({ ...vkeInfra, nasSizeGiB: parseInt(e.target.value) || 0 })} className="w-20 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-[10px] text-[var(--text-primary)] text-center" />
                            <span className="text-[10px] text-[var(--text-secondary)]">GiB storage</span>
                          </div>
                        )}
                        <p className="text-[10px] text-[var(--text-secondary)] mt-1">${fileNasPricing.perGiBPerMonth}/GiB/mo.</p>
                      </div>
                      {/* VMP (Prometheus Monitoring) */}
                      <div className="bg-[var(--bg-primary)] rounded-lg p-3 border border-[var(--border-color)]/50">
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-xs font-medium text-[var(--text-primary)]">{vmpPricing.label}</label>
                          <button onClick={() => setVkeInfra({ ...vkeInfra, vmpEnabled: !vkeInfra.vmpEnabled })} className={`px-2 py-1 rounded text-[10px] font-medium border ${vkeInfra.vmpEnabled ? "bg-purple-600/20 text-purple-400 border-purple-500/30" : "bg-[var(--bg-primary)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>{vkeInfra.vmpEnabled ? "ON" : "OFF"}</button>
                        </div>
                        {vkeInfra.vmpEnabled && (
                          <div className="flex items-center gap-2">
                            <input type="number" min={0} value={vkeInfra.vmpSamplesMillion} onChange={(e) => setVkeInfra({ ...vkeInfra, vmpSamplesMillion: parseInt(e.target.value) || 0 })} className="w-20 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-[10px] text-[var(--text-primary)] text-center" />
                            <span className="text-[10px] text-[var(--text-secondary)]">million samples/mo</span>
                          </div>
                        )}
                        <p className="text-[10px] text-[var(--text-secondary)] mt-1">${vmpPricing.samplesPerMillion}/million samples.</p>
                      </div>
                    </div>
                    <p className="text-[10px] text-[var(--text-secondary)]">VKE Cluster Management: ${vkeClusterPricing.perHour}/hr per cluster ({vkeInfra.vkeClusterCount || 1} cluster(s) = ${(vkeClusterPricing.perHour * 720 * (vkeInfra.vkeClusterCount || 1)).toFixed(2)}/mo)</p>
                  </div>
                </details>
              </div>
            )}

            {/* === BOM: RDS Sub-mode === */}
            {bomSubMode === "rds" && (
              <div className="bg-[var(--bg-card)] rounded-xl border border-amber-500/30 p-5">
                <h3 className="text-lg font-semibold text-[var(--text-primary)] mb-2">Database (RDS) Configuration</h3>
                <p className="text-[10px] text-[var(--text-secondary)] mb-4">
                  Supported: MySQL, PostgreSQL, SQL Server, Redis.{" "}
                  <a href="https://docs.byteplus.com/en/docs/RDS_for_MySQL/charge_items_and_price" target="_blank" rel="noopener" className="text-amber-400 hover:underline">Documentation</a>
                </p>

                {/* RDS Instance List */}
                <div className="space-y-3">
                  {rdsInstances.map((inst, idx) => {
                    const getSpecs = () => {
                      if (inst.engine === "mysql") return rdsMySQLSpecs.specs;
                      if (inst.engine === "postgresql") return rdsPostgreSQLSpecs.specs;
                      if (inst.engine === "sqlserver") return rdsSQLServerSpecs.editions[inst.edition].specs;
                      return [];
                    };
                    const specs = getSpecs();
                    return (
                      <div key={inst.id} className="bg-[var(--bg-primary)] rounded-lg p-4 border border-[var(--border-color)]/50">
                        <div className="flex items-center gap-2 mb-3">
                          <span className="text-xs font-semibold text-[var(--text-primary)]">DB Instance {idx + 1}</span>
                          <button onClick={() => { const next = [...rdsInstances]; next.splice(idx, 1); setRdsInstances(next); }} className="text-red-400 hover:text-red-300 transition-colors shrink-0 ml-auto" title="Remove">
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                          </button>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                          {/* Engine */}
                          <div>
                            <label className="text-[10px] text-[var(--text-secondary)] block mb-1">Engine</label>
                            <select value={inst.engine} onChange={(e) => { const next = [...rdsInstances]; next[idx] = { ...inst, engine: e.target.value as any, spec: e.target.value === "mysql" ? "rds.mysql.2c4g" : e.target.value === "postgresql" ? "rds.pg.2c4g" : e.target.value === "sqlserver" ? "rds.mssql.3il.s2.medium.s2" : "" }; setRdsInstances(next); }} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1.5 text-xs text-[var(--text-primary)]">
                              <option value="mysql">MySQL</option>
                              <option value="postgresql">PostgreSQL</option>
                              <option value="sqlserver">SQL Server</option>
                              <option value="redis">Redis</option>
                            </select>
                          </div>
                          {/* Billing Mode */}
                          <div>
                            <label className="text-[10px] text-[var(--text-secondary)] block mb-1">Billing</label>
                            <select value={inst.billingMode} onChange={(e) => { const next = [...rdsInstances]; next[idx] = { ...inst, billingMode: e.target.value as any }; setRdsInstances(next); }} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1.5 text-xs text-[var(--text-primary)]">
                              <option value="payg">Pay-as-you-go</option>
                              <option value="subscription">Subscription</option>
                            </select>
                          </div>
                          {/* SQL Server Edition */}
                          {inst.engine === "sqlserver" && (
                            <div>
                              <label className="text-[10px] text-[var(--text-secondary)] block mb-1">Edition</label>
                              <select value={inst.edition} onChange={(e) => { const next = [...rdsInstances]; next[idx] = { ...inst, edition: e.target.value as any, spec: rdsSQLServerSpecs.editions[e.target.value as "standard"|"enterprise"|"web"].specs[0].spec }; setRdsInstances(next); }} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1.5 text-xs text-[var(--text-primary)]">
                                <option value="standard">Standard (HA)</option>
                                <option value="enterprise">Enterprise (Cluster)</option>
                                <option value="web">Web (Single)</option>
                              </select>
                            </div>
                          )}
                          {/* Spec (for non-Redis) */}
                          {inst.engine !== "redis" && (
                            <div className="col-span-2">
                              <label className="text-[10px] text-[var(--text-secondary)] block mb-1">Spec</label>
                              <select value={inst.spec} onChange={(e) => { const next = [...rdsInstances]; next[idx] = { ...inst, spec: e.target.value }; setRdsInstances(next); }} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1.5 text-xs text-[var(--text-primary)]">
                                {specs.map((s) => (<option key={s.spec} value={s.spec}>{s.spec} ({s.vcpu}C/{s.memoryGB}G)</option>))}
                              </select>
                            </div>
                          )}
                          {/* Node Count */}
                          <div>
                            <label className="text-[10px] text-[var(--text-secondary)] block mb-1">Nodes</label>
                            <input type="number" min={1} max={20} value={inst.nodeCount} onChange={(e) => { const next = [...rdsInstances]; next[idx] = { ...inst, nodeCount: parseInt(e.target.value) || 1 }; setRdsInstances(next); }} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1.5 text-xs text-[var(--text-primary)] text-center" />
                          </div>
                          {/* Storage */}
                          {inst.engine !== "redis" && (
                            <div>
                              <label className="text-[10px] text-[var(--text-secondary)] block mb-1">Storage (GB)</label>
                              <input type="number" min={20} max={3000} value={inst.storageGB} onChange={(e) => { const next = [...rdsInstances]; next[idx] = { ...inst, storageGB: parseInt(e.target.value) || 20 }; setRdsInstances(next); }} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1.5 text-xs text-[var(--text-primary)] text-center" />
                            </div>
                          )}
                          {/* Redis: Memory */}
                          {inst.engine === "redis" && (
                            <div>
                              <label className="text-[10px] text-[var(--text-secondary)] block mb-1">Mem/GiB/Node</label>
                              <input type="number" min={1} max={256} value={inst.redisMemoryGiB} onChange={(e) => { const next = [...rdsInstances]; next[idx] = { ...inst, redisMemoryGiB: parseInt(e.target.value) || 1 }; setRdsInstances(next); }} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1.5 text-xs text-[var(--text-primary)] text-center" />
                            </div>
                          )}
                          {/* Redis: Shards */}
                          {inst.engine === "redis" && (
                            <div>
                              <label className="text-[10px] text-[var(--text-secondary)] block mb-1">Shards</label>
                              <input type="number" min={1} max={32} value={inst.redisShards} onChange={(e) => { const next = [...rdsInstances]; next[idx] = { ...inst, redisShards: parseInt(e.target.value) || 1 }; setRdsInstances(next); }} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1.5 text-xs text-[var(--text-primary)] text-center" />
                            </div>
                          )}
                          {/* Redis: Sharding */}
                          {inst.engine === "redis" && (
                            <div>
                              <label className="text-[10px] text-[var(--text-secondary)] block mb-1">Sharding</label>
                              <select value={inst.redisShardingEnabled ? "1" : "0"} onChange={(e) => { const next = [...rdsInstances]; next[idx] = { ...inst, redisShardingEnabled: e.target.value === "1" }; setRdsInstances(next); }} className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1.5 text-xs text-[var(--text-primary)]">
                                <option value="0">Disabled</option>
                                <option value="1">Enabled</option>
                              </select>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  <button onClick={() => setRdsInstances([...rdsInstances, { ...DEFAULT_RDS_INSTANCE, id: `rds-${Date.now()}` }])} className="w-full px-4 py-2.5 rounded-lg text-sm font-medium bg-amber-600/20 text-amber-400 border border-amber-500/30 hover:bg-amber-600/30 transition-colors flex items-center justify-center gap-2">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                    Add Database Instance
                  </button>
                </div>
              </div>
            )}

            {/* === BOM: Add-ons Sub-mode === */}
            {bomSubMode === "addons" && (
              <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] p-6 space-y-6">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">Add-ons</span>
                  <h3 className="text-lg font-semibold text-[var(--text-primary)]">Infrastructure Add-ons</h3>
                </div>

                {/* Multi-select tags */}
                <div className="flex flex-wrap gap-2">
                  {[
                    { key: "ebs", label: "EBS (Block Storage)" },
                    { key: "filenas", label: "FileNAS" },
                    { key: "tos", label: "TOS (Object Storage)" },
                    { key: "nat", label: "NAT Gateway" },
                    { key: "vpn", label: "VPN Gateway" },
                    { key: "lb", label: "LoadBalancer" },
                  ].map((item) => {
                    const enabled = (addonsSelection as any)[item.key].enabled;
                    return (
                      <button
                        key={item.key}
                        onClick={() => setAddonsSelection({ ...addonsSelection, [item.key]: { ...(addonsSelection as any)[item.key], enabled: !enabled } })}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${enabled ? "bg-cyan-600/20 text-cyan-400 border-cyan-500/30" : "bg-[var(--bg-primary)] text-[var(--text-secondary)] border-[var(--border-color)] hover:text-[var(--text-primary)]"}`}
                      >
                        {enabled ? "✓ " : ""}{item.label}
                      </button>
                    );
                  })}
                </div>

                {/* Configuration for each enabled add-on */}
                {addonsSelection.ebs.enabled && (
                  <div className="bg-[var(--bg-primary)] rounded-lg p-4 border border-cyan-500/20 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-cyan-400">EBS (Elastic Block Storage)</span>
                      <div className="flex gap-1">
                        <button onClick={() => setAddonsSelection({ ...addonsSelection, ebs: { ...addonsSelection.ebs, billingMode: "payg" } })} className={`px-2 py-1 rounded text-[10px] font-medium border ${addonsSelection.ebs.billingMode === "payg" ? "bg-orange-600/20 text-orange-400 border-orange-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>PAYG</button>
                        <button onClick={() => setAddonsSelection({ ...addonsSelection, ebs: { ...addonsSelection.ebs, billingMode: "subs" } })} className={`px-2 py-1 rounded text-[10px] font-medium border ${addonsSelection.ebs.billingMode === "subs" ? "bg-blue-600/20 text-blue-400 border-blue-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>SUBS</button>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 flex-wrap">
                      <select value={addonsSelection.ebs.spec} onChange={(e) => setAddonsSelection({ ...addonsSelection, ebs: { ...addonsSelection.ebs, spec: e.target.value as any } })} className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)]">
                        <option value="PL0">ESSD PL0</option>
                        <option value="PL1">ESSD PL1</option>
                        <option value="PL2">ESSD PL2</option>
                        <option value="FlexPL">FlexPL</option>
                      </select>
                      <input type="number" min={1} value={addonsSelection.ebs.sizeGB} onChange={(e) => setAddonsSelection({ ...addonsSelection, ebs: { ...addonsSelection.ebs, sizeGB: parseInt(e.target.value) || 100 } })} className="w-24 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                      <span className="text-[10px] text-[var(--text-secondary)]">GB</span>
                      <span className="text-[10px] text-[var(--text-secondary)]">
                        {addonsSelection.ebs.billingMode === "payg"
                          ? `$${(ADDONS_PRICING.ebs.paygPerGBHour as any)[addonsSelection.ebs.spec].toFixed(7)}/GB/hr`
                          : `$${(ADDONS_PRICING.ebs.subsPerGBMonth as any)[addonsSelection.ebs.spec].toFixed(5)}/GB/mo`}
                      </span>
                    </div>
                  </div>
                )}

                {addonsSelection.filenas.enabled && (
                  <div className="bg-[var(--bg-primary)] rounded-lg p-4 border border-cyan-500/20 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-cyan-400">FileNAS (File Storage)</span>
                      <div className="flex gap-1">
                        <button onClick={() => setAddonsSelection({ ...addonsSelection, filenas: { ...addonsSelection.filenas, billingMode: "payg" } })} className={`px-2 py-1 rounded text-[10px] font-medium border ${addonsSelection.filenas.billingMode === "payg" ? "bg-orange-600/20 text-orange-400 border-orange-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>PAYG</button>
                        <button onClick={() => setAddonsSelection({ ...addonsSelection, filenas: { ...addonsSelection.filenas, billingMode: "subs" } })} className={`px-2 py-1 rounded text-[10px] font-medium border ${addonsSelection.filenas.billingMode === "subs" ? "bg-blue-600/20 text-blue-400 border-blue-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>SUBS</button>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 flex-wrap">
                      <select value={addonsSelection.filenas.spec} onChange={(e) => setAddonsSelection({ ...addonsSelection, filenas: { ...addonsSelection.filenas, spec: e.target.value as any } })} className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)]">
                        <option value="Extreme">Extreme</option>
                      </select>
                      <input type="number" min={1} value={addonsSelection.filenas.sizeGB} onChange={(e) => setAddonsSelection({ ...addonsSelection, filenas: { ...addonsSelection.filenas, sizeGB: parseInt(e.target.value) || 100 } })} className="w-24 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                      <span className="text-[10px] text-[var(--text-secondary)]">GB</span>
                    </div>
                  </div>
                )}

                {addonsSelection.tos.enabled && (
                  <div className="bg-[var(--bg-primary)] rounded-lg p-4 border border-cyan-500/20 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-cyan-400">TOS (Object Storage)</span>
                      <div className="flex gap-1">
                        <button onClick={() => setAddonsSelection({ ...addonsSelection, tos: { ...addonsSelection.tos, billingMode: "payg" } })} className={`px-2 py-1 rounded text-[10px] font-medium border ${addonsSelection.tos.billingMode === "payg" ? "bg-orange-600/20 text-orange-400 border-orange-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>PAYG</button>
                        <button onClick={() => setAddonsSelection({ ...addonsSelection, tos: { ...addonsSelection.tos, billingMode: "subs" } })} className={`px-2 py-1 rounded text-[10px] font-medium border ${addonsSelection.tos.billingMode === "subs" ? "bg-blue-600/20 text-blue-400 border-blue-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>SUBS</button>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 flex-wrap">
                      <select value={addonsSelection.tos.storageClass} onChange={(e) => setAddonsSelection({ ...addonsSelection, tos: { ...addonsSelection.tos, storageClass: e.target.value as any } })} className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)]">
                        <option value="Standard">Standard</option>
                        <option value="Infrequent">Infrequent Access</option>
                        <option value="Archive">Archive</option>
                      </select>
                      <input type="number" min={1} value={addonsSelection.tos.storageGB} onChange={(e) => setAddonsSelection({ ...addonsSelection, tos: { ...addonsSelection.tos, storageGB: parseInt(e.target.value) || 500 } })} className="w-24 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                      <span className="text-[10px] text-[var(--text-secondary)]">GB storage</span>
                      <input type="number" min={0} value={addonsSelection.tos.egressGB} onChange={(e) => setAddonsSelection({ ...addonsSelection, tos: { ...addonsSelection.tos, egressGB: parseInt(e.target.value) || 50 } })} className="w-20 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                      <span className="text-[10px] text-[var(--text-secondary)]">GB egress</span>
                    </div>
                  </div>
                )}

                {addonsSelection.nat.enabled && (
                  <div className="bg-[var(--bg-primary)] rounded-lg p-4 border border-cyan-500/20 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-cyan-400">NAT Gateway</span>
                      <div className="flex gap-1">
                        <button onClick={() => setAddonsSelection({ ...addonsSelection, nat: { ...addonsSelection.nat, billingMode: "payg" } })} className={`px-2 py-1 rounded text-[10px] font-medium border ${addonsSelection.nat.billingMode === "payg" ? "bg-orange-600/20 text-orange-400 border-orange-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>PAYG</button>
                        <button onClick={() => setAddonsSelection({ ...addonsSelection, nat: { ...addonsSelection.nat, billingMode: "subs" } })} className={`px-2 py-1 rounded text-[10px] font-medium border ${addonsSelection.nat.billingMode === "subs" ? "bg-blue-600/20 text-blue-400 border-blue-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>SUBS</button>
                      </div>
                    </div>
                    {addonsSelection.nat.billingMode === "payg" ? (
                      <div className="flex items-center gap-3 flex-wrap">
                        <input type="number" min={1} value={addonsSelection.nat.newConnPerSec} onChange={(e) => setAddonsSelection({ ...addonsSelection, nat: { ...addonsSelection.nat, newConnPerSec: parseInt(e.target.value) || 1000 } })} className="w-20 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                        <span className="text-[10px] text-[var(--text-secondary)]">conn/sec</span>
                        <input type="number" min={1} value={addonsSelection.nat.concurrentConn} onChange={(e) => setAddonsSelection({ ...addonsSelection, nat: { ...addonsSelection.nat, concurrentConn: parseInt(e.target.value) || 10000 } })} className="w-24 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                        <span className="text-[10px] text-[var(--text-secondary)]">max conn</span>
                        <input type="number" min={1} value={addonsSelection.nat.dataGB} onChange={(e) => setAddonsSelection({ ...addonsSelection, nat: { ...addonsSelection.nat, dataGB: parseInt(e.target.value) || 10 } })} className="w-20 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                        <span className="text-[10px] text-[var(--text-secondary)]">GB</span>
                      </div>
                    ) : (
                      <select value={addonsSelection.nat.spec} onChange={(e) => setAddonsSelection({ ...addonsSelection, nat: { ...addonsSelection.nat, spec: e.target.value as any } })} className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)]">
                        <option value="small">Small ($145.45/mo)</option>
                        <option value="medium">Medium ($290.90/mo)</option>
                        <option value="large">Large ($581.80/mo)</option>
                      </select>
                    )}
                  </div>
                )}

                {addonsSelection.vpn.enabled && (
                  <div className="bg-[var(--bg-primary)] rounded-lg p-4 border border-cyan-500/20 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-cyan-400">VPN Gateway</span>
                      <div className="flex gap-1">
                        <button onClick={() => setAddonsSelection({ ...addonsSelection, vpn: { ...addonsSelection.vpn, billingMode: "payg" } })} className={`px-2 py-1 rounded text-[10px] font-medium border ${addonsSelection.vpn.billingMode === "payg" ? "bg-orange-600/20 text-orange-400 border-orange-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>PAYG</button>
                        <button onClick={() => setAddonsSelection({ ...addonsSelection, vpn: { ...addonsSelection.vpn, billingMode: "subs" } })} className={`px-2 py-1 rounded text-[10px] font-medium border ${addonsSelection.vpn.billingMode === "subs" ? "bg-blue-600/20 text-blue-400 border-blue-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>SUBS</button>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 flex-wrap">
                      <input type="number" min={1} value={addonsSelection.vpn.bandwidthMbps} onChange={(e) => setAddonsSelection({ ...addonsSelection, vpn: { ...addonsSelection.vpn, bandwidthMbps: parseInt(e.target.value) || 10 } })} className="w-16 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                      <span className="text-[10px] text-[var(--text-secondary)]">Mbps</span>
                      <label className="flex items-center gap-1 text-[10px] text-[var(--text-secondary)]"><input type="checkbox" checked={addonsSelection.vpn.enableIPsec} onChange={(e) => setAddonsSelection({ ...addonsSelection, vpn: { ...addonsSelection.vpn, enableIPsec: e.target.checked } })} className="w-3 h-3" /> IPsec</label>
                      <label className="flex items-center gap-1 text-[10px] text-[var(--text-secondary)]"><input type="checkbox" checked={addonsSelection.vpn.enableSSL} onChange={(e) => setAddonsSelection({ ...addonsSelection, vpn: { ...addonsSelection.vpn, enableSSL: e.target.checked } })} className="w-3 h-3" /> SSL</label>
                    </div>
                  </div>
                )}

                {addonsSelection.lb.enabled && (
                  <div className="bg-[var(--bg-primary)] rounded-lg p-4 border border-cyan-500/20 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-cyan-400">LoadBalancer</span>
                    </div>
                    <div className="flex items-center gap-3 flex-wrap">
                      <select value={addonsSelection.lb.type} onChange={(e) => setAddonsSelection({ ...addonsSelection, lb: { ...addonsSelection.lb, type: e.target.value as any } })} className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)]">
                        <option value="nlb">NLB</option>
                        <option value="clb">CLB</option>
                        <option value="alb">ALB</option>
                      </select>
                      {addonsSelection.lb.type === "nlb" ? (
                        <select value={addonsSelection.lb.spec} onChange={(e) => setAddonsSelection({ ...addonsSelection, lb: { ...addonsSelection.lb, spec: e.target.value as any } })} className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)]">
                          <option value="small1">Small I (5K LCU, $24.50)</option>
                          <option value="small2">Small II (10K LCU, $49)</option>
                          <option value="medium">Medium (50K LCU, $240)</option>
                          <option value="large">Large (100K LCU, $475)</option>
                        </select>
                      ) : addonsSelection.lb.type === "clb" ? (
                        <>
                          <button onClick={() => setAddonsSelection({ ...addonsSelection, lb: { ...addonsSelection.lb, billingMode: "payg" } })} className={`px-2 py-1 rounded text-[10px] font-medium border ${addonsSelection.lb.billingMode === "payg" ? "bg-orange-600/20 text-orange-400 border-orange-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>PAYG</button>
                          <button onClick={() => setAddonsSelection({ ...addonsSelection, lb: { ...addonsSelection.lb, billingMode: "subs" } })} className={`px-2 py-1 rounded text-[10px] font-medium border ${addonsSelection.lb.billingMode === "subs" ? "bg-blue-600/20 text-blue-400 border-blue-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>SUBS</button>
                          {addonsSelection.lb.billingMode === "payg" ? (
                            <>
                              <input type="number" min={1} value={addonsSelection.lb.lcuCount} onChange={(e) => setAddonsSelection({ ...addonsSelection, lb: { ...addonsSelection.lb, lcuCount: parseInt(e.target.value) || 10 } })} className="w-16 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                              <span className="text-[10px] text-[var(--text-secondary)]">LCU/hr</span>
                            </>
                          ) : (
                            <select value={addonsSelection.lb.spec} onChange={(e) => setAddonsSelection({ ...addonsSelection, lb: { ...addonsSelection.lb, spec: e.target.value as any } })} className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)]">
                              <option value="small1">Small I ($54/mo)</option>
                              <option value="small2">Small II ($108/mo)</option>
                              <option value="medium">Medium ($324/mo)</option>
                              <option value="large">Large ($648/mo)</option>
                            </select>
                          )}
                        </>
                      ) : (
                        <>
                          <input type="number" min={1} value={addonsSelection.lb.lcuCount} onChange={(e) => setAddonsSelection({ ...addonsSelection, lb: { ...addonsSelection.lb, lcuCount: parseInt(e.target.value) || 5 } })} className="w-16 bg-[var(--bg-card)] border border-[var(--border-color)] rounded px-2 py-1 text-xs text-[var(--text-primary)] text-center" />
                          <span className="text-[10px] text-[var(--text-secondary)]">LCU/hr</span>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* Real-time Cost Breakdown Table */}
                {(() => {
                  const costs = calcAllAddons(addonsSelection);
                  const total = costs.reduce((sum, c) => sum + c.monthly, 0);
                  if (costs.length === 0) return <p className="text-xs text-[var(--text-secondary)] text-center py-4">No add-ons selected. Click the tags above to add services.</p>;
                  return (
                    <div className="mt-4">
                      <h4 className="text-sm font-medium text-[var(--text-primary)] mb-2">Cost Breakdown</h4>
                      <div className="overflow-x-auto">
                        <table className="w-full">
                          <thead>
                            <tr>
                              <th className="px-3 py-2 text-left text-[10px] font-medium text-[var(--text-secondary)] uppercase border-b border-[var(--border-color)]">Add-on</th>
                              <th className="px-3 py-2 text-left text-[10px] font-medium text-[var(--text-secondary)] uppercase border-b border-[var(--border-color)]">Billing</th>
                              <th className="px-3 py-2 text-left text-[10px] font-medium text-[var(--text-secondary)] uppercase border-b border-[var(--border-color)]">Usage</th>
                              <th className="px-3 py-2 text-left text-[10px] font-medium text-[var(--text-secondary)] uppercase border-b border-[var(--border-color)]">Unit Price</th>
                              <th className="px-3 py-2 text-right text-[10px] font-medium text-[var(--text-secondary)] uppercase border-b border-[var(--border-color)]">Subtotal/mo</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border-color)]">
                            {costs.map((c, i) => (
                              <tr key={i} className="hover:bg-white/[0.02]">
                                <td className="px-3 py-2 text-xs text-cyan-400 font-medium">{c.name}</td>
                                <td className="px-3 py-2 text-xs text-[var(--text-secondary)]">{c.billingMode}</td>
                                <td className="px-3 py-2 text-[10px] text-[var(--text-secondary)]">{c.usage}</td>
                                <td className="px-3 py-2 text-[10px] text-[var(--text-secondary)]">{c.unitPrice}</td>
                                <td className="px-3 py-2 text-xs text-green-400 font-medium text-right">${c.monthly.toFixed(2)}</td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="border-t-2 border-[var(--border-color)] bg-white/[0.02]">
                              <td colSpan={4} className="px-3 py-3 font-bold text-[var(--text-primary)] text-sm">Total Add-ons (Monthly)</td>
                              <td className="px-3 py-3 text-right font-bold text-green-400 text-lg">${total.toFixed(2)}</td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        )}

        {/* Follow-up Questions */}
        {followUpQuestions.length > 0 && (
          <div className="bg-amber-500/5 border border-amber-500/20 rounded-xl p-5 mb-6">
            <div className="flex items-start gap-3 mb-4">
              <div className="w-6 h-6 rounded-full bg-amber-500 flex items-center justify-center shrink-0 mt-0.5">
                <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              </div>
              <div>
                <p className="text-sm font-medium text-amber-400 mb-1">AI perlu klarifikasi</p>
                <p className="text-xs text-[var(--text-secondary)]">Jawab pertanyaan berikut untuk mendapatkan estimasi yang lebih akurat.</p>
              </div>
            </div>
            <div className="space-y-4">
              {followUpQuestions.map((fq, idx) => (
                <div key={idx} className="bg-[var(--bg-primary)] rounded-lg p-4">
                  <p className="text-sm text-[var(--text-primary)] mb-3">{fq.question}</p>
                  <div className="flex flex-wrap gap-2">
                    {fq.options.map((opt) => (
                      <button key={opt} onClick={() => setFollowUpAnswers({ ...followUpAnswers, [fq.field]: opt })} className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${followUpAnswers[fq.field] === opt ? "bg-indigo-600/20 text-indigo-400 border-indigo-500/30" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)] hover:border-indigo-500/20"}`}>
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <button onClick={handleFollowUpSubmit} disabled={Object.keys(followUpAnswers).length < followUpQuestions.length} className="px-5 py-2 rounded-lg text-sm font-semibold bg-amber-500 text-white hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
                Lanjutkan dengan jawaban ini
              </button>
            </div>
          </div>
        )}

        {/* Add-ons Configuration (hidden in BOM/VKE mode - has its own config) */}
        {inputMode !== "bom" && (
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] mb-6">
          <button onClick={() => setShowAddOns(!showAddOns)} className="w-full px-6 py-4 flex items-center justify-between text-left">
            <div className="flex items-center gap-3">
              <svg className="w-5 h-5 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
              <span className="text-sm font-medium text-[var(--text-primary)]">Konfigurasi Tambahan (Disk, OS default, EIP, Snapshot)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-green-400/70">EIP: ON (200Mbps traffic) | CPU: {addOns.processorPreference === "any" ? "Any" : addOns.processorPreference === "intel" ? "Intel" : "AMD"}</span>
              <svg className={`w-4 h-4 text-[var(--text-secondary)] transition-transform ${showAddOns ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
            </div>
          </button>

          {showAddOns && (
            <div className="px-6 pb-6 border-t border-[var(--border-color)] pt-4 space-y-5">
              {/* Default OS */}
              <div>
                <label className="text-xs font-medium text-[var(--text-secondary)] mb-2 block">Default OS (jika tidak disebutkan per instance)</label>
                <div className="flex flex-wrap gap-2">
                  {osPricing.map((os) => (
                    <button key={os.type} onClick={() => setAddOns({ ...addOns, osType: os.type as OSType })} className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${addOns.osType === os.type ? "bg-indigo-600/20 text-indigo-400 border-indigo-500/30" : "bg-[var(--bg-primary)] text-[var(--text-secondary)] border-[var(--border-color)] hover:border-indigo-500/20"}`}>
                      {os.label.split(" (")[0]}{os.paygPerUnitPerHour > 0 && <span className="ml-1 opacity-60">(+${os.subscriptionPerUnitPerMonth}/unit/mo)</span>}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-[var(--text-secondary)] mt-1">AI bisa set OS per-instance. Default di sini dipakai jika user tidak sebutkan OS.</p>
              </div>

              {/* Processor Preference */}
              <div>
                <label className="text-xs font-medium text-[var(--text-secondary)] mb-2 block">Processor Preference (Byteplus)</label>
                <div className="flex gap-2">
                  {([
                    { value: "any" as ProcessorPreference, label: "Any", desc: "Termurah" },
                    { value: "intel" as ProcessorPreference, label: "Intel", desc: "Sapphire Rapids" },
                    { value: "amd" as ProcessorPreference, label: "AMD", desc: "EPYC Genoa" },
                  ]).map((p) => (
                    <button key={p.value} onClick={() => setAddOns({ ...addOns, processorPreference: p.value })} className={`px-4 py-2 rounded-lg text-xs font-medium border transition-colors ${addOns.processorPreference === p.value ? "bg-indigo-600/20 text-indigo-400 border-indigo-500/30" : "bg-[var(--bg-primary)] text-[var(--text-secondary)] border-[var(--border-color)] hover:border-indigo-500/20"}`}>
                      <span className="block font-semibold">{p.label}</span>
                      <span className="block text-[10px] opacity-60 mt-0.5">{p.desc}</span>
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-[var(--text-secondary)] mt-1">Intel = ecs.g3i/c3i/r3i, AMD = ecs.g3a/c3a/r3a. "Any" memilih harga terbaik.</p>
              </div>

              {/* System Disk */}
              <div>
                <label className="text-xs font-medium text-[var(--text-secondary)] mb-2 block">System Disk</label>
                <div className="flex gap-3 items-end">
                  <div className="flex-1">
                    <div className="flex flex-wrap gap-2 mb-2">
                      {volumePricing.map((v) => (
                        <button key={v.type} onClick={() => setAddOns({ ...addOns, systemDiskType: v.type as VolumeType })} className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${addOns.systemDiskType === v.type ? "bg-indigo-600/20 text-indigo-400 border-indigo-500/30" : "bg-[var(--bg-primary)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>
                          {v.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input type="number" min={20} max={2048} value={addOns.systemDiskSizeGB} onChange={(e) => setAddOns({ ...addOns, systemDiskSizeGB: parseInt(e.target.value) || 40 })} className="w-20 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/50" />
                    <span className="text-xs text-[var(--text-secondary)]">GiB</span>
                  </div>
                </div>
              </div>

              {/* Data Disk */}
              <div>
                <label className="text-xs font-medium text-[var(--text-secondary)] mb-2 block">Data Disk</label>
                <div className="flex gap-3 items-end flex-wrap">
                  <div className="flex flex-wrap gap-2 mb-2">
                    {volumePricing.map((v) => (
                      <button key={v.type} onClick={() => setAddOns({ ...addOns, dataDiskType: v.type as VolumeType })} className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${addOns.dataDiskType === v.type ? "bg-indigo-600/20 text-indigo-400 border-indigo-500/30" : "bg-[var(--bg-primary)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>
                        {v.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <input type="number" min={0} max={100} value={addOns.dataDiskCount} onChange={(e) => setAddOns({ ...addOns, dataDiskCount: parseInt(e.target.value) || 0 })} className="w-16 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/50" />
                    <span className="text-xs text-[var(--text-secondary)]">x</span>
                    <input type="number" min={20} max={5120} value={addOns.dataDiskSizeGB} onChange={(e) => setAddOns({ ...addOns, dataDiskSizeGB: parseInt(e.target.value) || 0 })} className="w-20 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/50" />
                    <span className="text-xs text-[var(--text-secondary)]">GiB each</span>
                  </div>
                </div>
              </div>

              {/* EIP */}
              <div>
                <label className="text-xs font-medium text-[var(--text-secondary)] mb-2 block">Elastic IP (EIP) - Default: 1 per ECS</label>
                <div className="flex gap-3 items-center flex-wrap">
                  <button onClick={() => setAddOns({ ...addOns, eipEnabled: !addOns.eipEnabled })} className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${addOns.eipEnabled ? "bg-green-600/20 text-green-400 border-green-500/30" : "bg-[var(--bg-primary)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>
                    {addOns.eipEnabled ? "ON" : "OFF"}
                  </button>
                  {addOns.eipEnabled && (
                    <>
                      <div className="flex gap-2">
                        {eipPricing.map((e) => (
                          <button key={e.mode} onClick={() => setAddOns({ ...addOns, eipMode: e.mode as EIPBillingMode })} className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${addOns.eipMode === e.mode ? "bg-indigo-600/20 text-indigo-400 border-indigo-500/30" : "bg-[var(--bg-primary)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>
                            {e.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-2">
                        <input type="number" min={1} max={1000} value={addOns.eipBandwidthMbps} onChange={(e) => setAddOns({ ...addOns, eipBandwidthMbps: parseInt(e.target.value) || 200 })} className="w-20 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/50" />
                        <span className="text-xs text-[var(--text-secondary)]">Mbps</span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Snapshot */}
              <div>
                <label className="text-xs font-medium text-[var(--text-secondary)] mb-2 block">Snapshot</label>
                <div className="flex gap-3 items-center">
                  <button onClick={() => setAddOns({ ...addOns, snapshotEnabled: !addOns.snapshotEnabled })} className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${addOns.snapshotEnabled ? "bg-indigo-600/20 text-indigo-400 border-indigo-500/30" : "bg-[var(--bg-primary)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>
                    {addOns.snapshotEnabled ? "Enabled" : "Disabled"}
                  </button>
                  {addOns.snapshotEnabled && (
                    <div className="flex items-center gap-2">
                      <input type="number" min={1} max={32768} value={addOns.snapshotSizeGB} onChange={(e) => setAddOns({ ...addOns, snapshotSizeGB: parseInt(e.target.value) || 0 })} className="w-20 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/50" />
                      <span className="text-xs text-[var(--text-secondary)]">GiB total</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Object Storage (TOS) */}
              <div className="border-t border-[var(--border-color)] pt-4">
                <label className="text-xs font-medium text-[var(--text-secondary)] mb-2 block">Object Storage (TOS)</label>
                <div className="flex gap-3 items-center flex-wrap">
                  <button onClick={() => setTosConfig({ ...tosConfig, enabled: !tosConfig.enabled })} className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${tosConfig.enabled ? "bg-green-600/20 text-green-400 border-green-500/30" : "bg-[var(--bg-primary)] text-[var(--text-secondary)] border-[var(--border-color)]"}`}>
                    {tosConfig.enabled ? "ON" : "OFF"}
                  </button>
                  {tosConfig.enabled && (
                    <>
                      <select value={tosConfig.storageClass} onChange={(e) => setTosConfig({ ...tosConfig, storageClass: e.target.value as TOSStorageClass })} className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/50">
                        {tosPricing.map((t) => (<option key={t.storageClass} value={t.storageClass}>{t.label} (${t.pricePerGiBPerMonth}/GiB/mo)</option>))}
                      </select>
                      <div className="flex items-center gap-2">
                        <input type="number" min={1} max={5242880} value={tosConfig.capacityGiB} onChange={(e) => setTosConfig({ ...tosConfig, capacityGiB: parseInt(e.target.value) || 0 })} className="w-24 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/50" />
                        <span className="text-xs text-[var(--text-secondary)]">GiB storage</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input type="number" min={0} max={1048576} value={tosConfig.outboundGB} onChange={(e) => setTosConfig({ ...tosConfig, outboundGB: parseInt(e.target.value) || 0 })} className="w-24 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/50" />
                        <span className="text-xs text-[var(--text-secondary)]">GB egress/mo</span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
        )}

        {/* Region + Calculate */}
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] p-4 mb-8">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 flex-1">
              {error && <p className="text-sm text-red-400">{error}</p>}
              {!error && (
                <div className="flex items-center gap-2">
                  <label className="text-xs text-[var(--text-secondary)]">Region Byteplus:</label>
                  <select value={targetRegion} onChange={(e) => setTargetRegion(e.target.value)} className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/50">
                    {REGIONS.map((r) => (<option key={r} value={r}>{r}</option>))}
                  </select>
                </div>
              )}
            </div>
            <button onClick={handleCalculate} disabled={isCalculating} className={`px-6 py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2 shrink-0 ${inputMode === "bom" ? "bg-green-600 hover:bg-green-500" : "bg-indigo-600 hover:bg-indigo-500"}`}>
              {isCalculating ? (
                <><svg className="animate-spin h-4 w-4" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>{inputMode === "ai" ? "AI Menganalisis..." : "Menghitung..."}</>
              ) : (
                <>{inputMode === "ai" && <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>}{inputMode === "bom" ? "Generate BOM" : inputMode === "ai" ? "Analisis & Hitung TCO" : "Hitung TCO"}</>
              )}
            </button>
          </div>
        </div>

        {/* AI Explanation */}
        {aiExplanation && (
          <div className="bg-indigo-500/5 border border-indigo-500/20 rounded-xl p-4 mb-6">
            <div className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-indigo-600 flex items-center justify-center shrink-0 mt-0.5"><svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg></div>
              <div><p className="text-xs font-medium text-indigo-400 mb-1">AI Understanding</p><p className="text-sm text-[var(--text-secondary)]">{aiExplanation}</p></div>
            </div>
          </div>
        )}

        {result && <TCOResultView result={result} initialViewMode={inputMode === "bom" ? "bom" : "comparison"} vciResult={vciResult} rdsResult={rdsResult} kurs={kurs} bomSelections={inputMode === "bom" ? bomSelections : undefined} infraServices={inputMode === "bom" ? infraServices : undefined} addonsSelection={inputMode === "bom" ? addonsSelection : undefined} />}
      </main>

      {/* Not Understood Modal */}
      {showNotUnderstood && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setShowNotUnderstood(false)}>
          <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-6 max-w-md w-full mx-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start gap-4 mb-4">
              <div className="w-10 h-10 rounded-full bg-amber-500/15 flex items-center justify-center shrink-0">
                <svg className="w-5 h-5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
              </div>
              <div className="flex-1">
                <h3 className="text-base font-semibold text-[var(--text-primary)] mb-2">AI Tidak Dapat Memahami Permintaan</h3>
                <p className="text-sm text-[var(--text-secondary)] mb-3">{notUnderstoodMessage}</p>
                <div className="bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg p-3">
                  <p className="text-xs font-medium text-[var(--text-secondary)] mb-2">Contoh pertanyaan yang dapat dipahami:</p>
                  <ul className="space-y-1.5">
                    <li className="text-xs text-[var(--text-secondary)] flex items-start gap-2">
                      <span className="text-indigo-400 shrink-0">{"\u2022"}</span>
                      <span>"saya butuh 2 VM dengan 4 vCPU 16GB RAM Linux"</span>
                    </li>
                    <li className="text-xs text-[var(--text-secondary)] flex items-start gap-2">
                      <span className="text-indigo-400 shrink-0">{"\u2022"}</span>
                      <span>"3 server c6i.large dengan Windows dan 500GB disk"</span>
                    </li>
                    <li className="text-xs text-[var(--text-secondary)] flex items-start gap-2">
                      <span className="text-indigo-400 shrink-0">{"\u2022"}</span>
                      <span>"bandingkan m5.xlarge dari AWS ke Byteplus"</span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-5">
              <button onClick={() => setShowNotUnderstood(false)} className="px-4 py-2 rounded-lg text-sm font-medium bg-[var(--bg-primary)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors">
                Tutup
              </button>
              <button onClick={() => { setShowNotUnderstood(false); setAiMessage(""); setResult(null); setAiExplanation(null); setError(null); inputRef.current?.focus(); }} className="px-4 py-2 rounded-lg text-sm font-medium bg-indigo-600 text-white hover:bg-indigo-500 transition-colors">
                Coba Lagi
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="border-t border-[var(--border-color)] mt-16">
        <div className="max-w-7xl mx-auto px-6 py-6 text-center text-xs text-[var(--text-secondary)]">
          TCO to Byteplus Calculator &mdash; Harga bersifat estimasi. Default: OS Linux (free), 1 EIP per ECS (PAYG traffic 200Mbps). AI-powered oleh DeepSeek via Byteplus Ark.
        </div>
      </footer>
    </div>
  );
}
