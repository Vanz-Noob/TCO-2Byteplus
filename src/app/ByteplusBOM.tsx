"use client";

import { useState } from "react";
import { TCOResult as TCOResultType, VCIResult, RDSResult, BOMSelection, InfraServiceConfig } from "@/lib/types";
import { volumePricing, calcInfraServiceMonthly, calcAllAddons } from "@/lib/additional-pricing";
import { exportBOMToExcel } from "@/lib/excel-export";
import { exportQuotationToExcel } from "@/lib/quotation-export";
import BOMFlowchart from "./BOMFlowchart";

interface Props {
  result: TCOResultType;
  vciResult?: VCIResult | null;
  rdsResult?: RDSResult | null;
  kurs?: number;
  bomSelections?: BOMSelection[];
  infraServices?: InfraServiceConfig;
  addonsSelection?: any;
}

export default function ByteplusBOM({ result, vciResult, rdsResult, kurs, bomSelections, infraServices, addonsSelection }: Props) {
  const { comparisons, targetRegion } = result;

  // Editable KURS state
  const [kursInput, setKursInput] = useState<string>((kurs ?? 17000).toString());
  const [kursError, setKursError] = useState<string>("");
  const [isExporting, setIsExporting] = useState(false);
  const [viewMode, setViewMode] = useState<"table" | "flowchart">("table");

  const parsedKurs = (() => {
    const val = parseFloat(kursInput);
    return isNaN(val) ? kurs ?? 17000 : val;
  })();
  const kursValue = parsedKurs;

  // Validate KURS input
  const validateKurs = (val: string): boolean => {
    const num = parseFloat(val);
    if (val === "" || isNaN(num)) {
      setKursError("KURS harus berupa angka yang valid.");
      return false;
    }
    if (num <= 0) {
      setKursError("KURS harus bernilai positif (> 0).");
      return false;
    }
    if (num < 100) {
      setKursError("KURS tampaknya terlalu rendah. Kurs USD ke IDR biasanya > 10.000.");
      return false;
    }
    if (num > 100000) {
      setKursError("KURS tampaknya terlalu tinggi. Kurs USD ke IDR biasanya < 30.000.");
      return false;
    }
    setKursError("");
    return true;
  };

  const handleKursChange = (val: string) => {
    // Allow only numbers and decimal point
    const cleaned = val.replace(/[^0-9.]/g, "");
    setKursInput(cleaned);
    validateKurs(cleaned);
  };

  // Combined totals
  // ECS monthly = compute + disk + OS only (EIP and Snapshot go to Others)
  const ecsSnapshotMonthly = comparisons.reduce((sum, c) => sum + (c.addOnCosts.snapshotMonthly || 0), 0);
  const ecsEipMonthly = comparisons.reduce((sum, c) => sum + (c.addOnCosts.eipMonthly || 0), 0);
  const ecsMonthly = result.totalByteplusMonthly - ecsSnapshotMonthly - ecsEipMonthly;

  // VKE monthly = compute only (nodes + workloads); infra addons go to Others
  const vkeComputeMonthly = vciResult?.totalComputeMonthly ?? 0;
  const rdsMonthly = rdsResult?.totalMonthly ?? 0;

  // Build VKE infrastructure items list (matches excel-export.ts buildInfraItems pattern)
  interface InfraItem { name: string; desc: string; type: string; price: string; monthly: number; }
  const vkeInfraItems: InfraItem[] = [];
  if (vciResult) {
    vkeInfraItems.push({
      name: "VKE Cluster Mgmt",
      desc: "Control plane",
      type: "PAYG",
      price: `$${(vciResult.vkeClusterMonthly / 720).toFixed(4)}/hr`,
      monthly: vciResult.vkeClusterMonthly,
    });
    if (vciResult.natGatewayMonthly > 0) {
      vkeInfraItems.push({ name: "NAT Gateway", desc: "Pay-by-CU", type: "PAYG", price: "-", monthly: vciResult.natGatewayMonthly });
    }
    if (vciResult.clbMonthly > 0) {
      vkeInfraItems.push({ name: "CLB", desc: vciResult.infraConfig.clbSpec, type: "PAYG", price: "-", monthly: vciResult.clbMonthly });
    }
    if (vciResult.eipMonthly > 0) {
      vkeInfraItems.push({
        name: "EIP",
        desc: vciResult.infraConfig.eipBillingMode === "traffic"
          ? `PAYG ${vciResult.infraConfig.eipEgressGB}GB egress`
          : `Subs ${vciResult.infraConfig.eipBandwidthMbps} Mbps`,
        type: vciResult.infraConfig.eipBillingMode === "traffic" ? "PAYG" : "Subscription",
        price: "-",
        monthly: vciResult.eipMonthly,
      });
    }
    if (vciResult.containerRegistryMonthly > 0) {
      vkeInfraItems.push({ name: "Container Registry", desc: "CR Enterprise", type: "PAYG", price: "-", monthly: vciResult.containerRegistryMonthly });
    }
    if (vciResult.ebsMonthly > 0) {
      vkeInfraItems.push({ name: "EBS", desc: `${vciResult.infraConfig.ebsType} ${vciResult.infraConfig.ebsSizeGB}GB`, type: "Subscription", price: "-", monthly: vciResult.ebsMonthly });
    }
    if (vciResult.tlsMonthly > 0) {
      vkeInfraItems.push({ name: "TLS", desc: "Log service", type: "PAYG", price: "-", monthly: vciResult.tlsMonthly });
    }
    if (vciResult.nasMonthly > 0) {
      vkeInfraItems.push({ name: "FileNAS", desc: `${vciResult.infraConfig.nasSizeGiB} GiB`, type: "PAYG", price: "-", monthly: vciResult.nasMonthly });
    }
    if (vciResult.vmpMonthly > 0) {
      vkeInfraItems.push({ name: "VMP", desc: "Monitoring", type: "PAYG", price: "-", monthly: vciResult.vmpMonthly });
    }
  }
  const vkeInfraMonthly = vkeInfraItems.reduce((sum, item) => sum + item.monthly, 0);

  // Standalone infrastructure services (NAT Gateway, VPN, NLB, CLB, ALB)
  const infraServiceItems = infraServices ? calcInfraServiceMonthly(infraServices) : [];
  const infraServicesMonthly = infraServiceItems.reduce((sum, item) => sum + item.monthly, 0);

  // Standalone addon selections (EBS, FileNAS, TOS, NAT, VPN, LB)
  const addonItems = addonsSelection ? calcAllAddons(addonsSelection) : [];
  const addonsMonthly = addonItems.reduce((sum, item) => sum + item.monthly, 0);

  // Others: EIP + Snapshot from ECS instances + all VKE infrastructure addons + standalone infra services + standalone addons
  const othersMonthly = ecsEipMonthly + ecsSnapshotMonthly + vkeInfraMonthly + infraServicesMonthly + addonsMonthly;
  const grandTotalMonthly = ecsMonthly + vkeComputeMonthly + rdsMonthly + othersMonthly;

  const fmt = (n: number) => n.toFixed(2);
  const idr = (n: number) => fmt(n * kursValue);

  // Excel export using original template
  const handleExcelExport = async () => {
    // Validate KURS before export
    if (!validateKurs(kursInput)) {
      return;
    }

    setIsExporting(true);
    try {
      await exportBOMToExcel({
        result,
        vciResult,
        rdsResult,
        kurs: parsedKurs,
        bomSelections,
        infraServices,
        addonsSelection,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan saat mengekspor file Excel.";
      setKursError(msg);
      // Auto-clear error after 5 seconds
      setTimeout(() => setKursError(""), 5000);
    } finally {
      setIsExporting(false);
    }
  };

  // Quotation export using BytePlus Quotation template
  const handleQuotationExport = async () => {
    // Validate KURS before export
    if (!validateKurs(kursInput)) {
      return;
    }

    setIsExporting(true);
    try {
      await exportQuotationToExcel({
        result,
        vciResult,
        rdsResult,
        kurs: parsedKurs,
        bomSelections,
        infraServices,
        addonsSelection,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan saat mengekspor file Quotation.";
      setKursError(msg);
      setTimeout(() => setKursError(""), 5000);
    } finally {
      setIsExporting(false);
    }
  };

  const thCls = "px-2 py-2 text-left text-[10px] font-medium text-[var(--text-secondary)] uppercase tracking-wider whitespace-nowrap border-b border-[var(--border-color)]";
  const tdCls = "px-2 py-2 text-[10px] text-[var(--text-secondary)] whitespace-nowrap";
  const tdRight = "px-2 py-2 text-[10px] text-right text-[var(--text-secondary)] whitespace-nowrap";

  return (
    <div className="space-y-6">
      {/* Header + Export */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="text-lg font-bold text-[var(--text-primary)]">Bill of Materials - Byteplus Cloud</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Region: {targetRegion} | {comparisons.length} ECS resource(s)
            {vciResult ? ` + ${vciResult.workloads.length} VKE workload(s)` : ""}
            {rdsResult ? ` + ${rdsResult.instances.length} RDS instance(s)` : ""}
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {/* KURS Input */}
          <div className="flex items-center gap-2 bg-[var(--bg-card)] rounded-lg border border-indigo-500/30 px-3 py-2">
            <label className="text-xs font-medium text-indigo-400 whitespace-nowrap">KURS (IDR/USD):</label>
            <div className="flex flex-col">
              <input
                type="text"
                value={kursInput}
                onChange={(e) => handleKursChange(e.target.value)}
                placeholder="17000"
                className={`w-24 bg-[var(--bg-primary)] border rounded px-2 py-1 text-xs text-[var(--text-primary)] text-right font-mono focus:outline-none focus:ring-2 transition-colors ${kursError ? "border-red-500/50 focus:ring-red-500/30" : "border-[var(--border-color)] focus:ring-indigo-500/50"}`}
              />
              {kursError && (
                <span className="text-[10px] text-red-400 mt-1 absolute translate-y-8 right-0 whitespace-nowrap bg-[var(--bg-primary)] px-2 py-1 rounded border border-red-500/30 z-10">{kursError}</span>
              )}
            </div>
          </div>

          {/* Export Excel Button */}
          <button
            onClick={handleExcelExport}
            disabled={isExporting || !!kursError}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-600/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title="Export ke Excel menggunakan template asli"
          >
            {isExporting ? (
              <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
            ) : (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
            )}
            {isExporting ? "Exporting..." : "Export Excel"}
          </button>

          {/* Export Quotation Button */}
          <button
            onClick={handleQuotationExport}
            disabled={isExporting || !!kursError}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-blue-600/20 text-blue-400 border border-blue-500/30 hover:bg-blue-600/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title="Export ke format Quotation BytePlus"
          >
            {isExporting ? (
              <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
            ) : (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
            )}
            {isExporting ? "Exporting..." : "Export Quotation"}
          </button>
        </div>
      </div>

      {/* View Mode Toggle: Table vs Flowchart */}
      <div className="flex gap-2">
        <button
          onClick={() => setViewMode("table")}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${viewMode === "table" ? "bg-indigo-600 text-white" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border border-[var(--border-color)] hover:text-[var(--text-primary)]"}`}
        >
          Table View
        </button>
        <button
          onClick={() => setViewMode("flowchart")}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${viewMode === "flowchart" ? "bg-purple-600 text-white" : "bg-[var(--bg-card)] text-[var(--text-secondary)] border border-[var(--border-color)] hover:text-[var(--text-primary)]"}`}
        >
          Flowchart View
        </button>
      </div>

      {/* KURS Error Banner */}
      {kursError && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 flex items-center gap-2">
          <svg className="w-4 h-4 text-red-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
          <p className="text-xs text-red-400">{kursError}</p>
          <button onClick={() => setKursError("")} className="ml-auto text-red-400 hover:text-red-300">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
      )}

      {/* Summary Cards */}
      {viewMode === "table" && (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] p-5">
          <p className="text-xs text-[var(--text-secondary)] mb-1">Total Monthly</p>
          <p className="text-2xl font-bold text-green-400">${fmt(grandTotalMonthly)}</p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">Rp {idr(grandTotalMonthly)} IDR</p>
        </div>
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] p-5">
          <p className="text-xs text-[var(--text-secondary)] mb-1">Total Yearly</p>
          <p className="text-2xl font-bold text-green-400">${fmt(grandTotalMonthly * 12)}</p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">Rp {idr(grandTotalMonthly * 12)} IDR</p>
        </div>
        <div className="bg-[var(--bg-card)] rounded-xl border border-indigo-500/30 p-5">
          <p className="text-xs text-[var(--text-secondary)] mb-1">KURS (Exchange Rate)</p>
          <p className="text-2xl font-bold text-indigo-400">Rp {kursValue.toLocaleString()}</p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">IDR per USD {kursError && <span className="text-red-400">(invalid)</span>}</p>
        </div>
      </div>
      )}

      {/* === Flowchart View === */}
      {viewMode === "flowchart" && (
        <BOMFlowchart result={result} vciResult={vciResult} rdsResult={rdsResult} bomSelections={bomSelections} addonsSelection={addonsSelection} />
      )}

      {/* === Table sections (only shown in table view) === */}
      {viewMode === "table" && (
      <>
      {/* === Section 1: Elastic Compute Services (ECS) === */}
      <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border-color)] flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">ECS</span>
          <h3 className="text-lg font-semibold text-[var(--text-primary)]">1. Elastic Compute Services</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th className={thCls}>No</th>
                <th className={thCls}>Item</th>
                <th className={thCls}>Provider</th>
                <th className={thCls}>vCPU</th>
                <th className={thCls}>RAM (GB)</th>
                <th className={thCls}>System Disk (GB)</th>
                <th className={thCls}>IOPS</th>
                <th className={thCls}>Disk Type</th>
                <th className={thCls}>Data Disk (GB)</th>
                <th className={thCls}>IOPS</th>
                <th className={thCls}>Disk Type</th>
                <th className={thCls}>OS/Engine</th>
                <th className={thCls}>Region</th>
                <th className={thCls}>Qty</th>
                <th className={thCls}>Hours/mo</th>
                <th className={thCls}>Price/Hours (USD)</th>
                <th className={thCls}>Price/month (USD)</th>
                <th className={thCls}>Price/year (USD)</th>
                <th className={thCls}>IDR Monthly</th>
                <th className={thCls}>KURS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {comparisons.map((c, idx) => {
                const inst = c.matchedByteplus;
                const sel = bomSelections?.find(s => s.instanceType === inst.instanceType);
                const isSubs = sel?.billingType === "subscription";
                const hoursMo = isSubs ? 744 : (sel?.customHoursPerMonth && sel.customHoursPerMonth > 0 ? sel.customHoursPerMonth : 744);
                return (
                  <tr key={idx} className="hover:bg-white/[0.02] transition-colors">
                    <td className={tdCls}>{idx + 1}</td>
                    <td className={`${tdCls} font-mono text-indigo-400`}>{inst.instanceType}</td>
                    <td className={tdCls}>BytePlus</td>
                    <td className={tdCls}>{inst.vcpu}</td>
                    <td className={tdCls}>{inst.memoryGB}</td>
                    <td className={tdCls}>{c.instanceAddOn.systemDiskSizeGB}</td>
                    <td className={tdCls}>-</td>
                    <td className={tdCls}>{volumePricing.find(v => v.type === c.instanceAddOn.systemDiskType)?.label || c.instanceAddOn.systemDiskType}</td>
                    <td className={tdCls}>{c.instanceAddOn.dataDiskSizeGB || 0}</td>
                    <td className={tdCls}>-</td>
                    <td className={tdCls}>{volumePricing.find(v => v.type === c.instanceAddOn.dataDiskType)?.label || c.instanceAddOn.dataDiskType}</td>
                    <td className={tdCls}>{c.instanceAddOn.osType || "Linux"}</td>
                    <td className={tdCls}>{targetRegion}</td>
                    <td className={tdCls}>1</td>
                    <td className={`${tdCls} ${!isSubs && hoursMo !== 744 ? "text-orange-400 font-medium" : ""}`}>{hoursMo}{isSubs ? "" : hoursMo === 744 ? "" : "h"}</td>
                    <td className={tdRight}>${fmt(inst.pricePerHour)}</td>
                    <td className={tdRight}>${fmt(inst.pricePerMonth)}</td>
                    <td className={tdRight}>${fmt(inst.pricePerMonth * 12)}</td>
                    <td className={`${tdRight} text-green-400`}>Rp {idr(inst.pricePerMonth)}</td>
                    <td className={tdCls}>Rp {kursValue.toLocaleString()}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[var(--border-color)] bg-white/[0.02]">
                <td colSpan={15} className="px-2 py-3 font-semibold text-[var(--text-primary)] text-xs">ECS Total</td>
                <td className="px-2 py-3 text-right font-semibold text-indigo-400 text-xs">${fmt(ecsMonthly)}</td>
                <td className="px-2 py-3 text-right font-semibold text-green-400 text-xs">${fmt(ecsMonthly * 12)}</td>
                <td className="px-2 py-3 text-right font-semibold text-green-400 text-xs">Rp {idr(ecsMonthly)}</td>
                <td className="px-2 py-3"></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* === Section 2: Kubernetes / VKE === */}
      {vciResult && (
        <div className="bg-[var(--bg-card)] rounded-xl border border-purple-500/30 overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--border-color)] flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-purple-500/10 text-purple-400 border border-purple-500/20">VKE</span>
            <h3 className="text-lg font-semibold text-[var(--text-primary)]">2. Kubernetes / VKE</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className={thCls}>No</th>
                  <th className={thCls}>Item</th>
                  <th className={thCls}>K8s Version</th>
                  <th className={thCls}>Cluster Spec</th>
                  <th className={thCls}>Node Pool</th>
                  <th className={thCls}>Instance Type</th>
                  <th className={thCls}>Node vCPU</th>
                  <th className={thCls}>Node RAM (GB)</th>
                  <th className={thCls}>Number Nodes</th>
                  <th className={thCls}>OS</th>
                  <th className={thCls}>System Disk (GB)</th>
                  <th className={thCls}>Disk Type</th>
                  <th className={thCls}>Data Disk (GB)</th>
                  <th className={thCls}>Disk Type</th>
                  <th className={thCls}>Region</th>
                  <th className={thCls}>Qty</th>
                  <th className={thCls}>Price/Hours (USD)</th>
                  <th className={thCls}>Price/month (USD)</th>
                  <th className={thCls}>Price/year (USD)</th>
                  <th className={thCls}>IDR Monthly</th>
                  <th className={thCls}>KURS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {vciResult.ecsNodeResults && vciResult.ecsNodeResults.length > 0 && vciResult.ecsNodeResults.map((n, idx) => (
                  <tr key={`node-${idx}`} className="hover:bg-white/[0.02] transition-colors">
                    <td className={tdCls}>{idx + 1}</td>
                    <td className={`${tdCls} font-mono text-indigo-400`}>VKE Node {n.instanceType}</td>
                    <td className={tdCls}>1.30</td>
                    <td className={tdCls}>Managed</td>
                    <td className={tdCls}>Managed Node Pool</td>
                    <td className={`${tdCls} font-mono`}>{n.instanceType}</td>
                    <td className={tdCls}>{n.vcpu}</td>
                    <td className={tdCls}>{n.memoryGB}</td>
                    <td className={tdCls}>1</td>
                    <td className={tdCls}>Linux</td>
                    <td className={tdCls}>100</td>
                    <td className={tdCls}>ESSD PL0</td>
                    <td className={tdCls}>0</td>
                    <td className={tdCls}>-</td>
                    <td className={tdCls}>{targetRegion}</td>
                    <td className={tdCls}>1</td>
                    <td className={tdRight}>${fmt(n.pricePerHour)}</td>
                    <td className={tdRight}>${fmt(n.pricePerMonth)}</td>
                    <td className={tdRight}>${fmt(n.pricePerMonth * 12)}</td>
                    <td className={`${tdRight} text-green-400`}>Rp {idr(n.pricePerMonth)}</td>
                    <td className={tdCls}>Rp {kursValue.toLocaleString()}</td>
                  </tr>
                ))}
                {vciResult.workloads.map((w, idx) => {
                  const nodeOffset = (vciResult.ecsNodeResults?.length ?? 0);
                  return (
                  <tr key={`vci-${idx}`} className="hover:bg-white/[0.02] transition-colors">
                    <td className={tdCls}>{nodeOffset + idx + 1}</td>
                    <td className={`${tdCls} font-mono text-purple-400`}>VCI {w.workload.name}</td>
                    <td className={tdCls}>1.30</td>
                    <td className={tdCls}>VCI Serverless</td>
                    <td className={tdCls}>-</td>
                    <td className={`${tdCls} font-mono`}>{w.workload.family}</td>
                    <td className={tdCls}>{w.workload.vcpu}</td>
                    <td className={tdCls}>{w.workload.memoryGB}</td>
                    <td className={tdCls}>{w.workload.replicas}</td>
                    <td className={tdCls}>Container</td>
                    <td className={tdCls}>-</td>
                    <td className={tdCls}>-</td>
                    <td className={tdCls}>-</td>
                    <td className={tdCls}>-</td>
                    <td className={tdCls}>{targetRegion}</td>
                    <td className={tdCls}>1</td>
                    <td className={tdRight}>${fmt(w.hourlyPerInstance)}</td>
                    <td className={tdRight}>${fmt(w.totalMonthly)}</td>
                    <td className={tdRight}>${fmt(w.totalMonthly * 12)}</td>
                    <td className={`${tdRight} text-green-400`}>Rp {idr(w.totalMonthly)}</td>
                    <td className={tdCls}>Rp {kursValue.toLocaleString()}</td>
                  </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[var(--border-color)] bg-white/[0.02]">
                  <td colSpan={15} className="px-2 py-3 font-semibold text-[var(--text-primary)] text-xs">VKE Total</td>
                  <td className="px-2 py-3 text-right font-semibold text-purple-400 text-xs">${fmt(vkeComputeMonthly)}</td>
                  <td className="px-2 py-3 text-right font-semibold text-green-400 text-xs">${fmt(vkeComputeMonthly * 12)}</td>
                  <td className="px-2 py-3 text-right font-semibold text-green-400 text-xs">Rp {idr(vkeComputeMonthly)}</td>
                  <td className="px-2 py-3"></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* === Section 3: Databases (RDS) === */}
      {rdsResult && rdsResult.instances.length > 0 && (
        <div className="bg-[var(--bg-card)] rounded-xl border border-amber-500/30 overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--border-color)] flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">RDS</span>
            <h3 className="text-lg font-semibold text-[var(--text-primary)]">3. Databases (MongoDB/RDS)</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className={thCls}>No</th>
                  <th className={thCls}>Item</th>
                  <th className={thCls}>Provider</th>
                  <th className={thCls}>Product Type</th>
                  <th className={thCls}>Zone Type</th>
                  <th className={thCls}>vCPU</th>
                  <th className={thCls}>RAM (GB)</th>
                  <th className={thCls}>Storage Space (GB)</th>
                  <th className={thCls}>Engine Type</th>
                  <th className={thCls}>Active-standby Nodes</th>
                  <th className={thCls}>Read-only Nodes</th>
                  <th className={thCls}>Storage Type</th>
                  <th className={thCls}>Region</th>
                  <th className={thCls}>Qty</th>
                  <th className={thCls}>Price/Hours (USD)</th>
                  <th className={thCls}>Price/month (USD)</th>
                  <th className={thCls}>Price/year (USD)</th>
                  <th className={thCls}>IDR Monthly</th>
                  <th className={thCls}>KURS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {rdsResult.instances.map((r, idx) => (
                  <tr key={idx} className="hover:bg-white/[0.02] transition-colors">
                    <td className={tdCls}>{idx + 1}</td>
                    <td className={`${tdCls} font-mono text-amber-400`}>{r.config.spec || "redis"}</td>
                    <td className={tdCls}>BytePlus</td>
                    <td className={tdCls}>{r.config.engine === "redis" ? "Cache" : "RDS"}</td>
                    <td className={tdCls}>Multi Zone</td>
                    <td className={tdCls}>{r.vcpu}</td>
                    <td className={tdCls}>{r.memoryGB}</td>
                    <td className={tdCls}>{r.config.storageGB}</td>
                    <td className={tdCls}>{r.config.engine}</td>
                    <td className={tdCls}>{r.config.nodeCount}</td>
                    <td className={tdCls}>-</td>
                    <td className={tdCls}>{r.config.engine === "redis" ? "Included" : "ESSD PL1"}</td>
                    <td className={tdCls}>{targetRegion}</td>
                    <td className={tdCls}>{r.config.nodeCount}</td>
                    <td className={tdRight}>{r.config.billingMode === "payg" ? `$${fmt(r.nodeMonthly / 720)}` : "-"}</td>
                    <td className={tdRight}>${fmt(r.totalMonthly)}</td>
                    <td className={tdRight}>${fmt(r.totalYearly)}</td>
                    <td className={`${tdRight} text-green-400`}>Rp {idr(r.totalMonthly)}</td>
                    <td className={tdCls}>Rp {kursValue.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[var(--border-color)] bg-white/[0.02]">
                  <td colSpan={14} className="px-2 py-3 font-semibold text-[var(--text-primary)] text-xs">RDS Total</td>
                  <td className="px-2 py-3 text-right font-semibold text-amber-400 text-xs">${fmt(rdsMonthly)}</td>
                  <td className="px-2 py-3 text-right font-semibold text-green-400 text-xs">${fmt(rdsMonthly * 12)}</td>
                  <td className="px-2 py-3 text-right font-semibold text-green-400 text-xs">Rp {idr(rdsMonthly)}</td>
                  <td className="px-2 py-3"></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* === Section 4: Others (Infrastructure outside ECS, VKE, RDS) === */}
      <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border-color)] flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">OTHERS</span>
          <h3 className="text-lg font-semibold text-[var(--text-primary)]">4. Others (Infrastructure Services)</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th className={thCls}>No</th>
                <th className={thCls}>Item</th>
                <th className={thCls}>Provider</th>
                <th className={thCls}>Description</th>
                <th className={thCls}>Qty</th>
                <th className={thCls}>Type</th>
                <th className={thCls}>Price</th>
                <th className={thCls}>Price/month (USD)</th>
                <th className={thCls}>IDR Monthly</th>
                <th className={thCls}>KURS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {(() => {
                const rows: React.ReactNode[] = [];
                let no = 1;
                // ECS EIP
                if (ecsEipMonthly > 0) rows.push(
                  <tr key="ecs-eip" className="hover:bg-white/[0.02] transition-colors">
                    <td className={tdCls}>{no++}</td>
                    <td className={`${tdCls} font-mono`}>EIP</td>
                    <td className={tdCls}>BytePlus</td>
                    <td className={tdCls}>Elastic IP for ECS</td>
                    <td className={tdCls}>1</td>
                    <td className={tdCls}>PAYG</td>
                    <td className={tdCls}>-</td>
                    <td className={tdRight}>${fmt(ecsEipMonthly)}</td>
                    <td className={`${tdRight} text-green-400`}>Rp {idr(ecsEipMonthly)}</td>
                    <td className={tdCls}>Rp {kursValue.toLocaleString()}</td>
                  </tr>
                );
                // ECS Snapshot
                if (ecsSnapshotMonthly > 0) rows.push(
                  <tr key="ecs-snapshot" className="hover:bg-white/[0.02] transition-colors">
                    <td className={tdCls}>{no++}</td>
                    <td className={`${tdCls} font-mono`}>Snapshot</td>
                    <td className={tdCls}>BytePlus</td>
                    <td className={tdCls}>ECS disk snapshot ($0.017/GiB/mo)</td>
                    <td className={tdCls}>1</td>
                    <td className={tdCls}>PAYG</td>
                    <td className={tdCls}>$0.0000236/GiB/hr</td>
                    <td className={tdRight}>${fmt(ecsSnapshotMonthly)}</td>
                    <td className={`${tdRight} text-green-400`}>Rp {idr(ecsSnapshotMonthly)}</td>
                    <td className={tdCls}>Rp {kursValue.toLocaleString()}</td>
                  </tr>
                );
                // VKE Infrastructure addons
                vkeInfraItems.forEach((item, idx) => {
                  rows.push(
                    <tr key={`vke-infra-${idx}`} className="hover:bg-white/[0.02] transition-colors">
                      <td className={tdCls}>{no++}</td>
                      <td className={`${tdCls} font-mono`}>{item.name}</td>
                      <td className={tdCls}>BytePlus</td>
                      <td className={tdCls}>{item.desc}</td>
                      <td className={tdCls}>1</td>
                      <td className={tdCls}>{item.type}</td>
                      <td className={tdCls}>{item.price}</td>
                      <td className={tdRight}>${fmt(item.monthly)}</td>
                      <td className={`${tdRight} text-green-400`}>Rp {idr(item.monthly)}</td>
                      <td className={tdCls}>Rp {kursValue.toLocaleString()}</td>
                    </tr>
                  );
                });
                // Standalone infrastructure services (NAT Gateway, VPN, NLB, CLB, ALB)
                infraServiceItems.forEach((item, idx) => {
                  rows.push(
                    <tr key={`infra-svc-${idx}`} className="hover:bg-white/[0.02] transition-colors">
                      <td className={tdCls}>{no++}</td>
                      <td className={`${tdCls} font-mono`}>{item.name}</td>
                      <td className={tdCls}>BytePlus</td>
                      <td className={tdCls}>{item.desc}</td>
                      <td className={tdCls}>1</td>
                      <td className={tdCls}>PAYG</td>
                      <td className={tdCls}>-</td>
                      <td className={tdRight}>${fmt(item.monthly)}</td>
                      <td className={`${tdRight} text-green-400`}>Rp {idr(item.monthly)}</td>
                      <td className={tdCls}>Rp {kursValue.toLocaleString()}</td>
                    </tr>
                  );
                });
                // Standalone addon selections (EBS, FileNAS, TOS, NAT, VPN, LB)
                addonItems.forEach((item, idx) => {
                  rows.push(
                    <tr key={`addon-${idx}`} className="hover:bg-white/[0.02] transition-colors">
                      <td className={tdCls}>{no++}</td>
                      <td className={`${tdCls} font-mono`}>{item.name}</td>
                      <td className={tdCls}>BytePlus</td>
                      <td className={tdCls}>{item.usage}</td>
                      <td className={tdCls}>1</td>
                      <td className={tdCls}>{item.billingMode}</td>
                      <td className={tdCls}>{item.unitPrice}</td>
                      <td className={tdRight}>${fmt(item.monthly)}</td>
                      <td className={`${tdRight} text-green-400`}>Rp {idr(item.monthly)}</td>
                      <td className={tdCls}>Rp {kursValue.toLocaleString()}</td>
                    </tr>
                  );
                });
                if (rows.length === 0) rows.push(
                  <tr key="empty">
                    <td colSpan={10} className="px-2 py-8 text-center text-xs text-[var(--text-secondary)]">
                      No additional infrastructure services. This section is reserved for services outside ECS, VKE, and RDS (e.g. EIP, Snapshot, KMS, VPN).
                    </td>
                  </tr>
                );
                return rows;
              })()}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[var(--border-color)] bg-white/[0.02]">
                <td colSpan={7} className="px-2 py-3 font-semibold text-[var(--text-primary)] text-xs">Others Total</td>
                <td className="px-2 py-3 text-right font-semibold text-cyan-400 text-xs">${fmt(othersMonthly)}</td>
                <td className="px-2 py-3 text-right font-semibold text-green-400 text-xs">Rp {idr(othersMonthly)}</td>
                <td className="px-2 py-3"></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* === Summary Section === */}
      <div className="bg-[var(--bg-card)] rounded-xl border border-green-500/30 overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border-color)]">
          <h3 className="text-lg font-semibold text-[var(--text-primary)]">Summary</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th className={thCls}>Category</th>
                <th className={thCls}>Monthly (USD)</th>
                <th className={thCls}>Yearly (USD)</th>
                <th className={thCls}>Monthly PAYG (IDR)</th>
                <th className={thCls}>Monthly Subs (IDR)</th>
                <th className={thCls}>Yearly (IDR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              <tr className="hover:bg-white/[0.02] transition-colors">
                <td className={`${tdCls} font-medium text-[var(--text-primary)]`}>Compute (ECS)</td>
                <td className={tdRight}>${fmt(ecsMonthly)}</td>
                <td className={tdRight}>${fmt(ecsMonthly * 12)}</td>
                <td className={`${tdRight} text-green-400`}>{idr(ecsMonthly)}</td>
                <td className={tdRight}>-</td>
                <td className={`${tdRight} text-green-400`}>{idr(ecsMonthly * 12)}</td>
              </tr>
              {vciResult && (
                <tr className="hover:bg-white/[0.02] transition-colors">
                  <td className={`${tdCls} font-medium text-[var(--text-primary)]`}>Kubernetes / Microservices</td>
                  <td className={tdRight}>${fmt(vkeComputeMonthly)}</td>
                  <td className={tdRight}>${fmt(vkeComputeMonthly * 12)}</td>
                  <td className={`${tdRight} text-green-400`}>{idr(vkeComputeMonthly)}</td>
                  <td className={tdRight}>-</td>
                  <td className={`${tdRight} text-green-400`}>{idr(vkeComputeMonthly * 12)}</td>
                </tr>
              )}
              {rdsResult && rdsResult.instances.length > 0 && (
                <tr className="hover:bg-white/[0.02] transition-colors">
                  <td className={`${tdCls} font-medium text-[var(--text-primary)]`}>Databases</td>
                  <td className={tdRight}>${fmt(rdsMonthly)}</td>
                  <td className={tdRight}>${fmt(rdsMonthly * 12)}</td>
                  <td className={`${tdRight} text-green-400`}>{idr(rdsMonthly)}</td>
                  <td className={tdRight}>-</td>
                  <td className={`${tdRight} text-green-400`}>{idr(rdsMonthly * 12)}</td>
                </tr>
              )}
              {othersMonthly > 0 && (
                <tr className="hover:bg-white/[0.02] transition-colors">
                  <td className={`${tdCls} font-medium text-[var(--text-primary)]`}>Others</td>
                  <td className={tdRight}>${fmt(othersMonthly)}</td>
                  <td className={tdRight}>${fmt(othersMonthly * 12)}</td>
                  <td className={`${tdRight} text-green-400`}>{idr(othersMonthly)}</td>
                  <td className={tdRight}>-</td>
                  <td className={`${tdRight} text-green-400`}>{idr(othersMonthly * 12)}</td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[var(--border-color)] bg-gradient-to-r from-green-500/10 to-emerald-500/10">
                <td className="px-4 py-4 font-bold text-[var(--text-primary)] text-sm">Grand Total</td>
                <td className="px-4 py-4 text-right font-bold text-green-400 text-lg">${fmt(grandTotalMonthly)}</td>
                <td className="px-4 py-4 text-right font-bold text-green-400 text-lg">${fmt(grandTotalMonthly * 12)}</td>
                <td className="px-4 py-4 text-right font-bold text-green-400 text-lg">{idr(grandTotalMonthly)}</td>
                <td className="px-4 py-4 text-right font-bold text-green-400 text-lg">-</td>
                <td className="px-4 py-4 text-right font-bold text-green-400 text-lg">{idr(grandTotalMonthly * 12)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="px-6 py-4 border-t border-[var(--border-color)] flex items-center justify-between">
          <div className="flex gap-6">
            <div>
              <p className="text-[10px] text-[var(--text-secondary)]">Grand Total Monthly (USD)</p>
              <p className="text-lg font-bold text-green-400">${fmt(grandTotalMonthly)}</p>
            </div>
            <div>
              <p className="text-[10px] text-[var(--text-secondary)]">Grand Total Yearly (USD)</p>
              <p className="text-lg font-bold text-green-400">${fmt(grandTotalMonthly * 12)}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[10px] text-[var(--text-secondary)]">KURS</p>
            <p className="text-sm font-bold text-indigo-400">{kursValue.toLocaleString()} IDR/USD</p>
          </div>
        </div>
      </div>
      </>
      )}
    </div>
  );
}
