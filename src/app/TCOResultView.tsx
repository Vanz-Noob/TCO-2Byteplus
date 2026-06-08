"use client";

import { TCOResult as TCOResultType } from "@/lib/types";
import { getProviderLabel } from "@/lib/parser";
import { volumePricing, osPricing } from "@/lib/additional-pricing";

interface Props {
  result: TCOResultType;
}

export default function TCOResultView({ result }: Props) {
  const isSavings = result.totalMonthlySavings > 0;
  const defaultAddOns = result.defaultAddOns;

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] p-5">
          <p className="text-xs text-[var(--text-secondary)] mb-1">Source Cloud</p>
          <p className="text-2xl font-bold text-white">{getProviderLabel(result.provider)}</p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">{result.comparisons.length} instance(s)</p>
        </div>
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] p-5">
          <p className="text-xs text-[var(--text-secondary)] mb-1">Monthly Cost (Source)</p>
          <p className="text-2xl font-bold text-white">${result.totalSourceMonthly.toFixed(2)}</p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">Compute only</p>
        </div>
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] p-5">
          <p className="text-xs text-[var(--text-secondary)] mb-1">Monthly Cost (Byteplus)</p>
          <p className="text-2xl font-bold text-indigo-400">${result.totalByteplusMonthly.toFixed(2)}</p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Compute ${result.totalByteplusComputeMonthly.toFixed(2)} + Add-ons ${result.totalByteplusAddOnsMonthly.toFixed(2)}
          </p>
        </div>
        <div className={`bg-[var(--bg-card)] rounded-xl border p-5 ${isSavings ? "border-green-500/30" : "border-[var(--border-color)]"}`}>
          <p className="text-xs text-[var(--text-secondary)] mb-1">Estimasi Penghematan</p>
          <p className={`text-2xl font-bold ${isSavings ? "text-green-400" : "text-red-400"}`}>
            {isSavings ? "-" : "+"}${Math.abs(result.totalMonthlySavings).toFixed(2)}/mo
          </p>
          <p className={`text-xs mt-1 ${isSavings ? "text-green-400/70" : "text-red-400/70"}`}>
            {isSavings ? `${result.totalSavingsPercent}% lebih murah` : `${Math.abs(result.totalSavingsPercent)}% lebih mahal`}
          </p>
        </div>
      </div>

      {/* Yearly Savings Banner */}
      {isSavings && (
        <div className="bg-gradient-to-r from-green-500/10 to-emerald-500/10 border border-green-500/20 rounded-xl p-5 text-center">
          <p className="text-sm text-green-300/80 mb-1">Estimasi penghematan tahunan</p>
          <p className="text-4xl font-bold text-green-400">${result.totalYearlySavings.toFixed(2)}</p>
          <p className="text-xs text-green-300/60 mt-1">dengan migrasi ke Byteplus Cloud ({result.targetRegion})</p>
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
      )}

      {/* Add-ons Cost Breakdown */}
      {result.totalByteplusAddOnsMonthly > 0 && (
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] p-5">
          <h3 className="text-sm font-semibold text-white mb-3">Biaya Tambahan Default (per instance per bulan)</h3>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="bg-[var(--bg-primary)] rounded-lg p-3">
              <p className="text-[10px] text-[var(--text-secondary)] uppercase">System Disk</p>
              <p className="text-sm font-semibold text-white mt-1">
                ${result.comparisons[0]?.addOnCosts.systemDiskMonthly.toFixed(2)}
              </p>
              <p className="text-[10px] text-[var(--text-secondary)]">
                {volumePricing.find(v => v.type === defaultAddOns.systemDiskType)?.label} {defaultAddOns.systemDiskSizeGB}GiB
              </p>
            </div>
            <div className="bg-[var(--bg-primary)] rounded-lg p-3">
              <p className="text-[10px] text-[var(--text-secondary)] uppercase">Data Disk</p>
              <p className="text-sm font-semibold text-white mt-1">
                ${result.comparisons[0]?.addOnCosts.dataDiskMonthly.toFixed(2)}
              </p>
              <p className="text-[10px] text-[var(--text-secondary)]">
                {defaultAddOns.dataDiskCount > 0 ? `${defaultAddOns.dataDiskCount}x ${volumePricing.find(v => v.type === defaultAddOns.dataDiskType)?.label} ${defaultAddOns.dataDiskSizeGB}GiB` : "-"}
              </p>
            </div>
            <div className="bg-[var(--bg-primary)] rounded-lg p-3">
              <p className="text-[10px] text-[var(--text-secondary)] uppercase">Default OS</p>
              <p className="text-sm font-semibold text-white mt-1">
                ${result.comparisons[0]?.addOnCosts.osMonthly.toFixed(2)}
              </p>
              <p className="text-[10px] text-[var(--text-secondary)]">
                {osPricing.find(o => o.type === defaultAddOns.osType)?.label.split(" (")[0]}
              </p>
            </div>
            <div className="bg-[var(--bg-primary)] rounded-lg p-3">
              <p className="text-[10px] text-[var(--text-secondary)] uppercase">Elastic IP</p>
              <p className="text-sm font-semibold text-white mt-1">
                ${result.comparisons[0]?.addOnCosts.eipMonthly.toFixed(2)}
              </p>
              <p className="text-[10px] text-[var(--text-secondary)]">
                {defaultAddOns.eipEnabled ? `${defaultAddOns.eipBandwidthMbps}Mbps` : "-"}
              </p>
            </div>
            <div className="bg-[var(--bg-primary)] rounded-lg p-3">
              <p className="text-[10px] text-[var(--text-secondary)] uppercase">Snapshot</p>
              <p className="text-sm font-semibold text-white mt-1">
                ${result.comparisons[0]?.addOnCosts.snapshotMonthly.toFixed(2)}
              </p>
              <p className="text-[10px] text-[var(--text-secondary)]">
                {defaultAddOns.snapshotEnabled ? `${defaultAddOns.snapshotSizeGB}GiB` : "-"}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Comparison Table */}
      <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border-color)]">
          <h3 className="text-lg font-semibold text-white">Detail Perbandingan Instance</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border-color)]">
                <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">Source Instance</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">vCPU / RAM</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">OS</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">Byteplus Match</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">vCPU / RAM</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">Match</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">Source $/mo</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">BP Compute</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">BP Add-ons</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">BP Total</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">Savings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {result.comparisons.map((comp, idx) => {
                const saving = comp.monthlySavings > 0;
                const bpTotal = comp.matchedByteplus.pricePerMonth + comp.addOnCosts.totalAddOnsMonthly;
                return (
                  <tr key={idx} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-4 py-3 font-mono text-white text-xs">{comp.sourceInstance.instanceType}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)] text-xs">{comp.sourceInstance.vcpu}C / {comp.sourceInstance.memoryGB}G</td>
                    <td className="px-4 py-3 text-xs">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${(comp.instanceAddOn.osType || "Linux") === "Linux" ? "bg-green-500/10 text-green-400 border border-green-500/20" : "bg-blue-500/10 text-blue-400 border border-blue-500/20"}`}>
                        {comp.instanceAddOn.osType || "Linux"}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-indigo-400 text-xs">{comp.matchedByteplus.instanceType}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)] text-xs">{comp.matchedByteplus.vcpu}C / {comp.matchedByteplus.memoryGB}G</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${comp.matchQuality === "exact" ? "bg-green-500/10 text-green-400 border border-green-500/20" : comp.matchQuality === "close" ? "bg-yellow-500/10 text-yellow-400 border border-yellow-500/20" : "bg-orange-500/10 text-orange-400 border border-orange-500/20"}`}>
                        {comp.matchQuality === "exact" ? "Exact" : comp.matchQuality === "close" ? "Close" : "Upsized"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-white text-xs">${comp.sourceInstance.pricePerMonth.toFixed(2)}</td>
                    <td className="px-4 py-3 text-right text-indigo-400 text-xs">${comp.matchedByteplus.pricePerMonth.toFixed(2)}</td>
                    <td className="px-4 py-3 text-right text-[var(--text-secondary)] text-xs">${comp.addOnCosts.totalAddOnsMonthly.toFixed(2)}</td>
                    <td className="px-4 py-3 text-right text-indigo-300 text-xs font-medium">${bpTotal.toFixed(2)}</td>
                    <td className={`px-4 py-3 text-right font-semibold text-xs ${saving ? "text-green-400" : "text-red-400"}`}>
                      {saving ? "-" : "+"}${Math.abs(comp.monthlySavings).toFixed(2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[var(--border-color)] bg-white/[0.02]">
                <td colSpan={6} className="px-4 py-3 font-semibold text-white text-sm">Total</td>
                <td className="px-4 py-3 text-right font-semibold text-white text-sm">${result.totalSourceMonthly.toFixed(2)}</td>
                <td className="px-4 py-3 text-right font-semibold text-indigo-400 text-sm">${result.totalByteplusComputeMonthly.toFixed(2)}</td>
                <td className="px-4 py-3 text-right font-semibold text-[var(--text-secondary)] text-sm">${result.totalByteplusAddOnsMonthly.toFixed(2)}</td>
                <td className="px-4 py-3 text-right font-semibold text-indigo-300 text-sm">${result.totalByteplusMonthly.toFixed(2)}</td>
                <td className={`px-4 py-3 text-right font-bold text-sm ${isSavings ? "text-green-400" : "text-red-400"}`}>
                  {isSavings ? "-" : "+"}${Math.abs(result.totalMonthlySavings).toFixed(2)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Recommendation */}
      <div className="bg-[var(--bg-card)] rounded-xl border border-indigo-500/20 p-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-lg bg-indigo-600 flex items-center justify-center shrink-0">
            <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
          </div>
          <div>
            <h4 className="text-lg font-semibold text-white mb-2">Rekomendasi Migrasi</h4>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {isSavings
                ? `Migrasi ${result.comparisons.length} instance ${getProviderLabel(result.provider)} ke Byteplus Cloud (${result.targetRegion}) dapat menghemat $${result.totalYearlySavings.toFixed(2)}/tahun. Total biaya Byteplus: $${result.totalByteplusMonthly.toFixed(2)}/bulan (Compute: $${result.totalByteplusComputeMonthly.toFixed(2)}, Add-ons: $${result.totalByteplusAddOnsMonthly.toFixed(2)}). Dengan paket 1-year: $${result.totalByteplusYearly1.toFixed(2)}/tahun, paket 3-year: $${result.totalByteplusYearly3.toFixed(2)}/tahun (compute only).`
                : `Biaya Byteplus Cloud untuk konfigurasi ini sedikit lebih tinggi. Total: $${result.totalByteplusMonthly.toFixed(2)}/bulan (Compute: $${result.totalByteplusComputeMonthly.toFixed(2)}, Add-ons: $${result.totalByteplusAddOnsMonthly.toFixed(2)}). Namun, paket commitment bisa memberikan penghematan signifikan. 1-year: $${result.totalByteplusYearly1.toFixed(2)}/tahun, 3-year: $${result.totalByteplusYearly3.toFixed(2)}/tahun.`
              }
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
