"use client";

import { VCIResult } from "@/lib/types";
import { vciPricing, natGatewayPricing, clbPricing, containerRegistryPricing, vpcPricing, vkeClusterPricing, tlsPricing, fileNasPricing, vmpPricing, volumePricing } from "@/lib/additional-pricing";

interface Props {
  result: VCIResult;
}

export default function VCIBOM({ result }: Props) {
  const { workloads, infraConfig, totalComputeMonthly, totalInfraMonthly, totalMonthly } = result;
  const isEcsMode = !!(result.ecsNodeResults && result.ecsNodeResults.length > 0);

  const exportCSV = () => {
    const header = isEcsMode
      ? ["Instance Type", "vCPU", "Memory (GB)", "Category", "Processor", "$/hr", "$/mo"]
      : ["Workload Name", "Instance Family", "vCPU", "Memory (GiB)", "Replicas", "Hours/Day", "Days/Mo", "vCPU Cost ($/mo)", "Memory Cost ($/mo)", "Total ($/mo)"];
    const rows: string[][] = [];

    if (isEcsMode && result.ecsNodeResults) {
      result.ecsNodeResults.forEach((n) => {
        rows.push([
          n.instanceType,
          String(n.vcpu),
          String(n.memoryGB),
          n.category,
          n.processor,
          n.pricePerHour.toFixed(4),
          n.pricePerMonth.toFixed(2),
        ]);
      });
    } else {
      workloads.forEach((w) => {
        rows.push([
          w.workload.name,
          w.workload.family,
          String(w.workload.vcpu),
          String(w.workload.memoryGB),
          String(w.workload.replicas),
          String(w.workload.runningHoursPerDay),
          String(w.workload.daysPerMonth),
          w.vcpuCostMonthly.toFixed(2),
          w.memoryCostMonthly.toFixed(2),
          w.totalMonthly.toFixed(2),
        ]);
      });
    }

    rows.push([]);
    rows.push(["", "", "", "", "", "", "", "", "Compute Total", totalComputeMonthly.toFixed(2)]);
    rows.push(["", "", "", "", "", "", "", "", "NAT Gateway", result.natGatewayMonthly.toFixed(2)]);
    rows.push(["", "", "", "", "", "", "", "", "CLB", result.clbMonthly.toFixed(2)]);
    rows.push(["", "", "", "", "", "", "", "", "EIP", result.eipMonthly.toFixed(2)]);
    rows.push(["", "", "", "", "", "", "", "", "Container Registry", result.containerRegistryMonthly.toFixed(2)]);
    rows.push(["", "", "", "", "", "", "", "", "EBS", result.ebsMonthly.toFixed(2)]);
    rows.push(["", "", "", "", "", "", "", "", "VKE Cluster Mgmt", result.vkeClusterMonthly.toFixed(2)]);
    rows.push(["", "", "", "", "", "", "", "", "TLS", result.tlsMonthly.toFixed(2)]);
    rows.push(["", "", "", "", "", "", "", "", "FileNAS", result.nasMonthly.toFixed(2)]);
    rows.push(["", "", "", "", "", "", "", "", "VMP", result.vmpMonthly.toFixed(2)]);
    rows.push(["", "", "", "", "", "", "", "", "VPC", "0.00"]);
    rows.push(["", "", "", "", "", "", "", "", "Infra Total", totalInfraMonthly.toFixed(2)]);
    rows.push(["", "", "", "", "", "", "", "", "Grand Total (Monthly)", totalMonthly.toFixed(2)]);
    rows.push(["", "", "", "", "", "", "", "", "Grand Total (Yearly)", (totalMonthly * 12).toFixed(2)]);
    const csv = [header, ...rows].map((r) => r.map((c) => `"${c}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `byteplus-vke-bom-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header + Export */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-white">
            Bill of Materials - Byteplus VKE ({isEcsMode ? "ECS Worker Nodes" : "Container"})
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Region: {result.targetRegion} |{" "}
            {isEcsMode
              ? `${result.ecsNodeResults?.length || 0} worker node type(s) | ${infraConfig.vkeClusterCount} cluster(s)`
              : `${workloads.length} workload(s) | Pay-as-you-go (per-second billing)`}
          </p>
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
          <p className="text-xs text-[var(--text-secondary)] mb-1">{isEcsMode ? "Worker Nodes" : "Total Workloads"}</p>
          <p className="text-2xl font-bold text-white">{isEcsMode ? result.ecsNodeResults?.length || 0 : workloads.length}</p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            {isEcsMode
              ? `${result.ecsNodeResults?.reduce((sum, n) => sum + 1, 0) || 0} node type(s)`
              : `${workloads.reduce((sum, w) => sum + w.workload.replicas, 0)} container instance(s)`}
          </p>
        </div>
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] p-5">
          <p className="text-xs text-[var(--text-secondary)] mb-1">{isEcsMode ? "ECS Nodes Monthly" : "VCI Compute Monthly"}</p>
          <p className="text-2xl font-bold text-indigo-400">${totalComputeMonthly.toFixed(2)}</p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            {isEcsMode ? "ECS pay-as-you-go" : "vCPU + Memory (per-second billing)"}
          </p>
        </div>
        <div className="bg-[var(--bg-card)] rounded-xl border border-green-500/30 p-5">
          <p className="text-xs text-[var(--text-secondary)] mb-1">Grand Total (Monthly)</p>
          <p className="text-2xl font-bold text-green-400">${totalMonthly.toFixed(2)}</p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Compute ${totalComputeMonthly.toFixed(2)} + Infra ${totalInfraMonthly.toFixed(2)}
          </p>
        </div>
      </div>

      {/* Compute Table: ECS Nodes or VCI Workloads */}
      {isEcsMode ? (
        <div className="bg-[var(--bg-card)] rounded-xl border border-purple-500/30 overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--border-color)] flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">VKE</span>
            <h3 className="text-lg font-semibold text-white">VKE ECS Worker Nodes</h3>
          </div>
          <div className="px-6 py-3 border-b border-[var(--border-color)] bg-purple-500/5">
            <p className="text-[10px] text-[var(--text-secondary)]">
              VKE cluster menggunakan ECS instances sebagai worker nodes. Harga mengikuti ECS pay-as-you-go.{" "}
              <a href="https://docs.byteplus.com/en/docs/vke/Billing" target="_blank" rel="noopener" className="text-purple-400 hover:underline">Documentation</a>
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-color)]">
                  <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">Instance Type</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">vCPU / RAM</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">Category</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">Processor</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">$/hr</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">$/mo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {result.ecsNodeResults!.map((n, idx) => (
                  <tr key={idx} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-4 py-3 font-mono text-indigo-400 text-xs">{n.instanceType}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)] text-xs">{n.vcpu}C / {n.memoryGB}G</td>
                    <td className="px-4 py-3 text-xs">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">{n.category}</span>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)] text-xs">{n.processor}</td>
                    <td className="px-4 py-3 text-right text-[var(--text-secondary)] text-xs">${n.pricePerHour.toFixed(4)}</td>
                    <td className="px-4 py-3 text-right text-green-400 text-xs font-medium">${n.pricePerMonth.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[var(--border-color)] bg-white/[0.02]">
                  <td colSpan={5} className="px-4 py-3 font-semibold text-white text-sm">ECS Worker Nodes Total</td>
                  <td className="px-4 py-3 text-right font-semibold text-green-400 text-sm">${result.ecsNodeMonthly?.toFixed(2)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--border-color)]">
            <h3 className="text-lg font-semibold text-white">VCI Workload Details</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1">Billing: (vCPU &times; unit price + Memory &times; unit price) &times; running duration (per-second)</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-color)]">
                  <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">Workload</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">Family</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">vCPU/Mem</th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">Replicas</th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">Run hrs</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">$/hr/inst</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">vCPU $/mo</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">Mem $/mo</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">Total $/mo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {workloads.map((w, idx) => (
                  <tr key={idx} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-4 py-3 font-mono text-white text-xs">{w.workload.name}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                        {w.workload.family}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)] text-xs">{w.workload.vcpu}C / {w.workload.memoryGB}G</td>
                    <td className="px-4 py-3 text-center text-white text-xs">{w.workload.replicas}</td>
                    <td className="px-4 py-3 text-center text-[var(--text-secondary)] text-xs">{w.workload.runningHoursPerDay}h&times;{w.workload.daysPerMonth}d<br/><span className="text-[10px]">({w.effectiveHoursPerMonth}h/mo)</span></td>
                    <td className="px-4 py-3 text-right text-[var(--text-secondary)] text-xs">${w.hourlyPerInstance.toFixed(5)}</td>
                    <td className="px-4 py-3 text-right text-indigo-400 text-xs">${w.vcpuCostMonthly.toFixed(2)}</td>
                    <td className="px-4 py-3 text-right text-[var(--text-secondary)] text-xs">${w.memoryCostMonthly.toFixed(2)}</td>
                    <td className="px-4 py-3 text-right text-green-400 text-xs font-medium">${w.totalMonthly.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[var(--border-color)] bg-white/[0.02]">
                  <td colSpan={7} className="px-4 py-3 font-semibold text-white text-sm">VCI Compute Total</td>
                  <td className="px-4 py-3 text-right font-semibold text-[var(--text-secondary)] text-sm"></td>
                  <td className="px-4 py-3 text-right font-semibold text-green-400 text-sm">${totalComputeMonthly.toFixed(2)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* VCI Pricing Info - only in VCI mode */}
      {!isEcsMode && (
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] p-5">
          <h3 className="text-sm font-semibold text-white mb-3">VCI Pricing Details (Pay-as-you-go)</h3>
          <div className="grid grid-cols-2 md:grid-cols-2 gap-3">
            {vciPricing.map((p) => (
              <div key={p.family} className="bg-[var(--bg-primary)] rounded-lg p-3">
                <p className="text-[10px] text-[var(--text-secondary)] uppercase">{p.family}</p>
                <div className="mt-1 space-y-1">
                  <p className="text-sm font-semibold text-white">vCPU: ${p.vcpuPerHourPerCore.toFixed(8)}/hr/core</p>
                  <p className="text-sm font-semibold text-white">Memory: ${p.memoryPerHourPerGiB.toFixed(8)}/hr/GiB</p>
                </div>
                <p className="text-[10px] text-[var(--text-secondary)] mt-1">{p.description}</p>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-[var(--text-secondary)] mt-2">Temporary storage: 20 GiB ESSD free. 20 GiB+ storage currently $0/hr/GiB. Billing per-second, settled hourly.</p>
        </div>
      )}

      {/* === Pricing Calculation Breakdown === */}
      <details className="bg-[var(--bg-card)] rounded-xl border border-indigo-500/20 p-5">
        <summary className="text-sm font-semibold text-white cursor-pointer hover:text-indigo-400 transition-colors">
          Pricing Calculation Breakdown - {isEcsMode ? "ECS Worker Nodes" : "VCI (Serverless)"} Mode
        </summary>
        <div className="mt-4 space-y-4">
          {/* Compute Breakdown */}
          <div className="bg-[var(--bg-primary)] rounded-lg p-4 border border-[var(--border-color)]/50">
            <div className="flex items-center gap-2 mb-3">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">COMPUTE</span>
              <h4 className="text-xs font-semibold text-white">{isEcsMode ? "ECS Worker Nodes (Pay-as-you-go)" : "VCI Container (Per-second billing)"}</h4>
            </div>
            <p className="text-[10px] text-[var(--text-secondary)] mb-3">
              {isEcsMode
                ? "Formula: ECS instance monthly price × count = total per node type"
                : "Formula: (vCPU × vCPU unit price/hr + Memory × Memory unit price/hr) × running duration × replicas"}
            </p>
            <div className="space-y-2">
              {isEcsMode ? (
                result.ecsNodeResults?.map((n, i) => (
                  <div key={i} className="text-[11px] font-mono text-[var(--text-secondary)] bg-[var(--bg-card)] rounded p-2 border border-[var(--border-color)]/30">
                    <span className="text-white">{n.instanceType}</span> ({n.vcpu}C/{n.memoryGB}GB)<br/>
                    ${n.pricePerHour.toFixed(4)}/hr × 720h = <span className="text-green-400">${(n.pricePerHour * 720).toFixed(2)}</span>
                    {n.pricePerMonth !== n.pricePerHour * 720 && <> × {Math.round(n.pricePerMonth / (n.pricePerHour * 720))} qty = <span className="text-green-400 font-semibold">${n.pricePerMonth.toFixed(2)}/mo</span></>}
                  </div>
                ))
              ) : (
                workloads.map((w, i) => {
                  const p = vciPricing.find(v => v.family === w.workload.family);
                  if (!p) return null;
                  const vcpuHr = w.workload.vcpu * p.vcpuPerHourPerCore;
                  const memHr = w.workload.memoryGB * p.memoryPerHourPerGiB;
                  const hrPerInst = vcpuHr + memHr;
                  const hours = w.effectiveHoursPerMonth;
                  return (
                    <div key={i} className="text-[11px] font-mono text-[var(--text-secondary)] bg-[var(--bg-card)] rounded p-2 border border-[var(--border-color)]/30">
                      <span className="text-white">{w.workload.name}</span> ({w.workload.family})<br/>
                      vCPU: {w.workload.vcpu} × ${p.vcpuPerHourPerCore.toFixed(8)}/hr = <span className="text-indigo-400">${vcpuHr.toFixed(6)}/hr</span><br/>
                      Memory: {w.workload.memoryGB} × ${p.memoryPerHourPerGiB.toFixed(8)}/hr = <span className="text-indigo-400">${memHr.toFixed(6)}/hr</span><br/>
                      Per instance: ${hrPerInst.toFixed(6)}/hr × {hours}h = <span className="text-indigo-400">${(hrPerInst * hours).toFixed(2)}</span><br/>
                      × {w.workload.replicas} replicas = <span className="text-green-400 font-semibold">${w.totalMonthly.toFixed(2)}/mo</span>
                    </div>
                  );
                })
              )}
            </div>
            <div className="mt-2 pt-2 border-t border-[var(--border-color)]/30 text-xs text-white">
              Compute Total: <span className="text-green-400 font-semibold">${totalComputeMonthly.toFixed(2)}/mo</span>
            </div>
          </div>

          {/* Infrastructure Breakdown */}
          <div className="bg-[var(--bg-primary)] rounded-lg p-4 border border-[var(--border-color)]/50">
            <div className="flex items-center gap-2 mb-3">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-purple-500/10 text-purple-400 border border-purple-500/20">INFRA</span>
              <h4 className="text-xs font-semibold text-white">Infrastructure Components</h4>
            </div>
            <div className="space-y-2">
              {/* VKE Cluster */}
              <div className="text-[11px] font-mono text-[var(--text-secondary)] bg-[var(--bg-card)] rounded p-2 border border-[var(--border-color)]/30">
                <span className="text-white">VKE Cluster Management</span><br/>
                ${vkeClusterPricing.perHour}/hr × 720h × {infraConfig.vkeClusterCount} cluster(s) = <span className="text-green-400 font-semibold">${result.vkeClusterMonthly.toFixed(2)}/mo</span>
              </div>
              {/* NAT Gateway */}
              {infraConfig.natGatewayEnabled && (
                <div className="text-[11px] font-mono text-[var(--text-secondary)] bg-[var(--bg-card)] rounded p-2 border border-[var(--border-color)]/30">
                  <span className="text-white">NAT Gateway (Pay-by-CU)</span><br/>
                  Instance: ${natGatewayPricing.instancePerHour}/hr × 720h = <span className="text-indigo-400">${(natGatewayPricing.instancePerHour * 720).toFixed(2)}</span><br/>
                  CU = MAX({infraConfig.natGatewayNewConnPerSec}/1000, {infraConfig.natGatewayConcurrentConn}/10000, {infraConfig.natGatewayDataGB}/1) = {Math.max(infraConfig.natGatewayNewConnPerSec / natGatewayPricing.newConnectionsPerCU, infraConfig.natGatewayConcurrentConn / natGatewayPricing.concurrentConnectionsPerCU, infraConfig.natGatewayDataGB / natGatewayPricing.dataPerCU).toFixed(2)} CU/hr<br/>
                  CU fee: ${natGatewayPricing.cuUnitPrice} × {Math.max(infraConfig.natGatewayNewConnPerSec / natGatewayPricing.newConnectionsPerCU, infraConfig.natGatewayConcurrentConn / natGatewayPricing.concurrentConnectionsPerCU, infraConfig.natGatewayDataGB / natGatewayPricing.dataPerCU).toFixed(2)} × 720h = <span className="text-indigo-400">${(natGatewayPricing.cuUnitPrice * Math.max(infraConfig.natGatewayNewConnPerSec / natGatewayPricing.newConnectionsPerCU, infraConfig.natGatewayConcurrentConn / natGatewayPricing.concurrentConnectionsPerCU, infraConfig.natGatewayDataGB / natGatewayPricing.dataPerCU) * 720).toFixed(2)}</span><br/>
                  Total = <span className="text-green-400 font-semibold">${result.natGatewayMonthly.toFixed(2)}/mo</span>
                </div>
              )}
              {/* CLB */}
              {infraConfig.clbEnabled && (
                <div className="text-[11px] font-mono text-[var(--text-secondary)] bg-[var(--bg-card)] rounded p-2 border border-[var(--border-color)]/30">
                  <span className="text-white">CLB (Cloud Load Balancer)</span><br/>
                  Instance: ${clbPricing.instancePerHour}/hr × 720h = <span className="text-indigo-400">${(clbPricing.instancePerHour * 720).toFixed(2)}</span><br/>
                  Spec ({infraConfig.clbSpec}): ${infraConfig.clbSpec === "small" ? clbPricing.specSmallPerHour : infraConfig.clbSpec === "medium" ? clbPricing.specMediumPerHour : clbPricing.specLargePerHour}/hr × 720h = <span className="text-indigo-400">${((infraConfig.clbSpec === "small" ? clbPricing.specSmallPerHour : infraConfig.clbSpec === "medium" ? clbPricing.specMediumPerHour : clbPricing.specLargePerHour) * 720).toFixed(2)}</span><br/>
                  Total = <span className="text-green-400 font-semibold">${result.clbMonthly.toFixed(2)}/mo</span>
                </div>
              )}
              {/* EIP */}
              {infraConfig.eipEnabled && (
                <div className="text-[11px] font-mono text-[var(--text-secondary)] bg-[var(--bg-card)] rounded p-2 border border-[var(--border-color)]/30">
                  <span className="text-white">EIP (Cluster API)</span><br/>
                  Bandwidth: $7.50/Mbps/mo × {infraConfig.eipBandwidthMbps} Mbps = <span className="text-green-400 font-semibold">${result.eipMonthly.toFixed(2)}/mo</span>
                </div>
              )}
              {/* Container Registry */}
              {infraConfig.crEnabled && (
                <div className="text-[11px] font-mono text-[var(--text-secondary)] bg-[var(--bg-card)] rounded p-2 border border-[var(--border-color)]/30">
                  <span className="text-white">Container Registry (CR)</span><br/>
                  Instance: ${containerRegistryPricing.instancePerHour}/hr × 720h = <span className="text-indigo-400">${(containerRegistryPricing.instancePerHour * 720).toFixed(2)}</span><br/>
                  Storage: ${containerRegistryPricing.storagePerGiBPerMonth}/GiB/mo × {infraConfig.crStorageGiB} GiB = <span className="text-indigo-400">${(containerRegistryPricing.storagePerGiBPerMonth * infraConfig.crStorageGiB).toFixed(2)}</span><br/>
                  Traffic: ${containerRegistryPricing.publicNetworkOutflowPerGB}/GB × {infraConfig.crPublicTrafficGB} GB = <span className="text-indigo-400">${(containerRegistryPricing.publicNetworkOutflowPerGB * infraConfig.crPublicTrafficGB).toFixed(2)}</span><br/>
                  Total = <span className="text-green-400 font-semibold">${result.containerRegistryMonthly.toFixed(2)}/mo</span>
                </div>
              )}
              {/* EBS */}
              {infraConfig.ebsEnabled && (
                <div className="text-[11px] font-mono text-[var(--text-secondary)] bg-[var(--bg-card)] rounded p-2 border border-[var(--border-color)]/30">
                  <span className="text-white">EBS (Persistent Volume)</span><br/>
                  {(() => {
                    const vol = volumePricing.find(v => v.type === infraConfig.ebsType);
                    return <>
                      Type: {vol?.label} (${vol?.subscriptionPerGiBPerMonth}/GiB/mo)<br/>
                      ${vol?.subscriptionPerGiBPerMonth}/GiB/mo × {infraConfig.ebsSizeGB} GB = <span className="text-green-400 font-semibold">${result.ebsMonthly.toFixed(2)}/mo</span>
                    </>;
                  })()}
                </div>
              )}
              {/* TLS */}
              {infraConfig.tlsEnabled && (
                <div className="text-[11px] font-mono text-[var(--text-secondary)] bg-[var(--bg-card)] rounded p-2 border border-[var(--border-color)]/30">
                  <span className="text-white">TLS (Torch Log Service)</span><br/>
                  Write: ${tlsPricing.writePerGB}/GB × {infraConfig.tlsWriteGB} GB = <span className="text-indigo-400">${(tlsPricing.writePerGB * infraConfig.tlsWriteGB).toFixed(2)}</span><br/>
                  Storage: ${tlsPricing.storagePerGiBPerMonth}/GiB/mo × {infraConfig.tlsStorageGiB} GiB = <span className="text-indigo-400">${(tlsPricing.storagePerGiBPerMonth * infraConfig.tlsStorageGiB).toFixed(2)}</span><br/>
                  Total = <span className="text-green-400 font-semibold">${result.tlsMonthly.toFixed(2)}/mo</span>
                </div>
              )}
              {/* FileNAS */}
              {infraConfig.nasEnabled && (
                <div className="text-[11px] font-mono text-[var(--text-secondary)] bg-[var(--bg-card)] rounded p-2 border border-[var(--border-color)]/30">
                  <span className="text-white">FileNAS</span><br/>
                  ${fileNasPricing.perGiBPerMonth}/GiB/mo × {infraConfig.nasSizeGiB} GiB = <span className="text-green-400 font-semibold">${result.nasMonthly.toFixed(2)}/mo</span>
                </div>
              )}
              {/* VMP */}
              {infraConfig.vmpEnabled && (
                <div className="text-[11px] font-mono text-[var(--text-secondary)] bg-[var(--bg-card)] rounded p-2 border border-[var(--border-color)]/30">
                  <span className="text-white">VMP (Prometheus Monitoring)</span><br/>
                  ${vmpPricing.samplesPerMillion}/million × {infraConfig.vmpSamplesMillion}M samples = <span className="text-green-400 font-semibold">${result.vmpMonthly.toFixed(2)}/mo</span>
                </div>
              )}
              {/* VPC */}
              <div className="text-[11px] font-mono text-[var(--text-secondary)] bg-[var(--bg-card)] rounded p-2 border border-green-500/20">
                <span className="text-white">VPC (Virtual Private Cloud)</span><br/>
                VPC, Subnet, Route Table, Security Group = <span className="text-green-400 font-semibold">$0.00/mo (FREE)</span>
              </div>
            </div>
            <div className="mt-2 pt-2 border-t border-[var(--border-color)]/30 text-xs text-white">
              Infrastructure Total: <span className="text-purple-400 font-semibold">${totalInfraMonthly.toFixed(2)}/mo</span>
            </div>
          </div>

          {/* Grand Total */}
          <div className="bg-[var(--bg-primary)] rounded-lg p-4 border border-green-500/20">
            <div className="flex items-center justify-between text-sm">
              <span className="text-white font-semibold">Grand Total</span>
              <span className="text-green-400 font-bold text-lg">${totalMonthly.toFixed(2)}/mo</span>
            </div>
            <div className="text-[10px] text-[var(--text-secondary)] mt-1">
              Compute (${totalComputeMonthly.toFixed(2)}) + Infra (${totalInfraMonthly.toFixed(2)}) = ${totalMonthly.toFixed(2)}/mo × 12 = <span className="text-green-400">${(totalMonthly * 12).toFixed(2)}/year</span>
            </div>
          </div>
        </div>
      </details>

      {/* Pricing Calculation Breakdown */}
      <div className="bg-[var(--bg-card)] rounded-xl border border-indigo-500/30 p-5">
        <h3 className="text-sm font-semibold text-white mb-1">Pricing Calculation Breakdown</h3>
        <p className="text-[10px] text-[var(--text-secondary)] mb-4">
          Compute Mode: <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">{isEcsMode ? "ECS Nodes (VM)" : "VCI (Serverless)"}</span>
          {" \u00b7 "}
          <a href="https://docs.byteplus.com/en/docs/vke/Billing" target="_blank" rel="noopener" className="text-purple-400 hover:underline">VKE Billing Documentation</a>
        </p>

        <div className="space-y-3">
          {/* 1. Compute: VCI or ECS */}
          <div className="bg-[var(--bg-primary)] rounded-lg p-4 border border-[var(--border-color)]/50">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[10px] font-bold text-white bg-indigo-500/20 px-2 py-0.5 rounded">1</span>
              <span className="text-xs font-semibold text-indigo-400">Compute \u2013 {isEcsMode ? "ECS Worker Nodes" : "VCI (Serverless Container)"}</span>
            </div>
            {isEcsMode ? (
              <div className="space-y-2">
                <p className="text-[10px] text-[var(--text-secondary)]">Formula: <span className="font-mono text-white">Hourly Rate \u00d7 720 hrs/mo \u00d7 Quantity</span></p>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-color)]">
                        <th className="px-2 py-1 text-left text-[10px] text-[var(--text-secondary)] uppercase">Instance</th>
                        <th className="px-2 py-1 text-right text-[10px] text-[var(--text-secondary)] uppercase">vCPU/RAM</th>
                        <th className="px-2 py-1 text-right text-[10px] text-[var(--text-secondary)] uppercase">$/hr</th>
                        <th className="px-2 py-1 text-right text-[10px] text-[var(--text-secondary)] uppercase">Hrs/mo</th>
                        <th className="px-2 py-1 text-right text-[10px] text-[var(--text-secondary)] uppercase">Qty</th>
                        <th className="px-2 py-1 text-right text-[10px] text-[var(--text-secondary)] uppercase">=$/mo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-color)]/30">
                      {result.ecsNodeResults!.map((n, i) => (
                        <tr key={i}>
                          <td className="px-2 py-1 font-mono text-indigo-400">{n.instanceType}</td>
                          <td className="px-2 py-1 text-right text-[var(--text-secondary)]">{n.vcpu}C/{n.memoryGB}G</td>
                          <td className="px-2 py-1 text-right text-[var(--text-secondary)]">${n.pricePerHour.toFixed(4)}</td>
                          <td className="px-2 py-1 text-right text-[var(--text-secondary)]">720</td>
                          <td className="px-2 py-1 text-right text-[var(--text-secondary)]">{(n.pricePerMonth / (n.pricePerHour * 720)).toFixed(0)}</td>
                          <td className="px-2 py-1 text-right text-green-400 font-medium">${n.pricePerMonth.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-[var(--border-color)]">
                        <td colSpan={5} className="px-2 py-1 text-right font-semibold text-white text-xs">ECS Nodes Total</td>
                        <td className="px-2 py-1 text-right text-green-400 font-bold">${totalComputeMonthly.toFixed(2)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-[10px] text-[var(--text-secondary)]">Formula: <span className="font-mono text-white">(vCPU \u00d7 $/hr/core + Memory \u00d7 $/hr/GiB) \u00d7 replicas \u00d7 effective hours/mo</span></p>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-color)]">
                        <th className="px-2 py-1 text-left text-[10px] text-[var(--text-secondary)] uppercase">Workload</th>
                        <th className="px-2 py-1 text-left text-[10px] text-[var(--text-secondary)] uppercase">Family</th>
                        <th className="px-2 py-1 text-right text-[10px] text-[var(--text-secondary)] uppercase">vCPU</th>
                        <th className="px-2 py-1 text-right text-[10px] text-[var(--text-secondary)] uppercase">Mem</th>
                        <th className="px-2 py-1 text-right text-[10px] text-[var(--text-secondary)] uppercase">Repl</th>
                        <th className="px-2 py-1 text-right text-[10px] text-[var(--text-secondary)] uppercase">Hrs/mo</th>
                        <th className="px-2 py-1 text-right text-[10px] text-[var(--text-secondary)] uppercase">vCPU $</th>
                        <th className="px-2 py-1 text-right text-[10px] text-[var(--text-secondary)] uppercase">Mem $</th>
                        <th className="px-2 py-1 text-right text-[10px] text-[var(--text-secondary)] uppercase">=$/mo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-color)]/30">
                      {workloads.map((w, i) => {
                        const fam = vciPricing.find((p) => p.family === w.workload.family);
                        return (
                          <tr key={i}>
                            <td className="px-2 py-1 font-mono text-white">{w.workload.name}</td>
                            <td className="px-2 py-1 text-purple-400">{w.workload.family}</td>
                            <td className="px-2 py-1 text-right text-[var(--text-secondary)]">{w.workload.vcpu}</td>
                            <td className="px-2 py-1 text-right text-[var(--text-secondary)]">{w.workload.memoryGB}G</td>
                            <td className="px-2 py-1 text-right text-[var(--text-secondary)]">{w.workload.replicas}</td>
                            <td className="px-2 py-1 text-right text-[var(--text-secondary)]">{w.effectiveHoursPerMonth}</td>
                            <td className="px-2 py-1 text-right text-indigo-400">${(fam ? fam.vcpuPerHourPerCore * w.workload.vcpu * w.workload.replicas * w.effectiveHoursPerMonth : 0).toFixed(2)}</td>
                            <td className="px-2 py-1 text-right text-[var(--text-secondary)]">${(fam ? fam.memoryPerHourPerGiB * w.workload.memoryGB * w.workload.replicas * w.effectiveHoursPerMonth : 0).toFixed(2)}</td>
                            <td className="px-2 py-1 text-right text-green-400 font-medium">${w.totalMonthly.toFixed(2)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-[var(--border-color)]">
                        <td colSpan={8} className="px-2 py-1 text-right font-semibold text-white text-xs">VCI Compute Total</td>
                        <td className="px-2 py-1 text-right text-green-400 font-bold">${totalComputeMonthly.toFixed(2)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                <div className="flex flex-wrap gap-2 mt-2">
                  {vciPricing.map((p) => (
                    <div key={p.family} className="text-[10px] bg-[var(--bg-card)] rounded px-2 py-1 border border-[var(--border-color)]/30">
                      <span className="text-purple-400 font-medium">{p.family}:</span>
                      <span className="text-[var(--text-secondary)]"> vCPU ${p.vcpuPerHourPerCore.toFixed(8)}/hr/core</span>
                      <span className="text-[var(--text-secondary)]"> + Mem ${p.memoryPerHourPerGiB.toFixed(8)}/hr/GiB</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 2. VKE Cluster Management */}
          <div className="bg-[var(--bg-primary)] rounded-lg p-4 border border-[var(--border-color)]/50">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[10px] font-bold text-white bg-purple-500/20 px-2 py-0.5 rounded">2</span>
              <span className="text-xs font-semibold text-purple-400">VKE Cluster Management (Control Plane)</span>
            </div>
            <p className="text-[10px] text-[var(--text-secondary)]">Formula: <span className="font-mono text-white">${vkeClusterPricing.perHour}/hr \u00d7 720 hrs/mo \u00d7 {infraConfig.vkeClusterCount} cluster(s)</span></p>
            <p className="text-xs text-white mt-1">${vkeClusterPricing.perHour} \u00d7 720 \u00d7 {infraConfig.vkeClusterCount} = <span className="text-green-400 font-medium">${result.vkeClusterMonthly.toFixed(2)}/mo</span></p>
          </div>

          {/* 3. NAT Gateway */}
          <div className={`bg-[var(--bg-primary)] rounded-lg p-4 border border-[var(--border-color)]/50 ${!infraConfig.natGatewayEnabled ? "opacity-40" : ""}`}>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[10px] font-bold text-white bg-blue-500/20 px-2 py-0.5 rounded">3</span>
              <span className="text-xs font-semibold text-blue-400">NAT Gateway (Pay-by-CU)</span>
              {!infraConfig.natGatewayEnabled && <span className="text-[10px] text-red-400">OFF</span>}
            </div>
            {infraConfig.natGatewayEnabled && (
              <>
                <p className="text-[10px] text-[var(--text-secondary)]">Formula: <span className="font-mono text-white">Instance Fee + CU Fee</span></p>
                <div className="text-[10px] text-[var(--text-secondary)] mt-1 space-y-0.5">
                  <p>Instance Fee: ${natGatewayPricing.instancePerHour}/hr \u00d7 720 hrs = <span className="text-white">${(natGatewayPricing.instancePerHour * 720).toFixed(2)}</span></p>
                  <p>CU = MAX({infraConfig.natGatewayNewConnPerSec}/1000, {infraConfig.natGatewayConcurrentConn}/10000, {infraConfig.natGatewayDataGB}GB) = <span className="text-white">{Math.max(infraConfig.natGatewayNewConnPerSec / 1000, infraConfig.natGatewayConcurrentConn / 10000, infraConfig.natGatewayDataGB).toFixed(2)} CU</span></p>
                  <p>CU Fee: ${natGatewayPricing.cuUnitPrice}/CU \u00d7 {Math.max(infraConfig.natGatewayNewConnPerSec / 1000, infraConfig.natGatewayConcurrentConn / 10000, infraConfig.natGatewayDataGB).toFixed(2)} CU = <span className="text-white">${(natGatewayPricing.cuUnitPrice * Math.max(infraConfig.natGatewayNewConnPerSec / 1000, infraConfig.natGatewayConcurrentConn / 10000, infraConfig.natGatewayDataGB)).toFixed(2)}</span></p>
                  <p className="pt-1 border-t border-[var(--border-color)]/30">Total = <span className="text-green-400 font-medium">${result.natGatewayMonthly.toFixed(2)}/mo</span></p>
                </div>
              </>
            )}
          </div>

          {/* 4. CLB */}
          <div className={`bg-[var(--bg-primary)] rounded-lg p-4 border border-[var(--border-color)]/50 ${!infraConfig.clbEnabled ? "opacity-40" : ""}`}>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[10px] font-bold text-white bg-cyan-500/20 px-2 py-0.5 rounded">4</span>
              <span className="text-xs font-semibold text-cyan-400">CLB (Load Balancer)</span>
              {!infraConfig.clbEnabled && <span className="text-[10px] text-red-400">OFF</span>}
            </div>
            {infraConfig.clbEnabled && (
              <>
                <p className="text-[10px] text-[var(--text-secondary)]">Formula: <span className="font-mono text-white">Instance Fee + Spec Config Fee</span></p>
                <div className="text-[10px] text-[var(--text-secondary)] mt-1 space-y-0.5">
                  <p>Instance Fee: ${clbPricing.instancePerHour}/hr \u00d7 720 = <span className="text-white">${(clbPricing.instancePerHour * 720).toFixed(2)}</span></p>
                  <p>Spec ({infraConfig.clbSpec}): ${(infraConfig.clbSpec === "small" ? clbPricing.specSmallPerHour : infraConfig.clbSpec === "medium" ? clbPricing.specMediumPerHour : clbPricing.specLargePerHour).toFixed(4)}/hr \u00d7 720 = <span className="text-white">${((infraConfig.clbSpec === "small" ? clbPricing.specSmallPerHour : infraConfig.clbSpec === "medium" ? clbPricing.specMediumPerHour : clbPricing.specLargePerHour) * 720).toFixed(2)}</span></p>
                  <p className="pt-1 border-t border-[var(--border-color)]/30">Total = <span className="text-green-400 font-medium">${result.clbMonthly.toFixed(2)}/mo</span></p>
                </div>
              </>
            )}
          </div>

          {/* 5. EIP */}
          <div className={`bg-[var(--bg-primary)] rounded-lg p-4 border border-[var(--border-color)]/50 ${!infraConfig.eipEnabled ? "opacity-40" : ""}`}>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[10px] font-bold text-white bg-orange-500/20 px-2 py-0.5 rounded">5</span>
              <span className="text-xs font-semibold text-orange-400">EIP (Cluster API Access)</span>
              {!infraConfig.eipEnabled && <span className="text-[10px] text-red-400">OFF</span>}
            </div>
            {infraConfig.eipEnabled && (
              <>
                <p className="text-[10px] text-[var(--text-secondary)]">Formula: <span className="font-mono text-white">Bandwidth \u00d7 $/Mbps/hr \u00d7 720 hrs</span></p>
                <p className="text-xs text-white mt-1">${(result.eipMonthly / (infraConfig.eipBandwidthMbps * 720)).toFixed(6)}/Mbps/hr \u00d7 {infraConfig.eipBandwidthMbps} Mbps \u00d7 720 = <span className="text-green-400 font-medium">${result.eipMonthly.toFixed(2)}/mo</span></p>
              </>
            )}
          </div>

          {/* 6. Container Registry */}
          <div className={`bg-[var(--bg-primary)] rounded-lg p-4 border border-[var(--border-color)]/50 ${!infraConfig.crEnabled ? "opacity-40" : ""}`}>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[10px] font-bold text-white bg-pink-500/20 px-2 py-0.5 rounded">6</span>
              <span className="text-xs font-semibold text-pink-400">Container Registry (CR)</span>
              {!infraConfig.crEnabled && <span className="text-[10px] text-red-400">OFF</span>}
            </div>
            {infraConfig.crEnabled && (
              <>
                <p className="text-[10px] text-[var(--text-secondary)]">Formula: <span className="font-mono text-white">Instance Fee + Storage Fee + Traffic Fee</span></p>
                <div className="text-[10px] text-[var(--text-secondary)] mt-1 space-y-0.5">
                  <p>Instance: ${containerRegistryPricing.instancePerHour}/hr \u00d7 720 = <span className="text-white">${(containerRegistryPricing.instancePerHour * 720).toFixed(2)}</span></p>
                  <p>Storage: ${containerRegistryPricing.storagePerGiBPerMonth}/GiB/mo \u00d7 {infraConfig.crStorageGiB} GiB = <span className="text-white">${(containerRegistryPricing.storagePerGiBPerMonth * infraConfig.crStorageGiB).toFixed(2)}</span></p>
                  <p>Traffic: ${containerRegistryPricing.publicNetworkOutflowPerGB}/GB \u00d7 {infraConfig.crPublicTrafficGB} GB = <span className="text-white">${(containerRegistryPricing.publicNetworkOutflowPerGB * infraConfig.crPublicTrafficGB).toFixed(2)}</span></p>
                  <p className="pt-1 border-t border-[var(--border-color)]/30">Total = <span className="text-green-400 font-medium">${result.containerRegistryMonthly.toFixed(2)}/mo</span></p>
                </div>
              </>
            )}
          </div>

          {/* 7. EBS */}
          <div className={`bg-[var(--bg-primary)] rounded-lg p-4 border border-[var(--border-color)]/50 ${!infraConfig.ebsEnabled ? "opacity-40" : ""}`}>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[10px] font-bold text-white bg-yellow-500/20 px-2 py-0.5 rounded">7</span>
              <span className="text-xs font-semibold text-yellow-400">EBS (Persistent Volume)</span>
              {!infraConfig.ebsEnabled && <span className="text-[10px] text-red-400">OFF</span>}
            </div>
            {infraConfig.ebsEnabled && (
              <>
                <p className="text-[10px] text-[var(--text-secondary)]">Formula: <span className="font-mono text-white">Size (GB) \u00d7 $/GB/mo</span></p>
                <p className="text-xs text-white mt-1">{infraConfig.ebsSizeGB} GB \u00d7 ${(volumePricing.find((v) => v.type === infraConfig.ebsType)?.subscriptionPerGiBPerMonth || 0).toFixed(4)}/GB/mo = <span className="text-green-400 font-medium">${result.ebsMonthly.toFixed(2)}/mo</span></p>
                <p className="text-[10px] text-[var(--text-secondary)] mt-0.5">Type: {infraConfig.ebsType}</p>
              </>
            )}
          </div>

          {/* 8. VPC - Free */}
          <div className="bg-[var(--bg-primary)] rounded-lg p-4 border border-green-500/20">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[10px] font-bold text-white bg-green-500/20 px-2 py-0.5 rounded">8</span>
              <span className="text-xs font-semibold text-green-400">VPC (Virtual Private Cloud)</span>
              <span className="text-[10px] text-green-400">FREE</span>
            </div>
            <p className="text-[10px] text-[var(--text-secondary)]">VPC, Subnet, Route Table, Security Group \u2014 semua <span className="text-green-400 font-medium">gratis</span>. $0.00/mo</p>
          </div>

          {/* 9. TLS */}
          <div className={`bg-[var(--bg-primary)] rounded-lg p-4 border border-[var(--border-color)]/50 ${!infraConfig.tlsEnabled ? "opacity-40" : ""}`}>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[10px] font-bold text-white bg-teal-500/20 px-2 py-0.5 rounded">9</span>
              <span className="text-xs font-semibold text-teal-400">{tlsPricing.label}</span>
              {!infraConfig.tlsEnabled && <span className="text-[10px] text-red-400">OFF</span>}
            </div>
            {infraConfig.tlsEnabled && (
              <>
                <p className="text-[10px] text-[var(--text-secondary)]">Formula: <span className="font-mono text-white">Write Fee + Storage Fee</span></p>
                <div className="text-[10px] text-[var(--text-secondary)] mt-1 space-y-0.5">
                  <p>Write: ${tlsPricing.writePerGB}/GB \u00d7 {infraConfig.tlsWriteGB} GB = <span className="text-white">${(tlsPricing.writePerGB * infraConfig.tlsWriteGB).toFixed(2)}</span></p>
                  <p>Storage: ${tlsPricing.storagePerGiBPerMonth}/GiB/mo \u00d7 {infraConfig.tlsStorageGiB} GiB = <span className="text-white">${(tlsPricing.storagePerGiBPerMonth * infraConfig.tlsStorageGiB).toFixed(2)}</span></p>
                  <p className="pt-1 border-t border-[var(--border-color)]/30">Total = <span className="text-green-400 font-medium">${result.tlsMonthly.toFixed(2)}/mo</span></p>
                </div>
              </>
            )}
          </div>

          {/* 10. FileNAS */}
          <div className={`bg-[var(--bg-primary)] rounded-lg p-4 border border-[var(--border-color)]/50 ${!infraConfig.nasEnabled ? "opacity-40" : ""}`}>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[10px] font-bold text-white bg-amber-500/20 px-2 py-0.5 rounded">10</span>
              <span className="text-xs font-semibold text-amber-400">{fileNasPricing.label}</span>
              {!infraConfig.nasEnabled && <span className="text-[10px] text-red-400">OFF</span>}
            </div>
            {infraConfig.nasEnabled && (
              <>
                <p className="text-[10px] text-[var(--text-secondary)]">Formula: <span className="font-mono text-white">Size (GiB) \u00d7 $/GiB/mo</span></p>
                <p className="text-xs text-white mt-1">{infraConfig.nasSizeGiB} GiB \u00d7 ${fileNasPricing.perGiBPerMonth}/GiB/mo = <span className="text-green-400 font-medium">${result.nasMonthly.toFixed(2)}/mo</span></p>
              </>
            )}
          </div>

          {/* 11. VMP */}
          <div className={`bg-[var(--bg-primary)] rounded-lg p-4 border border-[var(--border-color)]/50 ${!infraConfig.vmpEnabled ? "opacity-40" : ""}`}>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[10px] font-bold text-white bg-violet-500/20 px-2 py-0.5 rounded">11</span>
              <span className="text-xs font-semibold text-violet-400">{vmpPricing.label}</span>
              {!infraConfig.vmpEnabled && <span className="text-[10px] text-red-400">OFF</span>}
            </div>
            {infraConfig.vmpEnabled && (
              <>
                <p className="text-[10px] text-[var(--text-secondary)]">Formula: <span className="font-mono text-white">Samples (millions) \u00d7 $/million</span></p>
                <p className="text-xs text-white mt-1">{infraConfig.vmpSamplesMillion}M samples \u00d7 ${vmpPricing.samplesPerMillion}/M = <span className="text-green-400 font-medium">${result.vmpMonthly.toFixed(2)}/mo</span></p>
              </>
            )}
          </div>
        </div>

        {/* Grand Total */}
        <div className="mt-4 pt-3 border-t-2 border-[var(--border-color)] bg-gradient-to-r from-green-500/10 to-emerald-500/10 rounded-lg p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-green-300/80">Grand Total (All Components)</p>
            <p className="text-[10px] text-green-300/60">Compute ${totalComputeMonthly.toFixed(2)} + Infra ${totalInfraMonthly.toFixed(2)}</p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold text-green-400">${totalMonthly.toFixed(2)}<span className="text-sm text-green-300/60">/mo</span></p>
            <p className="text-xs text-green-300/60">${(totalMonthly * 12).toFixed(2)}/yr</p>
          </div>
        </div>
      </div>

      {/* VKE Infrastructure Costs - All billing services */}
      <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] p-5">
        <h3 className="text-sm font-semibold text-white mb-3">VKE Infrastructure Costs</h3>
        <p className="text-[10px] text-[var(--text-secondary)] mb-3">
          VKE uses multiple Byteplus services.{" "}
          <a href="https://docs.byteplus.com/en/docs/vke/Billing" target="_blank" rel="noopener" className="text-purple-400 hover:underline">Documentation</a>
        </p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {/* NAT Gateway */}
          <div className={`bg-[var(--bg-primary)] rounded-lg p-3 ${!infraConfig.natGatewayEnabled ? "opacity-40" : ""}`}>
            <p className="text-[10px] text-[var(--text-secondary)] uppercase">{natGatewayPricing.label}</p>
            <p className="text-sm font-semibold text-white mt-1">${result.natGatewayMonthly.toFixed(2)}</p>
            <p className="text-[10px] text-[var(--text-secondary)]">
              {infraConfig.natGatewayEnabled ? `${infraConfig.natGatewayNewConnPerSec} new/s, ${infraConfig.natGatewayConcurrentConn} concurrent, ${infraConfig.natGatewayDataGB}GB` : "OFF"}
            </p>
          </div>
          {/* CLB */}
          <div className={`bg-[var(--bg-primary)] rounded-lg p-3 ${!infraConfig.clbEnabled ? "opacity-40" : ""}`}>
            <p className="text-[10px] text-[var(--text-secondary)] uppercase">{clbPricing.label}</p>
            <p className="text-sm font-semibold text-white mt-1">${result.clbMonthly.toFixed(2)}</p>
            <p className="text-[10px] text-[var(--text-secondary)]">
              {infraConfig.clbEnabled ? `Spec: ${infraConfig.clbSpec}` : "OFF"}
            </p>
          </div>
          {/* EIP */}
          <div className={`bg-[var(--bg-primary)] rounded-lg p-3 ${!infraConfig.eipEnabled ? "opacity-40" : ""}`}>
            <p className="text-[10px] text-[var(--text-secondary)] uppercase">EIP (Cluster API)</p>
            <p className="text-sm font-semibold text-white mt-1">${result.eipMonthly.toFixed(2)}</p>
            <p className="text-[10px] text-[var(--text-secondary)]">
              {infraConfig.eipEnabled ? `${infraConfig.eipBandwidthMbps} Mbps` : "OFF"}
            </p>
          </div>
          {/* Container Registry */}
          <div className={`bg-[var(--bg-primary)] rounded-lg p-3 ${!infraConfig.crEnabled ? "opacity-40" : ""}`}>
            <p className="text-[10px] text-[var(--text-secondary)] uppercase">{containerRegistryPricing.label}</p>
            <p className="text-sm font-semibold text-white mt-1">${result.containerRegistryMonthly.toFixed(2)}</p>
            <p className="text-[10px] text-[var(--text-secondary)]">
              {infraConfig.crEnabled ? `${infraConfig.crStorageGiB} GiB storage, ${infraConfig.crPublicTrafficGB}GB traffic` : "OFF"}
            </p>
          </div>
          {/* EBS */}
          <div className={`bg-[var(--bg-primary)] rounded-lg p-3 ${!infraConfig.ebsEnabled ? "opacity-40" : ""}`}>
            <p className="text-[10px] text-[var(--text-secondary)] uppercase">EBS (Persistent Vol)</p>
            <p className="text-sm font-semibold text-white mt-1">${result.ebsMonthly.toFixed(2)}</p>
            <p className="text-[10px] text-[var(--text-secondary)]">
              {infraConfig.ebsEnabled ? `${infraConfig.ebsType} ${infraConfig.ebsSizeGB}GB` : "OFF"}
            </p>
          </div>
          {/* VPC - Free */}
          <div className="bg-[var(--bg-primary)] rounded-lg p-3 border border-green-500/20">
            <p className="text-[10px] text-green-400 uppercase">{vpcPricing.label}</p>
            <p className="text-sm font-semibold text-green-400 mt-1">$0.00</p>
            <p className="text-[10px] text-[var(--text-secondary)]">Free (all features)</p>
          </div>
          {/* VKE Cluster Management */}
          <div className="bg-[var(--bg-primary)] rounded-lg p-3 border border-purple-500/20">
            <p className="text-[10px] text-purple-400 uppercase">{vkeClusterPricing.label}</p>
            <p className="text-sm font-semibold text-white mt-1">${result.vkeClusterMonthly.toFixed(2)}</p>
            <p className="text-[10px] text-[var(--text-secondary)]">{infraConfig.vkeClusterCount} cluster(s) x ${vkeClusterPricing.perHour}/hr</p>
          </div>
          {/* TLS */}
          <div className={`bg-[var(--bg-primary)] rounded-lg p-3 ${!infraConfig.tlsEnabled ? "opacity-40" : ""}`}>
            <p className="text-[10px] text-[var(--text-secondary)] uppercase">{tlsPricing.label}</p>
            <p className="text-sm font-semibold text-white mt-1">${result.tlsMonthly.toFixed(2)}</p>
            <p className="text-[10px] text-[var(--text-secondary)]">
              {infraConfig.tlsEnabled ? `${infraConfig.tlsWriteGB}GB write, ${infraConfig.tlsStorageGiB}GiB` : "OFF"}
            </p>
          </div>
          {/* FileNAS */}
          <div className={`bg-[var(--bg-primary)] rounded-lg p-3 ${!infraConfig.nasEnabled ? "opacity-40" : ""}`}>
            <p className="text-[10px] text-[var(--text-secondary)] uppercase">{fileNasPricing.label}</p>
            <p className="text-sm font-semibold text-white mt-1">${result.nasMonthly.toFixed(2)}</p>
            <p className="text-[10px] text-[var(--text-secondary)]">
              {infraConfig.nasEnabled ? `${infraConfig.nasSizeGiB} GiB` : "OFF"}
            </p>
          </div>
          {/* VMP */}
          <div className={`bg-[var(--bg-primary)] rounded-lg p-3 ${!infraConfig.vmpEnabled ? "opacity-40" : ""}`}>
            <p className="text-[10px] text-[var(--text-secondary)] uppercase">{vmpPricing.label}</p>
            <p className="text-sm font-semibold text-white mt-1">${result.vmpMonthly.toFixed(2)}</p>
            <p className="text-[10px] text-[var(--text-secondary)]">
              {infraConfig.vmpEnabled ? `${infraConfig.vmpSamplesMillion}M samples` : "OFF"}
            </p>
          </div>
        </div>
        {/* Infra Total */}
        <div className="mt-3 pt-3 border-t border-[var(--border-color)] flex justify-between items-center">
          <span className="text-xs font-medium text-[var(--text-secondary)]">Infrastructure Total (Monthly)</span>
          <span className="text-lg font-bold text-purple-400">${totalInfraMonthly.toFixed(2)}</span>
        </div>
      </div>

      {/* Yearly estimate */}
      <div className="bg-gradient-to-r from-green-500/10 to-emerald-500/10 border border-green-500/20 rounded-xl p-5 text-center">
        <p className="text-sm text-green-300/80 mb-1">Estimasi biaya tahunan</p>
        <p className="text-4xl font-bold text-green-400">${(totalMonthly * 12).toFixed(2)}</p>
        <p className="text-xs text-green-300/60 mt-1">dengan Byteplus VKE ({result.targetRegion})</p>
        <div className="flex justify-center gap-4 md:gap-8 mt-3 flex-wrap">
          <div>
            <p className="text-xs text-green-300/60">Compute (Monthly)</p>
            <p className="text-lg font-semibold text-green-400">${totalComputeMonthly.toFixed(2)}</p>
          </div>
          <div>
            <p className="text-xs text-green-300/60">Cluster Mgmt</p>
            <p className="text-lg font-semibold text-green-400">${result.vkeClusterMonthly.toFixed(2)}</p>
          </div>
          <div>
            <p className="text-xs text-green-300/60">NAT Gateway</p>
            <p className="text-lg font-semibold text-green-400">${result.natGatewayMonthly.toFixed(2)}</p>
          </div>
          <div>
            <p className="text-xs text-green-300/60">CLB</p>
            <p className="text-lg font-semibold text-green-400">${result.clbMonthly.toFixed(2)}</p>
          </div>
          <div>
            <p className="text-xs text-green-300/60">Infrastructure (Monthly)</p>
            <p className="text-lg font-semibold text-green-400">${totalInfraMonthly.toFixed(2)}</p>
          </div>
        </div>
        <p className="text-[10px] text-green-300/50 mt-3">
          {isEcsMode
            ? "ECS worker nodes use pay-as-you-go billing. VKE cluster management fee applies per cluster."
            : "VCI uses per-second billing. Running containers fewer hours/day reduces cost proportionally."}
        </p>
      </div>
    </div>
  );
}
