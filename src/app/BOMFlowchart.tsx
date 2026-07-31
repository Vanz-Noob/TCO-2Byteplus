"use client";

import { useState, useCallback, useRef, useMemo, useEffect, memo } from "react";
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
  type Edge as EdgeType,
  Handle,
  Position,
  ReactFlowProvider,
  ConnectionMode,
  MarkerType,
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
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
// Types & Constants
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

// Architecture connection rules: source → allowed targets
const VALID_CONNECTIONS: Record<string, string[]> = {
  root: ["ecs", "vke", "rds", "others"],
  ecs: ["rds", "others"],
  vke: ["rds", "others"],
  rds: [],
  others: [],
};

// Connection type labels for architecture edges
const ARCH_EDGE_LABELS: Record<string, string> = {
  "ecs-rds": "DB Access",
  "vke-rds": "DB Access",
  "ecs-others": "Uses Infra",
  "vke-others": "Uses Infra",
};

// localStorage key
const STORAGE_KEY = "bom-flowchart-edits";

// ============================================================
// Connection Validation
// ============================================================

/** Extract node type from node ID (e.g., "ecs-0" → "ecs", "cat-vke" → "vke") */
function getNodeTypeFromId(id: string): string {
  if (id === "bom-root") return "root";
  if (id.startsWith("cat-")) return id.replace("cat-", "");
  if (id.startsWith("ecs")) return "ecs";
  if (id.startsWith("vke")) return "vke";
  if (id.startsWith("rds")) return "rds";
  if (id.startsWith("others")) return "others";
  return "others";
}

/** Validate that a connection makes architectural sense */
function isValidConnection(sourceId: string, targetId: string): boolean {
  const sourceType = getNodeTypeFromId(sourceId);
  const targetType = getNodeTypeFromId(targetId);
  if (sourceType === targetType) return false; // No same-category connections
  const allowed = VALID_CONNECTIONS[sourceType] || [];
  return allowed.includes(targetType);
}

// ============================================================
// Custom Edge with Delete Button
// ============================================================

const CustomEdge = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  data,
  selected,
}: any) => {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition,
  });

  return (
    <>
      <BaseEdge id={id} path={edgePath} style={style} markerEnd={markerEnd} />
      <EdgeLabelRenderer>
        <div
          style={{
            position: "absolute",
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            pointerEvents: "all",
          }}
          className="nodrag nopan"
        >
          {data?.label && (
            <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-secondary)] whitespace-nowrap">
              {data.label}
            </span>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
};

const edgeTypes = { custom: CustomEdge };

// ============================================================
// Custom Node Component
// ============================================================

const BOMNode = memo(({ data, selected }: NodeProps<BOMNodeData>) => {
  const color = CATEGORY_COLORS[data.nodeType] || "#475569";
  return (
    <div
      className="rounded-lg border-2 px-3 py-2 shadow-lg transition-all min-w-[180px] max-w-[260px]"
      style={{
        borderColor: selected ? "#22d3ee" : color,
        backgroundColor: "var(--bg-card)",
        borderWidth: selected ? "3px" : "2px",
      }}
    >
      <Handle type="target" position={Position.Top} style={{ background: color, width: 10, height: 10 }} />
      <Handle type="target" position={Position.Left} style={{ background: color, width: 8, height: 8 }} />

      {/* Node header */}
      <div className="flex items-center gap-2 mb-1">
        <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color }} />
        <span className="text-[11px] font-bold text-[var(--text-primary)] truncate">{data.label}</span>
      </div>

      {/* Category badge */}
      <div className="text-[9px] px-1.5 py-0.5 rounded-full inline-block mb-1" style={{ backgroundColor: color + "22", color: color }}>
        {CATEGORY_LABELS[data.nodeType] || data.category}
      </div>

      {/* Specs */}
      {data.specs && (
        <div className="text-[9px] text-[var(--text-secondary)] leading-tight mb-1">{data.specs}</div>
      )}

      {/* Footer: qty + price */}
      <div className="flex items-center justify-between text-[9px] text-[var(--text-secondary)] border-t border-[var(--border-color)] pt-1 mt-1">
        {data.qty && data.qty > 1 && <span>Qty: {data.qty}</span>}
        {data.price != null && <span className="text-green-400 font-medium">${data.price.toFixed(2)}</span>}
      </div>

      <Handle type="source" position={Position.Bottom} style={{ background: color, width: 10, height: 10 }} />
      <Handle type="source" position={Position.Right} style={{ background: color, width: 8, height: 8 }} />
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

  const hasECS = result.comparisons.length > 0;
  const hasVKE = (vciResult?.workloads?.length || 0) > 0 || (vciResult?.ecsNodeResults?.length || 0) > 0;
  const hasRDS = (rdsResult?.instances?.length || 0) > 0;

  // === Root node ===
  const rootId = "bom-root";
  nodes.push({
    id: rootId,
    type: "bomNode",
    position: { x: 450, y: 0 },
    data: {
      label: `BOM: ${result.targetRegion}`,
      category: "root",
      nodeType: "root",
      specs: `${result.comparisons.length} ECS + ${vciResult?.workloads?.length || 0} VKE + ${rdsResult?.instances?.length || 0} RDS`,
    },
  });

  // === Category nodes (only show categories that have items) ===
  const activeCats: { id: string; label: string; nodeType: BOMNodeData["nodeType"]; x: number }[] = [];
  const colWidth = 280;
  let colIdx = 0;

  if (hasECS) {
    activeCats.push({ id: "cat-ecs", label: "Elastic Compute Services", nodeType: "ecs", x: colIdx * colWidth });
    colIdx++;
  }
  if (hasVKE) {
    activeCats.push({ id: "cat-vke", label: "Kubernetes / VKE", nodeType: "vke", x: colIdx * colWidth });
    colIdx++;
  }
  if (hasRDS) {
    activeCats.push({ id: "cat-rds", label: "Databases (RDS)", nodeType: "rds", x: colIdx * colWidth });
    colIdx++;
  }
  // Always show Others category (has infra items)
  activeCats.push({ id: "cat-others", label: "Others (Infrastructure)", nodeType: "others", x: colIdx * colWidth });
  colIdx++;

  // Center the categories
  const totalWidth = (colIdx - 1) * colWidth;
  const startX = 450 - totalWidth / 2;

  for (const cat of activeCats) {
    nodes.push({
      id: cat.id,
      type: "bomNode",
      position: { x: startX + cat.x, y: 120 },
      data: { label: cat.label, category: cat.nodeType, nodeType: cat.nodeType },
    });
    // Hierarchy edge: root → category
    edges.push({
      id: `h-${rootId}-${cat.id}`,
      source: rootId,
      target: cat.id,
      type: "custom",
      animated: true,
      style: { stroke: CATEGORY_COLORS[cat.nodeType], strokeWidth: 2, strokeDasharray: "5 3" },
      data: { label: "contains" },
    });
  }

  // === Item nodes ===
  let itemY = 280;
  const itemSpacing = 110;

  // ECS items
  if (hasECS) {
    const ecsItems = result.comparisons;
    for (let i = 0; i < ecsItems.length; i++) {
      const c = ecsItems[i];
      const inst = c.matchedByteplus;
      const sel = bomSelections?.find(s => s.instanceType === inst.instanceType);
      const qty = sel?.count || 1;
      const nodeId = `ecs-${i}`;
      nodes.push({
        id: nodeId,
        type: "bomNode",
        position: { x: startX + 0 * colWidth + (i % 2) * 180, y: itemY + Math.floor(i / 2) * itemSpacing },
        data: {
          label: inst.instanceType,
          category: "ECS",
          nodeType: "ecs",
          qty,
          price: inst.pricePerMonth * qty,
          specs: `${inst.vcpu} Core, ${inst.memoryGB}GB RAM | ${c.instanceAddOn.osType || "Linux"}`,
        },
      });
      edges.push({
        id: `h-cat-ecs-${nodeId}`, source: "cat-ecs", target: nodeId,
        type: "custom", style: { stroke: CATEGORY_COLORS.ecs, strokeWidth: 1.5 },
      });
    }
    itemY += Math.ceil(ecsItems.length / 2) * itemSpacing + 20;
  }

  // VKE items
  if (hasVKE) {
    let vkeCount = 0;
    const vkeCol = hasECS ? 1 : 0;
    if (vciResult?.ecsNodeResults) {
      for (const n of vciResult.ecsNodeResults) {
        const nodeId = `vke-node-${vkeCount}`;
        nodes.push({
          id: nodeId, type: "bomNode",
          position: { x: startX + vkeCol * colWidth + (vkeCount % 2) * 160, y: itemY },
          data: { label: `VKE Node ${n.instanceType}`, category: "VKE", nodeType: "vke", price: n.pricePerMonth, specs: `${n.vcpu} Core, ${n.memoryGB}GB` },
        });
        edges.push({ id: `h-cat-vke-${nodeId}`, source: "cat-vke", target: nodeId, type: "custom", style: { stroke: CATEGORY_COLORS.vke, strokeWidth: 1.5 } });
        vkeCount++;
      }
      itemY += Math.ceil(vkeCount / 2) * itemSpacing + 20;
    }
    if (vciResult) {
      for (let i = 0; i < vciResult.workloads.length; i++) {
        const w = vciResult.workloads[i];
        const nodeId = `vke-wl-${i}`;
        nodes.push({
          id: nodeId, type: "bomNode",
          position: { x: startX + vkeCol * colWidth + (i % 2) * 160, y: itemY },
          data: { label: `VCI ${w.workload.name}`, category: "VKE", nodeType: "vke", qty: w.workload.replicas, price: w.totalMonthly, specs: `${w.workload.vcpu} vCPU, ${w.workload.memoryGB}GB | ${w.workload.family}` },
        });
        edges.push({ id: `h-cat-vke-${nodeId}`, source: "cat-vke", target: nodeId, type: "custom", style: { stroke: CATEGORY_COLORS.vke, strokeWidth: 1.5 } });
      }
      if (vciResult.workloads.length > 0) itemY += Math.ceil(vciResult.workloads.length / 2) * itemSpacing + 20;
    }
  }

  // RDS items
  if (hasRDS) {
    const rdsCol = (hasECS ? 1 : 0) + (hasVKE ? 1 : 0);
    for (let i = 0; i < rdsResult!.instances.length; i++) {
      const r = rdsResult!.instances[i];
      const nodeId = `rds-${i}`;
      nodes.push({
        id: nodeId, type: "bomNode",
        position: { x: startX + rdsCol * colWidth + (i % 2) * 160, y: itemY },
        data: { label: r.config.spec || "redis", category: "RDS", nodeType: "rds", qty: r.config.nodeCount, price: r.totalMonthly, specs: `${r.config.engine} | ${r.vcpu}C/${r.memoryGB}G | ${r.config.storageGB}GB` },
      });
      edges.push({ id: `h-cat-rds-${nodeId}`, source: "cat-rds", target: nodeId, type: "custom", style: { stroke: CATEGORY_COLORS.rds, strokeWidth: 1.5 } });
    }
    itemY += Math.ceil(rdsResult!.instances.length / 2) * itemSpacing + 20;
  }

  // Others items
  const ecsEipMonthly = result.comparisons.reduce((s, c) => s + (c.addOnCosts.eipMonthly || 0), 0);
  const ecsSnapshotMonthly = result.comparisons.reduce((s, c) => s + (c.addOnCosts.snapshotMonthly || 0), 0);
  const ecsSystemDiskMonthly = result.comparisons.reduce((s, c) => s + (c.addOnCosts.systemDiskMonthly || 0), 0);
  const ecsDataDiskMonthly = result.comparisons.reduce((s, c) => s + (c.addOnCosts.dataDiskMonthly || 0), 0);
  const ecsOSMonthly = result.comparisons.reduce((s, c) => s + (c.addOnCosts.osMonthly || 0), 0);
  const othersItems: { label: string; specs: string; price: number; qty?: number }[] = [];

  if (ecsSystemDiskMonthly > 0) othersItems.push({ label: "System Disk", specs: `${result.defaultAddOns?.systemDiskType || "ESSD_PL0"} | ${result.defaultAddOns?.systemDiskSizeGB || 40}GB`, price: ecsSystemDiskMonthly, qty: result.comparisons.length });
  if (ecsDataDiskMonthly > 0) othersItems.push({ label: "Data Disk", specs: `${result.defaultAddOns?.dataDiskType || "ESSD_PL0"} | ${result.defaultAddOns?.dataDiskSizeGB || 0}GB`, price: ecsDataDiskMonthly });
  if (ecsOSMonthly > 0) othersItems.push({ label: "OS License", specs: `${result.defaultAddOns?.osType || "Linux"}`, price: ecsOSMonthly, qty: result.comparisons.length });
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

  if (addonsSelection) {
    const addonCosts = calcAllAddons(addonsSelection);
    for (const a of addonCosts) {
      if (a.monthly > 0) othersItems.push({ label: a.name, specs: a.usage, price: a.monthly });
    }
  }

  const othersCol = (hasECS ? 1 : 0) + (hasVKE ? 1 : 0) + (hasRDS ? 1 : 0);
  for (let i = 0; i < othersItems.length; i++) {
    const item = othersItems[i];
    const nodeId = `others-${i}`;
    nodes.push({
      id: nodeId, type: "bomNode",
      position: { x: startX + othersCol * colWidth + (i % 2) * 140, y: 280 + Math.floor(i / 2) * itemSpacing },
      data: { label: item.label, category: "Others", nodeType: "others", qty: item.qty, price: item.price, specs: item.specs },
    });
    edges.push({ id: `h-cat-others-${nodeId}`, source: "cat-others", target: nodeId, type: "custom", style: { stroke: CATEGORY_COLORS.others, strokeWidth: 1.5 } });
  }

  // === Architecture edges (logical data flow between categories) ===
  // These represent real cloud architecture connections
  const archEdgeStyle = (color: string) => ({
    stroke: color, strokeWidth: 2, strokeDasharray: "",
  });

  if (hasECS && hasRDS) {
    edges.push({
      id: "arch-ecs-rds", source: "cat-ecs", target: "cat-rds",
      type: "custom", animated: true,
      style: archEdgeStyle("#10b981"),
      markerEnd: { type: MarkerType.ArrowClosed, color: "#10b981" },
      data: { label: ARCH_EDGE_LABELS["ecs-rds"] },
    });
  }
  if (hasVKE && hasRDS) {
    edges.push({
      id: "arch-vke-rds", source: "cat-vke", target: "cat-rds",
      type: "custom", animated: true,
      style: archEdgeStyle("#10b981"),
      markerEnd: { type: MarkerType.ArrowClosed, color: "#10b981" },
      data: { label: ARCH_EDGE_LABELS["vke-rds"] },
    });
  }
  if (hasECS) {
    edges.push({
      id: "arch-ecs-others", source: "cat-ecs", target: "cat-others",
      type: "custom",
      style: archEdgeStyle("#0891b2"),
      markerEnd: { type: MarkerType.ArrowClosed, color: "#0891b2" },
      data: { label: ARCH_EDGE_LABELS["ecs-others"] },
    });
  }
  if (hasVKE) {
    edges.push({
      id: "arch-vke-others", source: "cat-vke", target: "cat-others",
      type: "custom",
      style: archEdgeStyle("#0891b2"),
      markerEnd: { type: MarkerType.ArrowClosed, color: "#0891b2" },
      data: { label: ARCH_EDGE_LABELS["vke-others"] },
    });
  }

  return { nodes, edges };
}

// ============================================================
// localStorage Persistence
// ============================================================

interface SavedFlowchart {
  nodes: Node<BOMNodeData>[];
  edges: Edge[];
  bomHash: string;
  timestamp: number;
}

function computeBomHash(props: Props): string {
  const ecsCount = props.result.comparisons.length;
  const vkeCount = props.vciResult?.workloads?.length || 0;
  const rdsCount = props.rdsResult?.instances?.length || 0;
  const region = props.result.targetRegion;
  return `${region}-${ecsCount}-${vkeCount}-${rdsCount}`;
}

function saveFlowchart(nodes: Node<BOMNodeData>[], edges: Edge[], bomHash: string) {
  try {
    const data: SavedFlowchart = { nodes, edges, bomHash, timestamp: Date.now() };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.warn("Failed to save flowchart:", e);
  }
}

function loadFlowchart(bomHash: string): SavedFlowchart | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as SavedFlowchart;
    if (data.bomHash !== bomHash) return null; // Stale data
    return data;
  } catch {
    return null;
  }
}

// ============================================================
// Main BOMFlowchart Component
// ============================================================

function FlowchartInner(props: Props) {
  const { result, vciResult, rdsResult, bomSelections, addonsSelection } = props;
  const flowRef = useRef<HTMLDivElement>(null);
  const [selectedNode, setSelectedNode] = useState<Node<BOMNodeData> | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<Edge | null>(null);
  const [saveStatus, setSaveStatus] = useState<"saved" | "unsaved" | "idle">("idle");
  const [showEditHelp, setShowEditHelp] = useState(false);

  const bomHash = useMemo(() => computeBomHash(props), [props]);
  const { nodes: autoNodes, edges: autoEdges } = useMemo(
    () => buildFlowchartData(result, vciResult, rdsResult, bomSelections, addonsSelection),
    [result, vciResult, rdsResult, bomSelections, addonsSelection]
  );

  // Initialize from localStorage or auto-generated
  const [nodes, setNodes, onNodesChange] = useNodesState<BOMNodeData>(autoNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(autoEdges);

  // Load saved state on mount
  useEffect(() => {
    const saved = loadFlowchart(bomHash);
    if (saved) {
      setNodes(saved.nodes);
      setEdges(saved.edges);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-save to localStorage (debounced)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (saveStatus === "idle") return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveFlowchart(nodes, edges, bomHash);
      setSaveStatus("saved");
    }, 800);
    return () => { if (saveTimerRef.current) clearTimeout(saveTimerRef.current); };
  }, [nodes, edges, bomHash]);

  // Handle connect with validation
  const onConnect = useCallback((params: Connection) => {
    if (!isValidConnection(params.source!, params.target!)) {
      return; // Reject invalid architectural connection
    }
    setSaveStatus("unsaved");
    const sourceType = getNodeTypeFromId(params.source!);
    const targetType = getNodeTypeFromId(params.target!);
    const labelKey = `${sourceType}-${targetType}`;
    const edge: Edge = {
      id: `user-${Date.now()}`,
      source: params.source!,
      target: params.target!,
      sourceHandle: params.sourceHandle || undefined,
      targetHandle: params.targetHandle || undefined,
      type: "custom",
      animated: true,
      style: { stroke: "#22d3ee", strokeWidth: 2 },
      markerEnd: { type: MarkerType.ArrowClosed, color: "#22d3ee" },
      data: { label: ARCH_EDGE_LABELS[labelKey] || "custom" },
    };
    setEdges((eds) => addEdge(edge, eds));
  }, [setEdges]);

  // Handle node click
  const onNodeClick = useCallback((_: React.MouseEvent, node: Node<BOMNodeData>) => {
    setSelectedNode(node);
    setSelectedEdge(null);
    setNodes((nds) => nds.map((n) => ({ ...n, selected: n.id === node.id })));
    setEdges((eds) => eds.map((e) => ({ ...e, selected: false })));
  }, [setNodes, setEdges]);

  // Handle edge click (select for deletion)
  const onEdgeClick = useCallback((_: React.MouseEvent, edge: Edge) => {
    setSelectedEdge(edge);
    setSelectedNode(null);
    setEdges((eds) => eds.map((e) => ({ ...e, selected: e.id === edge.id })));
    setNodes((nds) => nds.map((n) => ({ ...n, selected: false })));
  }, [setEdges, setNodes]);

  // Delete edge
  const deleteEdge = useCallback((edgeId: string) => {
    setEdges((eds) => eds.filter((e) => e.id !== edgeId));
    setSelectedEdge(null);
    setSaveStatus("unsaved");
  }, [setEdges]);

  // Reset to auto-generated layout
  const resetLayout = useCallback(() => {
    setNodes(autoNodes);
    setEdges(autoEdges);
    setSelectedNode(null);
    setSelectedEdge(null);
    setSaveStatus("unsaved");
    // Clear saved data
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
  }, [autoNodes, autoEdges, setNodes, setEdges]);

  // Export functions
  const exportImage = useCallback(async (format: "png" | "jpeg") => {
    if (!flowRef.current) return;
    const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg-primary").trim() || "#0a0a0f";
    const options = { backgroundColor: bg, quality: 0.95, pixelRatio: 2 };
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
    const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg-primary").trim() || "#0a0a0f";
    const dataUrl = await toPng(flowRef.current, { backgroundColor: bg, pixelRatio: 2 });
    const pdf = new jsPDF({ orientation: "landscape", unit: "px", format: [flowRef.current.offsetWidth, flowRef.current.offsetHeight] });
    pdf.addImage(dataUrl, "PNG", 0, 0, flowRef.current.offsetWidth, flowRef.current.offsetHeight);
    pdf.save(`bom-flowchart-${new Date().toISOString().split("T")[0]}.pdf`);
  }, []);

  // Handle pane click (deselect all)
  const onPaneClick = useCallback(() => {
    setSelectedNode(null);
    setSelectedEdge(null);
    setNodes((nds) => nds.map((n) => ({ ...n, selected: false })));
    setEdges((eds) => eds.map((e) => ({ ...e, selected: false })));
  }, [setNodes, setEdges]);

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">BOM Architecture Flowchart</h3>
          <span className="text-[10px] text-[var(--text-secondary)]">{nodes.length} nodes | {edges.length} connections</span>
          {saveStatus === "saved" && (
            <span className="text-[10px] text-green-400 flex items-center gap-1">
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
              Saved
            </span>
          )}
          {saveStatus === "unsaved" && (
            <span className="text-[10px] text-amber-400 flex items-center gap-1">
              <svg className="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              Saving...
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={() => setShowEditHelp(!showEditHelp)} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-cyan-600/20 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-600/30 transition-colors">
            {showEditHelp ? "Hide Help" : "Edit Help"}
          </button>
          <button onClick={resetLayout} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-orange-600/20 text-orange-400 border border-orange-500/30 hover:bg-orange-600/30 transition-colors">
            Reset Layout
          </button>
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

      {/* Edit Help Panel */}
      {showEditHelp && (
        <div className="bg-[var(--bg-card)] border border-cyan-500/30 rounded-lg p-3 text-xs text-[var(--text-secondary)] space-y-1">
          <p className="font-medium text-[var(--text-primary)]">How to edit the flowchart:</p>
          <ul className="list-disc list-inside space-y-0.5 ml-2">
            <li><span className="text-cyan-400">Add connection:</span> Drag from a node&apos;s handle (circle) to another node</li>
            <li><span className="text-cyan-400">Delete connection:</span> Click an edge to select it, then click the × button</li>
            <li><span className="text-cyan-400">Move node:</span> Click and drag any node to reposition it</li>
            <li><span className="text-cyan-400">Select node:</span> Click a node to see details below</li>
            <li><span className="text-cyan-400">Auto-save:</span> Changes are saved to browser storage automatically</li>
            <li><span className="text-cyan-400">Reset:</span> Click &quot;Reset Layout&quot; to restore auto-generated diagram</li>
          </ul>
          <p className="text-amber-400 mt-1">Connection rules: ECS/VKE → RDS (DB access), ECS/VKE → Others (infra). Invalid connections are rejected.</p>
        </div>
      )}

      {/* Legend */}
      <div className="flex items-center gap-4 flex-wrap text-[10px]">
        {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
          <div key={key} className="flex items-center gap-1">
            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[key] }} />
            <span className="text-[var(--text-secondary)]">{label}</span>
          </div>
        ))}
        <div className="flex items-center gap-1">
          <div className="w-4 h-0.5 bg-green-500" />
          <span className="text-[var(--text-secondary)]">Architecture Flow</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-4 h-0.5 bg-cyan-400" />
          <span className="text-[var(--text-secondary)]">User Connection</span>
        </div>
      </div>

      {/* Flowchart canvas */}
      <div ref={flowRef} className="bg-[var(--bg-card)] rounded-xl border border-[var(--border-color)] overflow-hidden" style={{ height: "600px", width: "100%" }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeClick={onNodeClick}
          onEdgeClick={onEdgeClick}
          onPaneClick={onPaneClick}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          connectionMode={ConnectionMode.Loose}
          fitView
          fitViewOptions={{ padding: 0.15 }}
          minZoom={0.2}
          maxZoom={2.5}
          deleteKeyCode={["Backspace", "Delete"]}
          attributionPosition="bottom-left"
          defaultEdgeOptions={{ type: "custom" }}
        >
          <Background color="var(--border-color)" gap={20} size={1.5} />
          <Controls className="!bg-[var(--bg-card)] !border-[var(--border-color)]" />
          <MiniMap
            className="!bg-[var(--bg-card)] !border-[var(--border-color)]"
            nodeColor={(node) => {
              const data = node.data as BOMNodeData;
              return CATEGORY_COLORS[data?.nodeType] || "#64748b";
            }}
            maskColor="rgba(0, 0, 0, 0.2)"
          />
        </ReactFlow>
      </div>

      {/* Selected node detail panel */}
      {selectedNode && (
        <div className="bg-[var(--bg-card)] border border-cyan-500/30 rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-sm font-bold text-[var(--text-primary)]">{selectedNode.data.label}</h4>
            <button onClick={() => { setSelectedNode(null); setNodes((nds) => nds.map((n) => ({ ...n, selected: false }))); }} className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs">
              ✕ Close
            </button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div><span className="text-[var(--text-secondary)]">Category:</span> <span className="text-[var(--text-primary)]">{CATEGORY_LABELS[selectedNode.data.nodeType]}</span></div>
            {selectedNode.data.qty != null && <div><span className="text-[var(--text-secondary)]">Quantity:</span> <span className="text-[var(--text-primary)]">{selectedNode.data.qty}</span></div>}
            {selectedNode.data.price != null && <div><span className="text-[var(--text-secondary)]">Price/mo:</span> <span className="text-green-400">${selectedNode.data.price.toFixed(2)}</span></div>}
            {selectedNode.data.specs && <div><span className="text-[var(--text-secondary)]">Specs:</span> <span className="text-[var(--text-primary)]">{selectedNode.data.specs}</span></div>}
          </div>
        </div>
      )}

      {/* Selected edge detail panel */}
      {selectedEdge && (
        <div className="bg-[var(--bg-card)] border border-cyan-500/30 rounded-lg p-4 flex items-center justify-between">
          <div className="text-xs space-y-1">
            <div><span className="text-[var(--text-secondary)]">Connection:</span> <span className="text-[var(--text-primary)] font-mono">{selectedEdge.source}</span> → <span className="text-[var(--text-primary)] font-mono">{selectedEdge.target}</span></div>
            <div><span className="text-[var(--text-secondary)]">Type:</span> <span className="text-cyan-400">{(selectedEdge.data as any)?.label || "custom"}</span></div>
          </div>
          <button onClick={() => deleteEdge(selectedEdge.id)} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-600/20 text-red-400 border border-red-500/30 hover:bg-red-600/30 transition-colors">
            Delete Connection
          </button>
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
