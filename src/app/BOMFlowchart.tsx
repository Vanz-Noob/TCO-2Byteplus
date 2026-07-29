"use client";

import { useState, useCallback, useRef, useMemo, memo } from "react";
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  type Connection,
  type NodeProps,
  Handle,
  Position,
  ReactFlowProvider,
} from "reactflow";
import "reactflow/dist/style.css";
import { toPng, toJpeg } from "html-to-image";
import jsPDF from "jspdf";
import type { TCOResult as TCOResultType, VCIResult, RDSResult, BOMSelection } from "@/lib/types";
import { calcAllAddons } from "@/lib/additional-pricing";

interface Props {
  result: TCOResultType;
  vciResult?: VCIResult | null;
  rdsResult?: RDSResult | null;
  bomSelections?: BOMSelection[];
  addonsSelection?: any;
}

// ============================================================
// BOM Node Types & Custom Components
// ============================================================

interface BOMNodeData {
  label: string;
  category: string;
  qty?: number;
  price?: number;
  specs?: string;
  nodeType: "root" | "ecs" | "vke" | "rds" | "others";
  [key: string]: unknown;
}

const CATEGORY_COLORS: Record<string, string> = {
  root: "#1e293b",
  ecs: "#4f46e5",
  vke: "#7c3aed",
  rds: "#d97706",
  others: "#0891b2",
};

const CATEGORY_LABELS: Record<string, string> = {
  root: "BOM Root",
  ecs: "ECS (Compute)",
  vke: "VKE (Kubernetes)",
  rds: "RDS (Database)",
  others: "Others (Infrastructure)",
};

// Custom BOM Node Component
const BOMNode = memo(({ data, selected }: NodeProps<BOMNodeData>) => {
  const color = CATEGORY_COLORS[data.nodeType] || "#475569";
  return (
    <div
      className="rounded-lg border-2 px-3 py-2 shadow-lg transition-all min-w-[180px] max-w-[260px]"
      style={{
        borderColor: selected ? "#22d3ee" : color,
        backgroundColor: "#1e293b",
        borderWidth: selected ? "3px" : "2px",
      }}
    >
      <Handle type="target" position={Position.Top} style={{ background: color, width: 10, height: 10 }} />

      {/* Node header */}
      <div className="flex items-center gap-2 mb-1">
        <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color }} />
        <span className="text-[11px] font-bold text-white truncate">{data.label}</span>
      </div>

      {/* Category badge */}
      <div className="text-[9px] px-1.5 py-0.5 rounded-full inline-block mb-1" style={{ backgroundColor: color + "22", color: color }}>
        {CATEGORY_LABELS[data.nodeType] || data.category}
      </div>

      {/* Specs */}
      {data.specs && (
        <div className="text-[9px] text-slate-400 leading-tight mb-1">{data.specs}</div>
      )}

      {/* Footer: qty + price */}
      <div className="flex items-center justify-between text-[9px] text-slate-300 border-t border-slate-700 pt-1 mt-1">
        {data.qty && data.qty > 1 && <span>Qty: {data.qty}</span>}
        {data.price != null && <span className="text-green-400 font-medium">${data.price.toFixed(2)}</span>}
      </div>

      <Handle type="source" position={Position.Bottom} style={{ background: color, width: 10, height: 10 }} />
    </div>
  );
});

BOMNode.displayName = "BOMNode";

const nodeTypes = { bomNode: BOMNode };

// ============================================================
// Build Flowchart from BOM Data
// ============================================================

function buildFlowchartData(
  result: TCOResultType,
  vciResult?: VCIResult | null,
  rdsResult?: RDSResult | null,
  bomSelections?: BOMSelection[],
  addonsSelection?: any
): { nodes: Node<BOMNodeData>[]; edges: Edge[] } {
  const nodes: Node<BOMNodeData>[] = [];
  const edges: Edge[] = [];

  // Root node (center top)
  const rootId = "bom-root";
  nodes.push({
    id: rootId,
    type: "bomNode",
    position: { x: 400, y: 0 },
    data: {
      label: `BOM: ${result.targetRegion}`,
      category: "root",
      nodeType: "root",
      specs: `${result.comparisons.length} ECS + ${vciResult?.workloads?.length || 0} VKE + ${rdsResult?.instances?.length || 0} RDS`,
    },
  });

  // === Category nodes ===
  const categories: { id: string; label: string; nodeType: BOMNodeData["nodeType"]; x: number; y: number }[] = [
    { id: "cat-ecs", label: "Elastic Compute Services", nodeType: "ecs", x: 100, y: 150 },
    { id: "cat-vke", label: "Kubernetes / VKE", nodeType: "vke", x: 350, y: 150 },
    { id: "cat-rds", label: "Databases (RDS)", nodeType: "rds", x: 600, y: 150 },
    { id: "cat-others", label: "Others (Infrastructure)", nodeType: "others", x: 850, y: 150 },
  ];

  for (const cat of categories) {
    nodes.push({
      id: cat.id,
      type: "bomNode",
      position: { x: cat.x, y: cat.y },
      data: { label: cat.label, category: cat.nodeType, nodeType: cat.nodeType },
    });
    edges.push({
      id: `e-${rootId}-${cat.id}`,
      source: rootId,
      target: cat.id,
      animated: true,
      style: { stroke: CATEGORY_COLORS[cat.nodeType], strokeWidth: 2 },
    });
  }

  let itemY = 300;
  const itemSpacing = 120;

  // === ECS items ===
  const ecsItems = result.comparisons;
  if (ecsItems.length > 0) {
    for (let i = 0; i < ecsItems.length; i++) {
      const c = ecsItems[i];
      const inst = c.matchedByteplus;
      const sel = bomSelections?.find(s => s.instanceType === inst.instanceType);
      const qty = sel?.count || 1;
      const nodeId = `ecs-${i}`;
      nodes.push({
        id: nodeId,
        type: "bomNode",
        position: { x: 50 + (i % 2) * 200, y: itemY + Math.floor(i / 2) * itemSpacing },
        data: {
          label: inst.instanceType,
          category: "ECS",
          nodeType: "ecs",
          qty,
          price: inst.pricePerMonth * qty,
          specs: `${inst.vcpu} Core, ${inst.memoryGB}GB RAM | ${c.instanceAddOn.osType || "Linux"}`,
        },
      });
      edges.push({ id: `e-cat-ecs-${nodeId}`, source: "cat-ecs", target: nodeId, style: { stroke: CATEGORY_COLORS.ecs, strokeWidth: 1.5 } });
    }
    itemY += Math.ceil(ecsItems.length / 2) * itemSpacing + 20;
  }

  // === VKE items ===
  let vkeCount = 0;
  if (vciResult) {
    if (vciResult.ecsNodeResults) {
      for (const n of vciResult.ecsNodeResults) {
        const nodeId = `vke-node-${vkeCount}`;
        nodes.push({
          id: nodeId,
          type: "bomNode",
          position: { x: 300 + (vkeCount % 2) * 180, y: itemY },
          data: {
            label: `VKE Node ${n.instanceType}`,
            category: "VKE",
            nodeType: "vke",
            price: n.pricePerMonth,
            specs: `${n.vcpu} Core, ${n.memoryGB}GB`,
          },
        });
        edges.push({ id: `e-cat-vke-${nodeId}`, source: "cat-vke", target: nodeId, style: { stroke: CATEGORY_COLORS.vke, strokeWidth: 1.5 } });
        vkeCount++;
      }
      itemY += Math.ceil(vkeCount / 2) * itemSpacing + 20;
    }
    const wlCount = 0;
    for (let i = 0; i < vciResult.workloads.length; i++) {
      const w = vciResult.workloads[i];
      const nodeId = `vke-wl-${i}`;
      nodes.push({
        id: nodeId,
        type: "bomNode",
        position: { x: 300 + (i % 2) * 180, y: itemY },
        data: {
          label: `VCI ${w.workload.name}`,
          category: "VKE",
          nodeType: "vke",
          qty: w.workload.replicas,
          price: w.totalMonthly,
          specs: `${w.workload.vcpu} vCPU, ${w.workload.memoryGB}GB | ${w.workload.family}`,
        },
      });
      edges.push({ id: `e-cat-vke-${nodeId}`, source: "cat-vke", target: nodeId, style: { stroke: CATEGORY_COLORS.vke, strokeWidth: 1.5 } });
    }
    if (vciResult.workloads.length > 0) itemY += Math.ceil(vciResult.workloads.length / 2) * itemSpacing + 20;
  }

  // === RDS items ===
  if (rdsResult) {
    for (let i = 0; i < rdsResult.instances.length; i++) {
      const r = rdsResult.instances[i];
      const nodeId = `rds-${i}`;
      nodes.push({
        id: nodeId,
        type: "bomNode",
        position: { x: 550 + (i % 2) * 180, y: itemY },
        data: {
          label: r.config.spec || "redis",
          category: "RDS",
          nodeType: "rds",
          qty: r.config.nodeCount,
          price: r.totalMonthly,
          specs: `${r.config.engine} | ${r.vcpu}C/${r.memoryGB}G | ${r.config.storageGB}GB`,
        },
      });
      edges.push({ id: `e-cat-rds-${nodeId}`, source: "cat-rds", target: nodeId, style: { stroke: CATEGORY_COLORS.rds, strokeWidth: 1.5 } });
    }
    itemY += Math.ceil(rdsResult.instances.length / 2) * itemSpacing + 20;
  }

  // === Others items ===
  const ecsEipMonthly = result.comparisons.reduce((s, c) => s + (c.addOnCosts.eipMonthly || 0), 0);
  const ecsSnapshotMonthly = result.comparisons.reduce((s, c) => s + (c.addOnCosts.snapshotMonthly || 0), 0);
  const ecsSystemDiskMonthly = result.comparisons.reduce((s, c) => s + (c.addOnCosts.systemDiskMonthly || 0), 0);
  const ecsDataDiskMonthly = result.comparisons.reduce((s, c) => s + (c.addOnCosts.dataDiskMonthly || 0), 0);
  const ecsOSMonthly = result.comparisons.reduce((s, c) => s + (c.addOnCosts.osMonthly || 0), 0);
  const othersItems: { label: string; specs: string; price: number; qty?: number }[] = [];

  if (ecsSystemDiskMonthly > 0) othersItems.push({ label: "System Disk", specs: `${result.defaultAddOns?.systemDiskType || "ESSD_PL0"} | ${result.defaultAddOns?.systemDiskSizeGB || 40}GB × ${result.comparisons.length} inst`, price: ecsSystemDiskMonthly, qty: result.comparisons.length });
  if (ecsDataDiskMonthly > 0) othersItems.push({ label: "Data Disk", specs: `${result.defaultAddOns?.dataDiskType || "ESSD_PL0"} | ${result.defaultAddOns?.dataDiskSizeGB || 0}GB × ${result.defaultAddOns?.dataDiskCount || 0}`, price: ecsDataDiskMonthly });
  if (ecsOSMonthly > 0) othersItems.push({ label: "OS License", specs: `${result.defaultAddOns?.osType || "Linux"} | ${result.comparisons.length} instance`, price: ecsOSMonthly, qty: result.comparisons.length });
  if (ecsEipMonthly > 0) othersItems.push({ label: "EIP", specs: `${result.comparisons.length} IP | ${result.defaultAddOns?.eipEgressGB || 50}GB egress`, price: ecsEipMonthly, qty: result.comparisons.length });
  if (ecsSnapshotMonthly > 0) othersItems.push({ label: "Snapshot", specs: "ECS disk snapshot", price: ecsSnapshotMonthly });

  if (vciResult) {
    if (vciResult.vkeClusterMonthly > 0) othersItems.push({ label: "VKE Cluster Mgmt", specs: "Control plane", price: vciResult.vkeClusterMonthly });
    if (vciResult.natGatewayMonthly > 0) othersItems.push({ label: "NAT Gateway", specs: "Pay-by-CU", price: vciResult.natGatewayMonthly });
    if (vciResult.clbMonthly > 0) othersItems.push({ label: "CLB", specs: vciResult.infraConfig.clbSpec, price: vciResult.clbMonthly });
    if (vciResult.eipMonthly > 0) othersItems.push({ label: "EIP (VKE)", specs: vciResult.infraConfig.eipBillingMode === "traffic" ? `${vciResult.infraConfig.eipEgressGB}GB egress` : `${vciResult.infraConfig.eipBandwidthMbps}Mbps`, price: vciResult.eipMonthly });
    if (vciResult.containerRegistryMonthly > 0) othersItems.push({ label: "Container Registry", specs: "CR Enterprise", price: vciResult.containerRegistryMonthly });
    if (vciResult.ebsMonthly > 0) othersItems.push({ label: "EBS", specs: `${vciResult.infraConfig.ebsType} ${vciResult.infraConfig.ebsSizeGB}GB`, price: vciResult.ebsMonthly });
    if (vciResult.tlsMonthly > 0) othersItems.push({ label: "TLS", specs: "Log service", price: vciResult.tlsMonthly });
    if (vciResult.nasMonthly > 0) othersItems.push({ label: "FileNAS", specs: `${vciResult.infraConfig.nasSizeGiB} GiB`, price: vciResult.nasMonthly });
    if (vciResult.vmpMonthly > 0) othersItems.push({ label: "VMP", specs: "Monitoring", price: vciResult.vmpMonthly });
  }

  // Standalone addon selections (EBS, FileNAS, TOS, NAT, VPN, LB)
  if (addonsSelection) {
    const addonCosts = calcAllAddons(addonsSelection);
    for (const a of addonCosts) {
      if (a.monthly > 0) othersItems.push({ label: a.name, specs: a.usage, price: a.monthly });
    }
  }

  for (let i = 0; i < othersItems.length; i++) {
    const item = othersItems[i];
    const nodeId = `others-${i}`;
    nodes.push({
      id: nodeId,
      type: "bomNode",
      position: { x: 800 + (i % 2) * 160, y: 300 + Math.floor(i / 2) * itemSpacing },
      data: {
        label: item.label,
        category: "Others",
        nodeType: "others",
        qty: item.qty,
        price: item.price,
        specs: item.specs,
      },
    });
    edges.push({ id: `e-cat-others-${nodeId}`, source: "cat-others", target: nodeId, style: { stroke: CATEGORY_COLORS.others, strokeWidth: 1.5 } });
  }

  return { nodes, edges };
}

// ============================================================
// Main BOMFlowchart Component
// ============================================================

function FlowchartInner({ result, vciResult, rdsResult, bomSelections, addonsSelection }: Props) {
  const flowRef = useRef<HTMLDivElement>(null);
  const [selectedNode, setSelectedNode] = useState<Node<BOMNodeData> | null>(null);

  const { nodes: initialNodes, edges: initialEdges } = useMemo(
    () => buildFlowchartData(result, vciResult, rdsResult, bomSelections, addonsSelection),
    [result, vciResult, rdsResult, bomSelections, addonsSelection]
  );

  const [nodes, setNodes, onNodesChange] = useNodesState<BOMNodeData>(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const onConnect = useCallback((params: Connection) => setEdges((eds) => addEdge(params, eds)), [setEdges]);

  // Handle node click
  const onNodeClick = useCallback((_: React.MouseEvent, node: Node<BOMNodeData>) => {
    setSelectedNode(node);
    // Highlight path to root
    setNodes((nds) =>
      nds.map((n) => ({
        ...n,
        selected: n.id === node.id,
      }))
    );
  }, [setNodes]);

  // Export functions
  const exportImage = useCallback(async (format: "png" | "jpeg") => {
    if (!flowRef.current) return;
    const options = { backgroundColor: "#0f172a", quality: 0.95, pixelRatio: 2 };
    const dataUrl = format === "png" ? await toPng(flowRef.current, options) : await toJpeg(flowRef.current, options);
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `bom-flowchart-${new Date().toISOString().split("T")[0]}.${format}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }, []);

  const exportPDF = useCallback(async () => {
    if (!flowRef.current) return;
    const dataUrl = await toPng(flowRef.current, { backgroundColor: "#0f172a", pixelRatio: 2 });
    const pdf = new jsPDF({ orientation: "landscape", unit: "px", format: [flowRef.current.offsetWidth, flowRef.current.offsetHeight] });
    pdf.addImage(dataUrl, "PNG", 0, 0, flowRef.current.offsetWidth, flowRef.current.offsetHeight);
    pdf.save(`bom-flowchart-${new Date().toISOString().split("T")[0]}.pdf`);
  }, []);

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-bold text-white">BOM Flowchart</h3>
          <span className="text-[10px] text-slate-400">{nodes.length} nodes | {edges.length} connections</span>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => exportImage("png")} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 hover:bg-indigo-600/30 transition-colors">
            Export PNG
          </button>
          <button onClick={() => exportImage("jpeg")} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-green-600/20 text-green-400 border border-green-500/30 hover:bg-green-600/30 transition-colors">
            Export JPEG
          </button>
          <button onClick={exportPDF} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-600/20 text-red-400 border border-red-500/30 hover:bg-red-600/30 transition-colors">
            Export PDF
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 flex-wrap text-[10px]">
        {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
          <div key={key} className="flex items-center gap-1">
            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[key] }} />
            <span className="text-slate-400">{label}</span>
          </div>
        ))}
        <div className="flex items-center gap-1">
          <div className="w-4 h-0.5 bg-cyan-400" />
          <span className="text-slate-400">Selected</span>
        </div>
      </div>

      {/* Flowchart canvas */}
      <div ref={flowRef} className="bg-slate-900 rounded-xl border border-slate-700 overflow-hidden" style={{ height: "600px", width: "100%" }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeClick={onNodeClick}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.15 }}
          minZoom={0.2}
          maxZoom={2.5}
          attributionPosition="bottom-left"
          defaultEdgeOptions={{ type: "smoothstep" }}
        >
          <Background color="#334155" gap={20} size={1.5} />
          <Controls className="!bg-slate-800 !border-slate-700" />
          <MiniMap
            className="!bg-slate-800 !border-slate-700"
            nodeColor={(node) => {
              const data = node.data as BOMNodeData;
              return CATEGORY_COLORS[data?.nodeType] || "#64748b";
            }}
            maskColor="rgba(15, 23, 42, 0.7)"
          />
        </ReactFlow>
      </div>

      {/* Selected node detail panel */}
      {selectedNode && (
        <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-sm font-bold text-white">{selectedNode.data.label}</h4>
            <button onClick={() => { setSelectedNode(null); setNodes((nds) => nds.map((n) => ({ ...n, selected: false }))); }} className="text-slate-400 hover:text-white text-xs">
              ✕ Close
            </button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div><span className="text-slate-500">Category:</span> <span className="text-slate-300">{CATEGORY_LABELS[selectedNode.data.nodeType]}</span></div>
            {selectedNode.data.qty != null && <div><span className="text-slate-500">Quantity:</span> <span className="text-slate-300">{selectedNode.data.qty}</span></div>}
            {selectedNode.data.price != null && <div><span className="text-slate-500">Price/mo:</span> <span className="text-green-400">${selectedNode.data.price.toFixed(2)}</span></div>}
            {selectedNode.data.specs && <div><span className="text-slate-500">Specs:</span> <span className="text-slate-300">{selectedNode.data.specs}</span></div>}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// Export wrapper with ReactFlowProvider
// ============================================================

export default function BOMFlowchart(props: Props) {
  return (
    <ReactFlowProvider>
      <FlowchartInner {...props} />
    </ReactFlowProvider>
  );
}
