"use client";

import { useState } from "react";
import { parseConfigText, getProviderLabel } from "@/lib/parser";
import { calculateTCO } from "@/lib/calculator";
import { TCOResult as TCOResultType, CloudProvider, InstanceSpec, InstanceAddOnConfig, DEFAULT_ADDONS, VolumeType, OSType, EIPBillingMode, FollowUpQuestion, ProcessorPreference } from "@/lib/types";
import { getAvailableRegions } from "@/lib/byteplus-catalog";
import { getCatalog } from "@/lib/catalog";
import { volumePricing, osPricing, eipPricing } from "@/lib/additional-pricing";
import TCOResultView from "./TCOResultView";

type InputMode = "manual" | "ai";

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
  instances: { instanceType: string; count: number; category: string; os?: string }[];
  addOns?: Partial<InstanceAddOnConfig>;
  needsFollowUp?: boolean;
  followUpQuestions?: FollowUpQuestion[];
  explanation: string;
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

  const resolveAndCalculate = (provider: CloudProvider, instances: { instanceType: string; count: number; category: string; os?: string }[], useAddOns?: InstanceAddOnConfig) => {
    const catalog = getCatalog(provider);
    const resolvedInstances: InstanceSpec[] = [];
    for (const inst of instances) {
      const found = catalog.find((c) => c.instanceType.toLowerCase() === inst.instanceType.toLowerCase());
      if (found) {
        for (let i = 0; i < inst.count; i++) {
          resolvedInstances.push({ ...found, os: (inst.os as OSType) || "Linux" });
        }
      }
    }
    if (resolvedInstances.length === 0) {
      setError("Instance type tidak ditemukan di katalog. Pastikan nama instance type benar.");
      return;
    }
    const tcoResult = calculateTCO(provider, resolvedInstances, targetRegion, useAddOns || addOns);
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
      if (!llmResult.instances || llmResult.instances.length === 0) { setError("AI tidak dapat mengidentifikasi konfigurasi cloud. Coba sebutkan jumlah VM, spesifikasi (vCPU/RAM), dan OS yang dibutuhkan."); setIsCalculating(false); return; }

      // If provider is null, add a follow-up question for provider selection
      if (!llmResult.provider) {
        llmResult.provider = "aws"; // default fallback
        llmResult.needsFollowUp = true;
        llmResult.followUpQuestions = [
          { question: "Cloud provider mana yang ingin Anda bandingkan?", field: "provider", options: ["AWS", "GCP", "Azure"] },
          ...(llmResult.followUpQuestions || [])
        ];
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
    else handleAICalculate();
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
              <h1 className="text-xl font-bold text-white">TCO to Byteplus</h1>
              <p className="text-xs text-[var(--text-secondary)]">Total Cost of Ownership Calculator</p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-medium bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">ECS / Compute</span>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        <div className="text-center mb-10">
          <h2 className="text-3xl font-bold text-white mb-3">Bandingkan TCO Cloud ke Byteplus</h2>
          <p className="text-[var(--text-secondary)] max-w-2xl mx-auto">Deskripsikan kebutuhan compute Anda atau paste konfigurasi dari AWS, GCP, atau Azure dan dapatkan estimasi penghematan biaya jika migrasi ke Byteplus Cloud.</p>
        </div>

        {/* Input Mode Toggle */}
        <div className="flex justify-center mb-6">
          <div className="inline-flex rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] p-1">
            <button onClick={() => { setInputMode("ai"); setResult(null); setError(null); setAiExplanation(null); setFollowUpQuestions([]); }} className={`px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${inputMode === "ai" ? "bg-indigo-600 text-white" : "text-[var(--text-secondary)] hover:text-white"}`}>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg> AI Assist
            </button>
            <button onClick={() => { setInputMode("manual"); setResult(null); setError(null); setAiExplanation(null); setFollowUpQuestions([]); }} className={`px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${inputMode === "manual" ? "bg-indigo-600 text-white" : "text-[var(--text-secondary)] hover:text-white"}`}>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg> Manual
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
              <textarea value={aiMessage} onChange={(e) => { setAiMessage(e.target.value); setError(null); }} placeholder="Contoh: Saya butuh 5 VM di AWS, 3 Linux dan 2 Windows, masing-masing 4 vCPU 16GB RAM" className="w-full h-32 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-4 py-3 text-sm text-[var(--text-primary)] placeholder-[var(--text-secondary)]/50 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 resize-none" />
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
                  <p className="text-sm text-white mb-3">{fq.question}</p>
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

        {/* Add-ons Configuration */}
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] mb-6">
          <button onClick={() => setShowAddOns(!showAddOns)} className="w-full px-6 py-4 flex items-center justify-between text-left">
            <div className="flex items-center gap-3">
              <svg className="w-5 h-5 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
              <span className="text-sm font-medium text-white">Konfigurasi Tambahan (Disk, OS default, EIP, Snapshot)</span>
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
                    <input type="number" min={20} max={500} value={addOns.systemDiskSizeGB} onChange={(e) => setAddOns({ ...addOns, systemDiskSizeGB: parseInt(e.target.value) || 40 })} className="w-20 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/50" />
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
                    <input type="number" min={0} max={32768} value={addOns.dataDiskSizeGB} onChange={(e) => setAddOns({ ...addOns, dataDiskSizeGB: parseInt(e.target.value) || 0 })} className="w-20 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg px-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/50" />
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
            </div>
          )}
        </div>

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
            <button onClick={handleCalculate} disabled={isCalculating} className="px-6 py-2.5 rounded-lg text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2 shrink-0">
              {isCalculating ? (
                <><svg className="animate-spin h-4 w-4" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>{inputMode === "ai" ? "AI Menganalisis..." : "Menghitung..."}</>
              ) : (
                <>{inputMode === "ai" && <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>}{inputMode === "ai" ? "Analisis & Hitung TCO" : "Hitung TCO"}</>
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

        {result && <TCOResultView result={result} />}
      </main>

      <footer className="border-t border-[var(--border-color)] mt-16">
        <div className="max-w-7xl mx-auto px-6 py-6 text-center text-xs text-[var(--text-secondary)]">
          TCO to Byteplus Calculator &mdash; Harga bersifat estimasi. Default: OS Linux (free), 1 EIP per ECS (PAYG traffic 200Mbps). AI-powered oleh DeepSeek via Byteplus Ark.
        </div>
      </footer>
    </div>
  );
}
