"use client";

import { TCOResult as TCOResultType } from "@/lib/types";
import { volumePricing, osPricing, tosPricing } from "@/lib/additional-pricing";

interface Props {
  result: TCOResultType;
}

export default function ByteplusBOM({ result }: Props) {
  const { comparisons, tosConfig, tosMonthlyCost, targetRegion } = result;

  // Build CSV export
  const exportCSV = () => {
    const header = ["Instance Type", "vCPU", "RAM (GB)", "OS", "System Disk", "Data Disk", "Compute ($/mo)", "Add-ons ($/mo)", "Total ($/mo)"];
    const rows = comparisons.map((c) => {
      const a = c.instanceAddOn;
      const sysSize = a.systemDiskSizeGB >= 1024 ? `${(a.systemDiskSizeGB / 1024).toFixed(1)}TB` : `${a.systemDiskSizeGB}GB`;
      const sysLabel = volumePricing.find(v => v.type === a.systemDiskType)?.label || a.systemDiskType;
      const dataStr = a.dataDiskCount > 0 && a.dataDiskSizeGB > 0
        ? `${a.dataDiskCount}x ${volumePricing.find(v => v.type === a.dataDiskType)?.label || a.dataDiskType} ${a.dataDiskSizeGB >= 1024 ? `${(a.dataDiskSizeGB / 1024).toFixed(1)}TB` : `${a.dataDiskSizeGB}GB`}`
        : "-";
      const bpTotal = c.matchedByteplus.pricePerMonth + c.addOnCosts.totalAddOnsMonthly;
      return [
        c.matchedByteplus.instanceType,
        String(c.matchedByteplus.vcpu),
        String(c.matchedByteplus.memoryGB),
        a.osType || "Linux",
        `${sysLabel} ${sysSize}`,
        dataStr,
        c.matchedByteplus.pricePerMonth.toFixed(2),
        c.addOnCosts.totalAddOnsMonthly.toFixed(2),
        bpTotal.toFixed(2),
      ];
    });
    rows.push([]);
    rows.push(["", "", "", "", "", "", "", "Grand Total (Monthly)", result.totalByteplusMonthly.toFixed(2)]);
    rows.push(["", "", "", "", "", "", "", "Grand Total (Yearly)", (result.totalByteplusMonthly * 12).toFixed(2)]);
    const csv = [header, ...rows].map((r) => r.map((c) => `"${c}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `byteplus-bom-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header + Export */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-white">Bill of Materials - Byteplus Cloud</h2>
          <p className="text-xs text-[var(--text-secondary)]">Region: {targetRegion} | {comparisons.length} resource(s)</p>
        </div>
        <button
          onClick={exportCSV}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-green-600/20 text-green-400 border border-green-500/30 hover:bg-green-600/30 transition-colors"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
          Export CSV
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] p-5">
          <p className="text-xs text-[var(--text-secondary)] mb-1">Total Resources</p>
          <p className="text-2xl font-bold text-white">{comparisons.length}</p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">instance(s)</p>
        </div>
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] p-5">
          <p className="text-xs text-[var(--text-secondary)] mb-1">Compute Monthly</p>
          <p className="text-2xl font-bold text-indigo-400">${result.totalByteplusComputeMonthly.toFixed(2)}</p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">ECS + add-ons</p>
        </div>
        <div className="bg-[var(--bg-card)] rounded-xl border border-green-500/30 p-5">
          <p className="text-xs text-[var(--text-secondary)] mb-1">Grand Total (Monthly)</p>
          <p className="text-2xl font-bold text-green-400">${result.totalByteplusMonthly.toFixed(2)}</p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Compute ${result.totalByteplusComputeMonthly.toFixed(2)} + Add-ons ${result.totalByteplusAddOnsMonthly.toFixed(2)}{result.tosMonthlyCost > 0 ? ` + TOS ${result.tosMonthlyCost.toFixed(2)}` : ""}
          </p>
        </div>
      </div>

      {/* BOM Table - same style as comparison table */}
      <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border-color)]">
          <h3 className="text-lg font-semibold text-white">Detail Bill of Materials</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border-color)]">
                <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">Instance Type</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">vCPU / RAM</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">OS</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">System Disk</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">Data Disk</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">Compute $/mo</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">Add-ons $/mo</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">Total $/mo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {comparisons.map((comp, idx) => {
                const a = comp.instanceAddOn;
                const bpTotal = comp.matchedByteplus.pricePerMonth + comp.addOnCosts.totalAddOnsMonthly;
                const sysSize = a.systemDiskSizeGB >= 1024 ? `${(a.systemDiskSizeGB / 1024).toFixed(1)}TB` : `${a.systemDiskSizeGB}GB`;
                const sysLabel = volumePricing.find(v => v.type === a.systemDiskType)?.label || a.systemDiskType;
                return (
                  <tr key={idx} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-4 py-3 font-mono text-indigo-400 text-xs">{comp.matchedByteplus.instanceType}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)] text-xs">{comp.matchedByteplus.vcpu}C / {comp.matchedByteplus.memoryGB}G</td>
                    <td className="px-4 py-3 text-xs">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${(a.osType || "Linux") === "Linux" ? "bg-green-500/10 text-green-400 border border-green-500/20" : "bg-blue-500/10 text-blue-400 border border-blue-500/20"}`}>
                        {a.osType || "Linux"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)] text-xs">{sysLabel} {sysSize}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)] text-xs">
                      {a.dataDiskCount > 0 && a.dataDiskSizeGB > 0
                        ? (() => {
                            const dSize = a.dataDiskSizeGB >= 1024 ? `${(a.dataDiskSizeGB / 1024).toFixed(1)}TB` : `${a.dataDiskSizeGB}GB`;
                            const dLabel = volumePricing.find(v => v.type === a.dataDiskType)?.label || a.dataDiskType;
                            return `${a.dataDiskCount}x ${dLabel} ${dSize}`;
                          })()
                        : "-"}
                    </td>
                    <td className="px-4 py-3 text-right text-indigo-400 text-xs">${comp.matchedByteplus.pricePerMonth.toFixed(2)}</td>
                    <td className="px-4 py-3 text-right text-[var(--text-secondary)] text-xs">${comp.addOnCosts.totalAddOnsMonthly.toFixed(2)}</td>
                    <td className="px-4 py-3 text-right text-green-400 text-xs font-medium">${bpTotal.toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[var(--border-color)] bg-white/[0.02]">
                <td colSpan={5} className="px-4 py-3 font-semibold text-white text-sm">Total</td>
                <td className="px-4 py-3 text-right font-semibold text-indigo-400 text-sm">${result.totalByteplusComputeMonthly.toFixed(2)}</td>
                <td className="px-4 py-3 text-right font-semibold text-[var(--text-secondary)] text-sm">${result.totalByteplusAddOnsMonthly.toFixed(2)}</td>
                <td className="px-4 py-3 text-right font-semibold text-green-400 text-sm">${result.totalByteplusMonthly.toFixed(2)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Add-ons Cost Breakdown */}
      {result.totalByteplusAddOnsMonthly > 0 && (
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] p-5">
          <h3 className="text-sm font-semibold text-white mb-3">Biaya Tambahan (per instance per bulan)</h3>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="bg-[var(--bg-primary)] rounded-lg p-3">
              <p className="text-[10px] text-[var(--text-secondary)] uppercase">System Disk</p>
              <p className="text-sm font-semibold text-white mt-1">${comparisons[0]?.addOnCosts.systemDiskMonthly.toFixed(2)}</p>
              <p className="text-[10px] text-[var(--text-secondary)]">{volumePricing.find(v => v.type === result.defaultAddOns.systemDiskType)?.label} {result.defaultAddOns.systemDiskSizeGB}GiB</p>
            </div>
            <div className="bg-[var(--bg-primary)] rounded-lg p-3">
              <p className="text-[10px] text-[var(--text-secondary)] uppercase">Data Disk</p>
              <p className="text-sm font-semibold text-white mt-1">${comparisons[0]?.addOnCosts.dataDiskMonthly.toFixed(2)}</p>
              <p className="text-[10px] text-[var(--text-secondary)]">{result.defaultAddOns.dataDiskCount > 0 ? `${result.defaultAddOns.dataDiskCount}x ${volumePricing.find(v => v.type === result.defaultAddOns.dataDiskType)?.label} ${result.defaultAddOns.dataDiskSizeGB}GiB` : "-"}</p>
            </div>
            <div className="bg-[var(--bg-primary)] rounded-lg p-3">
              <p className="text-[10px] text-[var(--text-secondary)] uppercase">Default OS</p>
              <p className="text-sm font-semibold text-white mt-1">${comparisons[0]?.addOnCosts.osMonthly.toFixed(2)}</p>
              <p className="text-[10px] text-[var(--text-secondary)]">{osPricing.find(o => o.type === result.defaultAddOns.osType)?.label.split(" (")[0]}</p>
            </div>
            <div className="bg-[var(--bg-primary)] rounded-lg p-3">
              <p className="text-[10px] text-[var(--text-secondary)] uppercase">Elastic IP</p>
              <p className="text-sm font-semibold text-white mt-1">${comparisons[0]?.addOnCosts.eipMonthly.toFixed(2)}</p>
              <p className="text-[10px] text-[var(--text-secondary)]">{result.defaultAddOns.eipEnabled ? `${result.defaultAddOns.eipBandwidthMbps}Mbps` : "-"}</p>
            </div>
            <div className="bg-[var(--bg-primary)] rounded-lg p-3">
              <p className="text-[10px] text-[var(--text-secondary)] uppercase">Snapshot</p>
              <p className="text-sm font-semibold text-white mt-1">${comparisons[0]?.addOnCosts.snapshotMonthly.toFixed(2)}</p>
              <p className="text-[10px] text-[var(--text-secondary)]">{result.defaultAddOns.snapshotEnabled ? `${result.defaultAddOns.snapshotSizeGB}GiB` : "-"}</p>
            </div>
          </div>
        </div>
      )}

      {/* Object Storage (TOS) Cost Breakdown */}
      {result.tosMonthlyCost > 0 && result.tosConfig.enabled && (() => {
        const tosInfo = tosPricing.find(t => t.storageClass === result.tosConfig.storageClass);
        const storageCost = (tosInfo?.pricePerGiBPerMonth ?? 0) * result.tosConfig.capacityGiB;
        const transferCost = result.tosConfig.outboundGB * 0.08;
        return (
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] p-5">
          <h3 className="text-sm font-semibold text-white mb-3">Object Storage (TOS) - Torch Object Storage</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-[var(--bg-primary)] rounded-lg p-3">
              <p className="text-[10px] text-[var(--text-secondary)] uppercase">Storage Class</p>
              <p className="text-sm font-semibold text-white mt-1">{tosInfo?.label}</p>
              <p className="text-[10px] text-[var(--text-secondary)]">{result.tosConfig.capacityGiB} GiB @ ${tosInfo?.pricePerGiBPerMonth}/GiB/mo</p>
            </div>
            <div className="bg-[var(--bg-primary)] rounded-lg p-3">
              <p className="text-[10px] text-[var(--text-secondary)] uppercase">Storage Fee</p>
              <p className="text-sm font-semibold text-white mt-1">${storageCost.toFixed(2)}</p>
              <p className="text-[10px] text-[var(--text-secondary)]">per month</p>
            </div>
            <div className="bg-[var(--bg-primary)] rounded-lg p-3">
              <p className="text-[10px] text-[var(--text-secondary)] uppercase">Egress Transfer</p>
              <p className="text-sm font-semibold text-white mt-1">${transferCost.toFixed(2)}</p>
              <p className="text-[10px] text-[var(--text-secondary)]">{result.tosConfig.outboundGB} GB @ $0.08/GB</p>
            </div>
            <div className="bg-[var(--bg-primary)] rounded-lg p-3">
              <p className="text-[10px] text-[var(--text-secondary)] uppercase">Total TOS</p>
              <p className="text-sm font-semibold text-indigo-400 mt-1">${result.tosMonthlyCost.toFixed(2)}</p>
              <p className="text-[10px] text-[var(--text-secondary)]">per month</p>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Yearly estimate */}
      <div className="bg-gradient-to-r from-green-500/10 to-emerald-500/10 border border-green-500/20 rounded-xl p-5 text-center">
        <p className="text-sm text-green-300/80 mb-1">Estimasi biaya tahunan</p>
        <p className="text-4xl font-bold text-green-400">${(result.totalByteplusMonthly * 12).toFixed(2)}</p>
        <p className="text-xs text-green-300/60 mt-1">dengan Byteplus Cloud ({result.targetRegion})</p>
        <div className="flex justify-center gap-8 mt-3">
          <div>
            <p className="text-xs text-green-300/60">1-Year Package (Compute)</p>
            <p className="text-lg font-semibold text-green-400">${result.totalByteplusYearly1.toFixed(2)}</p>
          </div>
          <div>
            <p className="text-xs text-green-300/60">3-Year Package (Compute)</p>
            <p className="text-lg font-semibold text-green-400">${result.totalByteplusYearly3.toFixed(2)}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
