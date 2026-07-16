"use client";

import { useState } from "react";
import { TCOResult as TCOResultType, VCIResult, RDSResult } from "@/lib/types";
import { volumePricing } from "@/lib/additional-pricing";
import { exportBOMToExcel } from "@/lib/excel-export";

interface Props {
  result: TCOResultType;
  vciResult?: VCIResult | null;
  rdsResult?: RDSResult | null;
  kurs?: number;
}

export default function ByteplusBOM({ result, vciResult, rdsResult, kurs }: Props) {
  const { comparisons, targetRegion } = result;

  // Editable KURS state
  const [kursInput, setKursInput] = useState<string>((kurs ?? 17000).toString());
  const [kursError, setKursError] = useState<string>("");
  const [isExporting, setIsExporting] = useState(false);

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
  const ecsMonthly = result.totalByteplusMonthly;
  const vkeMonthly = vciResult?.totalMonthly ?? 0;
  const rdsMonthly = rdsResult?.totalMonthly ?? 0;
  const othersMonthly = vciResult?.totalInfraMonthly ?? 0;
  const grandTotalMonthly = ecsMonthly + vkeMonthly + rdsMonthly;

  const fmt = (n: number) => n.toFixed(2);
  const idr = (n: number) => fmt(n * kursValue);

  // Build CSV export (template format)
  const exportCSV = () => {
    const rows: string[][] = [];

    // ECS Section
    rows.push(["=== Elastic Compute Services ==="]);
    rows.push(["No", "Item", "Provider", "vCPU", "RAM (GB)", "System Disk (GB)", "IOPS", "Disk Type", "Data Disk (GB)", "IOPS", "Disk Type", "OS/Engine", "Region", "Qty", "Price/Hours (USD)", "Price/month (USD)", "Price/year (USD)", "IDR Monthly", "KURS"]);
    let no = 1;
    comparisons.forEach((c) => {
      const inst = c.matchedByteplus;
      rows.push([
        String(no++), inst.instanceType, "BytePlus",
        String(inst.vcpu), String(inst.memoryGB),
        String(c.instanceAddOn.systemDiskSizeGB), "-", c.instanceAddOn.systemDiskType,
        String(c.instanceAddOn.dataDiskSizeGB || 0), "-", c.instanceAddOn.dataDiskType,
        c.instanceAddOn.osType, targetRegion, "1",
        fmt(inst.pricePerHour), fmt(inst.pricePerMonth), fmt(inst.pricePerMonth * 12),
        idr(inst.pricePerMonth), String(kursValue)
      ]);
    });
    rows.push(["", "", "", "", "", "", "", "", "", "", "", "", "", "Total", "", fmt(ecsMonthly), fmt(ecsMonthly * 12), idr(ecsMonthly), ""]);
    rows.push([]);

    // Kubernetes/VKE Section
    rows.push(["=== Kubernetes / VKE ==="]);
    rows.push(["No", "Item", "K8s Version", "Cluster Spec", "Node Pool", "Instance Type", "Node vCPU", "Node RAM (GB)", "Number Nodes", "OS", "System Disk (GB)", "Disk Type", "Data Disk (GB)", "Disk Type", "Region", "Qty", "Price/Hours (USD)", "Price/month (USD)", "Price/year (USD)", "IDR Monthly", "KURS"]);
    no = 1;
    if (vciResult) {
      if (vciResult.ecsNodeResults && vciResult.ecsNodeResults.length > 0) {
        vciResult.ecsNodeResults.forEach((n) => {
          rows.push([
            String(no++), `VKE Node ${n.instanceType}`, "1.30", "Managed", "Managed Node Pool",
            n.instanceType, String(n.vcpu), String(n.memoryGB), "1", "Linux", "100", "ESSD PL0", "0", "-", targetRegion, "1",
            fmt(n.pricePerHour), fmt(n.pricePerMonth), fmt(n.pricePerMonth * 12),
            idr(n.pricePerMonth), String(kursValue)
          ]);
        });
      }
      vciResult.workloads.forEach((w) => {
        rows.push([
          String(no++), `VCI ${w.workload.name}`, "1.30", "VCI Serverless", "-",
          w.workload.family, String(w.workload.vcpu), String(w.workload.memoryGB), String(w.workload.replicas), "Container", "-", "-", "-", "-", targetRegion, "1",
          fmt(w.hourlyPerInstance), fmt(w.totalMonthly), fmt(w.totalMonthly * 12),
          idr(w.totalMonthly), String(kursValue)
        ]);
      });
    }
    rows.push(["", "", "", "", "", "", "", "", "", "", "", "", "", "", "Total", "", fmt(vkeMonthly), fmt(vkeMonthly * 12), idr(vkeMonthly), ""]);
    rows.push([]);

    // Database/RDS Section
    rows.push(["=== Databases (RDS) ==="]);
    rows.push(["No", "Item", "Provider", "Product Type", "Zone Type", "vCPU", "RAM (GB)", "Storage (GB)", "Engine Type", "Nodes", "Read-only", "Storage Type", "Region", "Qty", "Price/Hours (USD)", "Price/month (USD)", "Price/year (USD)", "IDR Monthly", "KURS"]);
    no = 1;
    if (rdsResult) {
      rdsResult.instances.forEach((r) => {
        rows.push([
          String(no++), r.config.spec || "redis", "BytePlus",
          r.config.engine === "redis" ? "Cache" : "RDS", "Multi Zone",
          String(r.vcpu), String(r.memoryGB), String(r.config.storageGB),
          r.config.engine, String(r.config.nodeCount), "-",
          r.config.engine === "redis" ? "Included" : "ESSD PL1",
          targetRegion, String(r.config.nodeCount),
          r.config.billingMode === "payg" ? fmt(r.nodeMonthly / 720) : "-",
          fmt(r.totalMonthly), fmt(r.totalYearly),
          idr(r.totalMonthly), String(kursValue)
        ]);
      });
    }
    rows.push(["", "", "", "", "", "", "", "", "", "", "", "", "", "Total", "", fmt(rdsMonthly), fmt(rdsMonthly * 12), idr(rdsMonthly), ""]);
    rows.push([]);

    // Others (Infrastructure services)
    rows.push(["=== Others (Infrastructure) ==="]);
    rows.push(["No", "Item", "Provider", "Description", "Qty", "Type", "Price", "Price/month (USD)", "IDR Monthly", "KURS"]);
    no = 1;
    if (vciResult) {
      // VKE Cluster
      rows.push([String(no++), "VKE Cluster Mgmt", "BytePlus", "Control plane", "1", "PAYG", `$${(vciResult.vkeClusterMonthly/720).toFixed(4)}/hr`, fmt(vciResult.vkeClusterMonthly), idr(vciResult.vkeClusterMonthly), String(kursValue)]);
      // NAT Gateway
      if (vciResult.natGatewayMonthly > 0) rows.push([String(no++), "NAT Gateway", "BytePlus", "Pay-by-CU", "1", "PAYG", "-", fmt(vciResult.natGatewayMonthly), idr(vciResult.natGatewayMonthly), String(kursValue)]);
      // CLB
      if (vciResult.clbMonthly > 0) rows.push([String(no++), "CLB", "BytePlus", vciResult.infraConfig.clbSpec, "1", "PAYG", "-", fmt(vciResult.clbMonthly), idr(vciResult.clbMonthly), String(kursValue)]);
      // EIP
      if (vciResult.eipMonthly > 0) {
        const eipDesc = vciResult.infraConfig.eipBillingMode === "traffic"
          ? `PAYG ${vciResult.infraConfig.eipEgressGB}GB egress`
          : `Subs ${vciResult.infraConfig.eipBandwidthMbps} Mbps`;
        const eipType = vciResult.infraConfig.eipBillingMode === "traffic" ? "PAYG" : "Subscription";
        rows.push([String(no++), "EIP", "BytePlus", eipDesc, "1", eipType, "-", fmt(vciResult.eipMonthly), idr(vciResult.eipMonthly), String(kursValue)]);
      }
      // Container Registry
      if (vciResult.containerRegistryMonthly > 0) rows.push([String(no++), "Container Registry", "BytePlus", "CR Enterprise", "1", "PAYG", "-", fmt(vciResult.containerRegistryMonthly), idr(vciResult.containerRegistryMonthly), String(kursValue)]);
      // EBS
      if (vciResult.ebsMonthly > 0) rows.push([String(no++), "EBS", "BytePlus", `${vciResult.infraConfig.ebsType} ${vciResult.infraConfig.ebsSizeGB}GB`, "1", "Subs", "-", fmt(vciResult.ebsMonthly), idr(vciResult.ebsMonthly), String(kursValue)]);
      // TLS
      if (vciResult.tlsMonthly > 0) rows.push([String(no++), "TLS", "BytePlus", "Log service", "1", "PAYG", "-", fmt(vciResult.tlsMonthly), idr(vciResult.tlsMonthly), String(kursValue)]);
      // NAS
      if (vciResult.nasMonthly > 0) rows.push([String(no++), "FileNAS", "BytePlus", `${vciResult.infraConfig.nasSizeGiB} GiB`, "1", "PAYG", "-", fmt(vciResult.nasMonthly), idr(vciResult.nasMonthly), String(kursValue)]);
      // VMP
      if (vciResult.vmpMonthly > 0) rows.push([String(no++), "VMP", "BytePlus", "Monitoring", "1", "PAYG", "-", fmt(vciResult.vmpMonthly), idr(vciResult.vmpMonthly), String(kursValue)]);
    }
    rows.push(["", "", "", "", "", "", "Total", fmt(othersMonthly), idr(othersMonthly), ""]);
    rows.push([]);

    // Grand Total
    rows.push(["=== GRAND TOTAL ==="]);
    const grandMonthly = ecsMonthly + vkeMonthly + rdsMonthly;
    rows.push(["Grand Total Monthly (USD)", fmt(grandMonthly)]);
    rows.push(["Grand Total Monthly (IDR)", idr(grandMonthly)]);
    rows.push(["Grand Total Yearly (USD)", fmt(grandMonthly * 12)]);
    rows.push(["Grand Total Yearly (IDR)", idr(grandMonthly * 12)]);
    rows.push(["KURS", String(kursValue)]);

    const csv = rows.map((r) => r.map((c) => `"${c}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `byteplus-bom-template-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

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

  const thCls = "px-2 py-2 text-left text-[10px] font-medium text-[var(--text-secondary)] uppercase tracking-wider whitespace-nowrap border-b border-[var(--border-color)]";
  const tdCls = "px-2 py-2 text-[10px] text-[var(--text-secondary)] whitespace-nowrap";
  const tdRight = "px-2 py-2 text-[10px] text-right text-[var(--text-secondary)] whitespace-nowrap";

  return (
    <div className="space-y-6">
      {/* Header + Export */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="text-lg font-bold text-white">Bill of Materials - Byteplus Cloud</h2>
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
                className={`w-24 bg-[var(--bg-primary)] border rounded px-2 py-1 text-xs text-white text-right font-mono focus:outline-none focus:ring-2 transition-colors ${kursError ? "border-red-500/50 focus:ring-red-500/30" : "border-[var(--border-color)] focus:ring-indigo-500/50"}`}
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

          {/* Export CSV Button */}
          <button
            onClick={exportCSV}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-green-600/20 text-green-400 border border-green-500/30 hover:bg-green-600/30 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
            Export CSV
          </button>
        </div>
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

      {/* === Section 1: Elastic Compute Services (ECS) === */}
      <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border-color)] flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">ECS</span>
          <h3 className="text-lg font-semibold text-white">1. Elastic Compute Services</h3>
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
                <td colSpan={14} className="px-2 py-3 font-semibold text-white text-xs">ECS Total</td>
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
            <h3 className="text-lg font-semibold text-white">2. Kubernetes / VKE</h3>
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
                  <td colSpan={15} className="px-2 py-3 font-semibold text-white text-xs">VKE Total</td>
                  <td className="px-2 py-3 text-right font-semibold text-purple-400 text-xs">${fmt(vkeMonthly)}</td>
                  <td className="px-2 py-3 text-right font-semibold text-green-400 text-xs">${fmt(vkeMonthly * 12)}</td>
                  <td className="px-2 py-3 text-right font-semibold text-green-400 text-xs">Rp {idr(vkeMonthly)}</td>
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
            <h3 className="text-lg font-semibold text-white">3. Databases (MongoDB/RDS)</h3>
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
                  <td colSpan={14} className="px-2 py-3 font-semibold text-white text-xs">RDS Total</td>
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

      {/* === Section 4: Others (Infrastructure) === */}
      {vciResult && (
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--border-color)] flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">INFRA</span>
            <h3 className="text-lg font-semibold text-white">4. Others (Infrastructure Services)</h3>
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
                  rows.push(
                    <tr key="vke-cluster" className="hover:bg-white/[0.02] transition-colors">
                      <td className={tdCls}>{no++}</td>
                      <td className={`${tdCls} font-mono text-purple-400`}>VKE Cluster Mgmt</td>
                      <td className={tdCls}>BytePlus</td>
                      <td className={tdCls}>Control plane</td>
                      <td className={tdCls}>1</td>
                      <td className={tdCls}>PAYG</td>
                      <td className={tdCls}>${(vciResult.vkeClusterMonthly / 720).toFixed(4)}/hr</td>
                      <td className={tdRight}>${fmt(vciResult.vkeClusterMonthly)}</td>
                      <td className={`${tdRight} text-green-400`}>Rp {idr(vciResult.vkeClusterMonthly)}</td>
                      <td className={tdCls}>Rp {kursValue.toLocaleString()}</td>
                    </tr>
                  );
                  if (vciResult.natGatewayMonthly > 0) rows.push(
                    <tr key="nat" className="hover:bg-white/[0.02] transition-colors">
                      <td className={tdCls}>{no++}</td>
                      <td className={`${tdCls} font-mono`}>NAT Gateway</td>
                      <td className={tdCls}>BytePlus</td>
                      <td className={tdCls}>Pay-by-CU</td>
                      <td className={tdCls}>1</td>
                      <td className={tdCls}>PAYG</td>
                      <td className={tdCls}>-</td>
                      <td className={tdRight}>${fmt(vciResult.natGatewayMonthly)}</td>
                      <td className={`${tdRight} text-green-400`}>Rp {idr(vciResult.natGatewayMonthly)}</td>
                      <td className={tdCls}>Rp {kursValue.toLocaleString()}</td>
                    </tr>
                  );
                  if (vciResult.clbMonthly > 0) rows.push(
                    <tr key="clb" className="hover:bg-white/[0.02] transition-colors">
                      <td className={tdCls}>{no++}</td>
                      <td className={`${tdCls} font-mono`}>CLB</td>
                      <td className={tdCls}>BytePlus</td>
                      <td className={tdCls}>{vciResult.infraConfig.clbSpec}</td>
                      <td className={tdCls}>1</td>
                      <td className={tdCls}>PAYG</td>
                      <td className={tdCls}>-</td>
                      <td className={tdRight}>${fmt(vciResult.clbMonthly)}</td>
                      <td className={`${tdRight} text-green-400`}>Rp {idr(vciResult.clbMonthly)}</td>
                      <td className={tdCls}>Rp {kursValue.toLocaleString()}</td>
                    </tr>
                  );
                  if (vciResult.eipMonthly > 0) rows.push(
                    <tr key="eip" className="hover:bg-white/[0.02] transition-colors">
                      <td className={tdCls}>{no++}</td>
                      <td className={`${tdCls} font-mono`}>EIP</td>
                      <td className={tdCls}>BytePlus</td>
                      <td className={tdCls}>{vciResult.infraConfig.eipBillingMode === "traffic" ? `${vciResult.infraConfig.eipEgressGB} GB egress` : `${vciResult.infraConfig.eipBandwidthMbps} Mbps`}</td>
                      <td className={tdCls}>1</td>
                      <td className={tdCls}>PAYG</td>
                      <td className={tdCls}>-</td>
                      <td className={tdRight}>${fmt(vciResult.eipMonthly)}</td>
                      <td className={`${tdRight} text-green-400`}>Rp {idr(vciResult.eipMonthly)}</td>
                      <td className={tdCls}>Rp {kursValue.toLocaleString()}</td>
                    </tr>
                  );
                  if (vciResult.containerRegistryMonthly > 0) rows.push(
                    <tr key="cr" className="hover:bg-white/[0.02] transition-colors">
                      <td className={tdCls}>{no++}</td>
                      <td className={`${tdCls} font-mono`}>Container Registry</td>
                      <td className={tdCls}>BytePlus</td>
                      <td className={tdCls}>CR Enterprise</td>
                      <td className={tdCls}>1</td>
                      <td className={tdCls}>PAYG</td>
                      <td className={tdCls}>-</td>
                      <td className={tdRight}>${fmt(vciResult.containerRegistryMonthly)}</td>
                      <td className={`${tdRight} text-green-400`}>Rp {idr(vciResult.containerRegistryMonthly)}</td>
                      <td className={tdCls}>Rp {kursValue.toLocaleString()}</td>
                    </tr>
                  );
                  if (vciResult.ebsMonthly > 0) rows.push(
                    <tr key="ebs" className="hover:bg-white/[0.02] transition-colors">
                      <td className={tdCls}>{no++}</td>
                      <td className={`${tdCls} font-mono`}>EBS</td>
                      <td className={tdCls}>BytePlus</td>
                      <td className={tdCls}>{vciResult.infraConfig.ebsType} {vciResult.infraConfig.ebsSizeGB}GB</td>
                      <td className={tdCls}>1</td>
                      <td className={tdCls}>Subs</td>
                      <td className={tdCls}>-</td>
                      <td className={tdRight}>${fmt(vciResult.ebsMonthly)}</td>
                      <td className={`${tdRight} text-green-400`}>Rp {idr(vciResult.ebsMonthly)}</td>
                      <td className={tdCls}>Rp {kursValue.toLocaleString()}</td>
                    </tr>
                  );
                  if (vciResult.tlsMonthly > 0) rows.push(
                    <tr key="tls" className="hover:bg-white/[0.02] transition-colors">
                      <td className={tdCls}>{no++}</td>
                      <td className={`${tdCls} font-mono`}>TLS</td>
                      <td className={tdCls}>BytePlus</td>
                      <td className={tdCls}>Log service</td>
                      <td className={tdCls}>1</td>
                      <td className={tdCls}>PAYG</td>
                      <td className={tdCls}>-</td>
                      <td className={tdRight}>${fmt(vciResult.tlsMonthly)}</td>
                      <td className={`${tdRight} text-green-400`}>Rp {idr(vciResult.tlsMonthly)}</td>
                      <td className={tdCls}>Rp {kursValue.toLocaleString()}</td>
                    </tr>
                  );
                  if (vciResult.nasMonthly > 0) rows.push(
                    <tr key="nas" className="hover:bg-white/[0.02] transition-colors">
                      <td className={tdCls}>{no++}</td>
                      <td className={`${tdCls} font-mono`}>FileNAS</td>
                      <td className={tdCls}>BytePlus</td>
                      <td className={tdCls}>{vciResult.infraConfig.nasSizeGiB} GiB</td>
                      <td className={tdCls}>1</td>
                      <td className={tdCls}>PAYG</td>
                      <td className={tdCls}>-</td>
                      <td className={tdRight}>${fmt(vciResult.nasMonthly)}</td>
                      <td className={`${tdRight} text-green-400`}>Rp {idr(vciResult.nasMonthly)}</td>
                      <td className={tdCls}>Rp {kursValue.toLocaleString()}</td>
                    </tr>
                  );
                  if (vciResult.vmpMonthly > 0) rows.push(
                    <tr key="vmp" className="hover:bg-white/[0.02] transition-colors">
                      <td className={tdCls}>{no++}</td>
                      <td className={`${tdCls} font-mono`}>VMP</td>
                      <td className={tdCls}>BytePlus</td>
                      <td className={tdCls}>Monitoring</td>
                      <td className={tdCls}>1</td>
                      <td className={tdCls}>PAYG</td>
                      <td className={tdCls}>-</td>
                      <td className={tdRight}>${fmt(vciResult.vmpMonthly)}</td>
                      <td className={`${tdRight} text-green-400`}>Rp {idr(vciResult.vmpMonthly)}</td>
                      <td className={tdCls}>Rp {kursValue.toLocaleString()}</td>
                    </tr>
                  );
                  return rows;
                })()}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[var(--border-color)] bg-white/[0.02]">
                  <td colSpan={7} className="px-2 py-3 font-semibold text-white text-xs">Others Total</td>
                  <td className="px-2 py-3 text-right font-semibold text-cyan-400 text-xs">${fmt(othersMonthly)}</td>
                  <td className="px-2 py-3 text-right font-semibold text-green-400 text-xs">Rp {idr(othersMonthly)}</td>
                  <td className="px-2 py-3"></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* === Summary Section === */}
      <div className="bg-[var(--bg-card)] rounded-xl border border-green-500/30 overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border-color)]">
          <h3 className="text-lg font-semibold text-white">Summary</h3>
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
                <td className={`${tdCls} font-medium text-white`}>Compute (ECS)</td>
                <td className={tdRight}>${fmt(ecsMonthly)}</td>
                <td className={tdRight}>${fmt(ecsMonthly * 12)}</td>
                <td className={`${tdRight} text-green-400`}>{idr(ecsMonthly)}</td>
                <td className={tdRight}>-</td>
                <td className={`${tdRight} text-green-400`}>{idr(ecsMonthly * 12)}</td>
              </tr>
              {vciResult && (
                <tr className="hover:bg-white/[0.02] transition-colors">
                  <td className={`${tdCls} font-medium text-white`}>Kubernetes / Microservices</td>
                  <td className={tdRight}>${fmt(vkeMonthly)}</td>
                  <td className={tdRight}>${fmt(vkeMonthly * 12)}</td>
                  <td className={`${tdRight} text-green-400`}>{idr(vkeMonthly)}</td>
                  <td className={tdRight}>-</td>
                  <td className={`${tdRight} text-green-400`}>{idr(vkeMonthly * 12)}</td>
                </tr>
              )}
              {rdsResult && rdsResult.instances.length > 0 && (
                <tr className="hover:bg-white/[0.02] transition-colors">
                  <td className={`${tdCls} font-medium text-white`}>Databases</td>
                  <td className={tdRight}>${fmt(rdsMonthly)}</td>
                  <td className={tdRight}>${fmt(rdsMonthly * 12)}</td>
                  <td className={`${tdRight} text-green-400`}>{idr(rdsMonthly)}</td>
                  <td className={tdRight}>-</td>
                  <td className={`${tdRight} text-green-400`}>{idr(rdsMonthly * 12)}</td>
                </tr>
              )}
              {vciResult && (
                <tr className="hover:bg-white/[0.02] transition-colors">
                  <td className={`${tdCls} font-medium text-white`}>Others</td>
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
                <td className="px-4 py-4 font-bold text-white text-sm">Grand Total</td>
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
    </div>
  );
}
