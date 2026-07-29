"use client";

import ExcelJS from "exceljs";
import type { TCOResult, VCIResult, RDSResult, BOMSelection, InfraServiceConfig } from "./types";
import { calcInfraServiceMonthly, calcAllAddons } from "./additional-pricing";

export interface ExportBOMParams {
  result: TCOResult;
  vciResult?: VCIResult | null;
  rdsResult?: RDSResult | null;
  kurs: number;
  /** BOM selections with billing type info (PAYG vs SUBS) */
  bomSelections?: BOMSelection[];
  /** When true, RDS and VKE sections are left empty for manual fill (default: true) */
  leaveRdsVkeEmpty?: boolean;
  /** Standalone infrastructure services (NAT Gateway, VPN, NLB, CLB, ALB) */
  infraServices?: InfraServiceConfig;
  /** Standalone addon selections (EBS, FileNAS, TOS, NAT, VPN, LB) */
  addonsSelection?: any;
}

// Template row constants (from BOM-Template V2.xlsx analysis)
const ROW = {
  ECS_HEADER: 3,
  ECS_DATA_START: 4,
  ECS_TOTAL: 5,
  ECS_IDR_MONTHLY: 6,
  ECS_IDR_YEARLY: 6,

  DB_HEADER: 9,
  DB_DATA_START: 10,
  DB_TOTAL: 12,
  DB_IDR_MONTHLY: 13,
  DB_IDR_YEARLY: 13,

  ACK_HEADER: 16,
  ACK_DATA_START: 17,
  ACK_TOTAL: 19,
  ACK_IDR_MONTHLY: 20,
  ACK_IDR_YEARLY: 20,

  OTHERS_HEADER: 21,
  OTHERS_DATA_START: 22,
  OTHERS_TOTAL: 28,
  GRAND_MONTHLY: 30,
  GRAND_YEARLY: 31,
};

const KURS_CELLS = {
  ECS: "U3",
  DB: "U9",
  ACK: "U16",
  OTHERS: "J21",
};

const MAX_TEMPLATE_ROWS = 10;

// Column lists for each section (for clearing)
const ECS_COLS = ["B", "C", "D", "E", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T", "U"];
const DB_COLS = ["B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "U"];
const ACK_COLS = ["B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T", "U"];
const OTHERS_COLS = ["B", "C", "D", "E", "F", "G", "H", "I", "J"];

/**
 * Export BOM data to Excel using the original template file.
 *
 * Behavior:
 * - ECS data is always auto-filled from calculation results.
 * - Others (Infrastructure) data is always auto-filled from VKE infra costs.
 * - RDS (Database) and VKE (ACK) sections are LEFT EMPTY by default.
 *   Users must manually fill these sections in the exported Excel file.
 * - KURS cells are always updated to the user-specified value.
 * - All template formatting, headers, and formulas are preserved.
 * - Formulas in RDS and VKE sections remain intact (ready for manual input).
 */
export async function exportBOMToExcel(params: ExportBOMParams): Promise<void> {
  const { result, kurs, leaveRdsVkeEmpty = true } = params;

  // === Validation ===
  validateParams(params);

  const { comparisons, targetRegion } = result;

  // === Fetch template ===
  let templateBuffer: ArrayBuffer;
  try {
    const response = await fetch("/BOM-Template V2.xlsx");
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    templateBuffer = await response.arrayBuffer();
  } catch (err) {
    throw new Error(
      "Gagal memuat template Excel. Pastikan file BOM-Template V2.xlsx tersedia di folder public/. " +
      (err instanceof Error ? `Detail: ${err.message}` : "")
    );
  }

  // === Load workbook ===
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(templateBuffer);
  } catch {
    throw new Error("Gagal membaca template Excel. File mungkin rusak atau format tidak didukung.");
  }

  // === Fill data sheets ===
  const sheetNames = ["UAT&SIT", "Productions"];
  for (const sheetName of sheetNames) {
    const ws = workbook.getWorksheet(sheetName);
    if (!ws) {
      console.warn(`Sheet "${sheetName}" tidak ditemukan dalam template.`);
      continue;
    }
    fillSheet(ws, params, leaveRdsVkeEmpty);
  }

  // === Fill Production summary sheet ===
  const prodWs = workbook.getWorksheet("Production");
  if (prodWs) {
    fillProductionSheet(prodWs, params, leaveRdsVkeEmpty);
  }

  // === Generate and download ===
  const outputBuffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([outputBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Byteplus-BOM-${new Date().toISOString().split("T")[0]}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Validate all export parameters before processing.
 * Throws descriptive errors for invalid data.
 */
function validateParams(params: ExportBOMParams): void {
  const { result, kurs } = params;

  // KURS validation
  if (kurs === undefined || kurs === null || isNaN(kurs)) {
    throw new Error("Nilai KURS tidak valid. Masukkan angka yang benar.");
  }
  if (kurs <= 0) {
    throw new Error("Nilai KURS harus positif (> 0).");
  }
  if (kurs < 100 || kurs > 100000) {
    throw new Error("Nilai KURS di luar rentang wajar (100-100000). Periksa kembali nilai kurs USD ke IDR.");
  }

  // Result validation
  if (!result) {
    throw new Error("Data hasil perhitungan BOM tidak ditemukan.");
  }
  if (!result.comparisons || !Array.isArray(result.comparisons)) {
    throw new Error("Data ECS (comparisons) tidak valid atau bukan array.");
  }

  // Validate each ECS comparison
  for (let i = 0; i < result.comparisons.length; i++) {
    const c = result.comparisons[i];
    if (!c.matchedByteplus) {
      throw new Error(`Data ECS baris ${i + 1}: matchedByteplus tidak boleh kosong.`);
    }
    const inst = c.matchedByteplus;
    if (!inst.instanceType || typeof inst.vcpu !== "number" || typeof inst.memoryGB !== "number") {
      throw new Error(`Data ECS baris ${i + 1}: spesifikasi instance tidak lengkap (instanceType, vCPU, atau RAM).`);
    }
    if (typeof inst.pricePerHour !== "number" || typeof inst.pricePerMonth !== "number") {
      throw new Error(`Data ECS baris ${i + 1}: harga tidak valid.`);
    }
    if (!c.instanceAddOn) {
      throw new Error(`Data ECS baris ${i + 1}: konfigurasi add-on tidak boleh kosong.`);
    }
  }

  // Validate VCI result if present
  if (params.vciResult) {
    const v = params.vciResult;
    if (typeof v.totalMonthly !== "number") {
      throw new Error("Data VKE: totalMonthly tidak valid.");
    }
    if (!v.infraConfig) {
      throw new Error("Data VKE: infraConfig tidak boleh kosong.");
    }
  }

  // Validate RDS result if present
  if (params.rdsResult) {
    const r = params.rdsResult;
    if (!r.instances || !Array.isArray(r.instances)) {
      throw new Error("Data RDS: instances tidak valid atau bukan array.");
    }
  }
}

/**
 * Clear data from a specific row, preserving row formatting.
 */
function clearDataRow(ws: ExcelJS.Worksheet, rowNum: number, columns: string[]) {
  const row = ws.getRow(rowNum);
  for (const col of columns) {
    row.getCell(col).value = null;
  }
  row.commit();
}

/**
 * Clear an entire section's data rows.
 */
function clearSectionData(ws: ExcelJS.Worksheet, startRow: number, cols: string[], count: number = MAX_TEMPLATE_ROWS) {
  for (let i = 0; i < count; i++) {
    clearDataRow(ws, startRow + i, cols);
  }
}

/**
 * Fill a data worksheet (UAT&SIT or Productions) with BOM data.
 *
 * @param leaveRdsVkeEmpty - When true (default), RDS and VKE sections are cleared but not filled.
 *                           Users must manually input RDS and VKE data in the exported Excel.
 */
function fillSheet(ws: ExcelJS.Worksheet, params: ExportBOMParams, leaveRdsVkeEmpty: boolean) {
  const { result, vciResult, rdsResult, kurs } = params;
  const { comparisons, targetRegion } = result;

  // === Step 1: Clear ALL old template sample data from every section ===
  // Also clear problematic total/formula cells that cause circular references
  clearSectionData(ws, ROW.ECS_DATA_START, ECS_COLS);
  clearSectionData(ws, ROW.DB_DATA_START, DB_COLS);
  clearSectionData(ws, ROW.ACK_DATA_START, ACK_COLS);
  clearSectionData(ws, ROW.OTHERS_DATA_START, OTHERS_COLS);

  // Clear template total cells that have circular/broken formulas
  // Template original: T5=SUM(V4:V4) [wrong ref], R12=SUM(V10:V10) [wrong ref],
  // T19=SUM(V17:V17) [wrong ref], U6=U4 [only copies, not SUM]
  // Also clear V column total cells and Monthly/Yearly labels
  const totalCellsToReset = [
    `S${ROW.ECS_TOTAL}`, `T${ROW.ECS_TOTAL}`, `U${ROW.ECS_IDR_MONTHLY}`, `V${ROW.ECS_IDR_YEARLY}`,
    `Q${ROW.DB_TOTAL}`, `R${ROW.DB_TOTAL}`, `U${ROW.DB_IDR_MONTHLY}`, `V${ROW.DB_IDR_YEARLY}`,
    `R${ROW.ACK_TOTAL}`, `S${ROW.ACK_TOTAL}`, `T${ROW.ACK_TOTAL}`, `U${ROW.ACK_IDR_MONTHLY}`, `V${ROW.ACK_IDR_YEARLY}`,
    `H${ROW.OTHERS_TOTAL}`, `I${ROW.OTHERS_TOTAL}`, `J${ROW.OTHERS_TOTAL}`,
    `J${ROW.GRAND_MONTHLY}`, `J${ROW.GRAND_YEARLY}`,
  ];
  for (const cell of totalCellsToReset) {
    ws.getCell(cell).value = null;
  }

  // === Step 2: Update ALL KURS cells (always, even for empty sections) ===
  ws.getCell(KURS_CELLS.ECS).value = kurs;
  ws.getCell(KURS_CELLS.DB).value = kurs;
  ws.getCell(KURS_CELLS.ACK).value = kurs;
  ws.getCell(KURS_CELLS.OTHERS).value = kurs;

  // === Step 3: Fill ECS data (ALWAYS auto-filled) ===
  fillECSData(ws, comparisons, targetRegion);

  // === Step 4: Fill Database (RDS) data ===
  // DEFAULT: Leave RDS section EMPTY for manual input
  // KURS cell is already set, formulas remain intact for when user fills data
  if (!leaveRdsVkeEmpty && rdsResult) {
    fillRDSData(ws, rdsResult, targetRegion);
  } else {
    // Set all total cells to 0 (section is empty, ready for manual input)
    // Override any broken formulas from template
    setSectionTotal(ws, "Q", ROW.DB_TOTAL, 0);
    setSectionTotal(ws, "R", ROW.DB_TOTAL, 0);  // R12 had broken formula =SUM(V10:V10)
    setSectionTotal(ws, "U", ROW.DB_IDR_MONTHLY, 0);
    setSectionTotal(ws, "V", ROW.DB_IDR_YEARLY, 0);
  }

  // === Step 5: Fill ACK/VKE data ===
  // DEFAULT: Leave VKE section EMPTY for manual input
  // KURS cell is already set, formulas remain intact for when user fills data
  if (!leaveRdsVkeEmpty && vciResult) {
    fillVKEData(ws, vciResult, targetRegion);
  } else {
    // Set all total cells to 0 (section is empty, ready for manual input)
    // Override any broken formulas from template
    setSectionTotal(ws, "R", ROW.ACK_TOTAL, 0);
    setSectionTotal(ws, "S", ROW.ACK_TOTAL, 0);
    setSectionTotal(ws, "T", ROW.ACK_TOTAL, 0);  // T19 had broken formula =SUM(V17:V17)
    setSectionTotal(ws, "U", ROW.ACK_IDR_MONTHLY, 0);
    setSectionTotal(ws, "V", ROW.ACK_IDR_YEARLY, 0);
  }

  // === Step 6: Fill Others (Infrastructure) data (ALWAYS auto-filled from VKE infra) ===
  if (vciResult || params.infraServices || params.addonsSelection) {
      fillOthersData(ws, vciResult, params.infraServices, params.addonsSelection);
  } else {
    setSectionTotal(ws, "I", ROW.OTHERS_TOTAL, 0);
    setSectionTotal(ws, "J", ROW.OTHERS_TOTAL, 0);
  }

  // === Step 7: Grand Total ===
  // Grand Total Monthly = ECS IDR + DB IDR + ACK IDR + Others IDR
  // When RDS/VKE are empty, their IDR totals are 0
  ws.getCell(`J${ROW.GRAND_MONTHLY}`).value = {
    formula: `U${ROW.ECS_IDR_MONTHLY}+U${ROW.DB_IDR_MONTHLY}+U${ROW.ACK_IDR_MONTHLY}+J${ROW.OTHERS_TOTAL}`,
  };
  ws.getCell(`J${ROW.GRAND_YEARLY}`).value = {
    formula: `J${ROW.GRAND_MONTHLY}*12`,
  };
}

/** Helper: Set a total cell value */
function setSectionTotal(ws: ExcelJS.Worksheet, col: string, row: number, value: number) {
  ws.getCell(`${col}${row}`).value = value;
}

/** Fill ECS data rows */
function fillECSData(ws: ExcelJS.Worksheet, comparisons: TCOResult["comparisons"], targetRegion: string) {
  let row = ROW.ECS_DATA_START;
  let no = 1;

  for (const c of comparisons) {
    const inst = c.matchedByteplus;
    const r = ws.getRow(row);

    r.getCell("B").value = no++;
    r.getCell("C").value = inst.instanceType;
    r.getCell("D").value = "BytePlus";
    r.getCell("E").value = inst.vcpu;
    r.getCell("H").value = inst.memoryGB;
    r.getCell("I").value = c.instanceAddOn.systemDiskSizeGB;
    r.getCell("K").value = c.instanceAddOn.systemDiskType;
    r.getCell("L").value = c.instanceAddOn.dataDiskSizeGB || 0;
    r.getCell("N").value = c.instanceAddOn.dataDiskType;
    r.getCell("O").value = c.instanceAddOn.osType;
    r.getCell("P").value = targetRegion;
    r.getCell("Q").value = 1;
    r.getCell("R").value = inst.pricePerHour;
    r.getCell("S").value = inst.pricePerMonth;
    r.getCell("T").value = inst.pricePerMonth * 12;
    // IDR formula references KURS at U$3
    r.getCell("U").value = { formula: `S${row}*$U$3` };
    r.commit();
    row++;
  }

  // Update total formulas
  const count = comparisons.length;
  if (count > 0) {
    const lastRow = ROW.ECS_DATA_START + count - 1;
    ws.getCell(`S${ROW.ECS_TOTAL}`).value = { formula: `SUM(S${ROW.ECS_DATA_START}:S${lastRow})` };
    ws.getCell(`T${ROW.ECS_TOTAL}`).value = { formula: `SUM(T${ROW.ECS_DATA_START}:T${lastRow})` };
    ws.getCell(`U${ROW.ECS_IDR_MONTHLY}`).value = { formula: `SUM(U${ROW.ECS_DATA_START}:U${lastRow})` };
    ws.getCell(`V${ROW.ECS_IDR_YEARLY}`).value = { formula: `U${ROW.ECS_IDR_MONTHLY}*12` };
  } else {
    setSectionTotal(ws, "S", ROW.ECS_TOTAL, 0);
    setSectionTotal(ws, "T", ROW.ECS_TOTAL, 0);  // T5 had broken formula =SUM(V4:V4)
    setSectionTotal(ws, "U", ROW.ECS_IDR_MONTHLY, 0);
    setSectionTotal(ws, "V", ROW.ECS_IDR_YEARLY, 0);
  }
}

/** Fill RDS (Database) data rows */
function fillRDSData(ws: ExcelJS.Worksheet, rdsResult: RDSResult, targetRegion: string) {
  let row = ROW.DB_DATA_START;
  let no = 1;

  for (const r of rdsResult.instances) {
    const excelRow = ws.getRow(row);
    excelRow.getCell("B").value = no++;
    excelRow.getCell("C").value = r.config.spec || "redis";
    excelRow.getCell("D").value = "BytePlus";
    excelRow.getCell("E").value = r.config.engine === "redis" ? "Cache" : "RDS";
    excelRow.getCell("F").value = "Multi Zone";
    excelRow.getCell("G").value = r.vcpu;
    excelRow.getCell("H").value = r.memoryGB;
    excelRow.getCell("I").value = r.config.storageGB;
    excelRow.getCell("J").value = r.config.engine;
    excelRow.getCell("K").value = `${r.config.nodeCount} Nodes`;
    excelRow.getCell("L").value = "No";
    excelRow.getCell("M").value = r.config.engine === "redis" ? "Included" : "ESSD PL1";
    excelRow.getCell("N").value = targetRegion;
    excelRow.getCell("O").value = r.config.nodeCount;
    if (r.config.billingMode === "payg") {
      excelRow.getCell("P").value = r.nodeMonthly / 720;
      excelRow.getCell("Q").value = { formula: `P${row}*744` };
    } else {
      excelRow.getCell("P").value = null;
      excelRow.getCell("Q").value = r.totalMonthly;
    }
    excelRow.getCell("U").value = { formula: `Q${row}*$U$9` };
    excelRow.commit();
    row++;
  }

  // Update totals
  const count = rdsResult.instances.length;
  if (count > 0) {
    const lastRow = ROW.DB_DATA_START + count - 1;
    ws.getCell(`Q${ROW.DB_TOTAL}`).value = { formula: `SUM(Q${ROW.DB_DATA_START}:Q${lastRow})` };
    ws.getCell(`R${ROW.DB_TOTAL}`).value = { formula: `SUM(R${ROW.DB_DATA_START}:R${lastRow})` };  // Override broken =SUM(V10:V10)
    ws.getCell(`U${ROW.DB_IDR_MONTHLY}`).value = { formula: `SUM(U${ROW.DB_DATA_START}:U${lastRow})` };
    ws.getCell(`V${ROW.DB_IDR_YEARLY}`).value = { formula: `U${ROW.DB_IDR_MONTHLY}*12` };
  }
}

/** Fill VKE (ACK) data rows */
function fillVKEData(ws: ExcelJS.Worksheet, vciResult: VCIResult, targetRegion: string) {
  let row = ROW.ACK_DATA_START;
  let no = 1;

  // ECS worker nodes
  if (vciResult.ecsNodeResults) {
    for (const n of vciResult.ecsNodeResults) {
      const r = ws.getRow(row);
      r.getCell("B").value = no++;
      r.getCell("C").value = `VKE Node ${n.instanceType}`;
      r.getCell("D").value = "1.30";
      r.getCell("E").value = "Managed";
      r.getCell("F").value = "Managed Node Pool";
      r.getCell("G").value = n.instanceType;
      r.getCell("H").value = n.vcpu;
      r.getCell("I").value = n.memoryGB;
      r.getCell("J").value = 1;
      r.getCell("K").value = "Linux";
      r.getCell("L").value = 100;
      r.getCell("M").value = "ESSD PL0";
      r.getCell("P").value = targetRegion;
      r.getCell("Q").value = 1;
      r.getCell("R").value = n.pricePerHour;
      r.getCell("S").value = n.pricePerMonth;
      r.getCell("U").value = { formula: `S${row}*$U$16` };
      r.commit();
      row++;
    }
  }

  // VCI workloads
  for (const w of vciResult.workloads) {
    const r = ws.getRow(row);
    r.getCell("B").value = no++;
    r.getCell("C").value = `VCI ${w.workload.name}`;
    r.getCell("D").value = "1.30";
    r.getCell("E").value = "VCI Serverless";
    r.getCell("F").value = "-";
    r.getCell("G").value = w.workload.family;
    r.getCell("H").value = w.workload.vcpu;
    r.getCell("I").value = w.workload.memoryGB;
    r.getCell("J").value = w.workload.replicas;
    r.getCell("K").value = "Container";
    r.getCell("P").value = targetRegion;
    r.getCell("Q").value = 1;
    r.getCell("R").value = w.hourlyPerInstance;
    r.getCell("S").value = w.totalMonthly;
    r.getCell("U").value = { formula: `S${row}*$U$16` };
    r.commit();
    row++;
  }

  // Update totals
  const nodeCount = vciResult.ecsNodeResults?.length ?? 0;
  const workloadCount = vciResult.workloads.length;
  const total = nodeCount + workloadCount;
  if (total > 0) {
    const lastRow = ROW.ACK_DATA_START + total - 1;
    ws.getCell(`R${ROW.ACK_TOTAL}`).value = { formula: `SUM(R${ROW.ACK_DATA_START}:R${lastRow})` };
    ws.getCell(`S${ROW.ACK_TOTAL}`).value = { formula: `SUM(S${ROW.ACK_DATA_START}:S${lastRow})` };
    ws.getCell(`T${ROW.ACK_TOTAL}`).value = { formula: `SUM(T${ROW.ACK_DATA_START}:T${lastRow})` };  // Override broken =SUM(V17:V17)
    ws.getCell(`U${ROW.ACK_IDR_MONTHLY}`).value = { formula: `SUM(U${ROW.ACK_DATA_START}:U${lastRow})` };
    ws.getCell(`V${ROW.ACK_IDR_YEARLY}`).value = { formula: `U${ROW.ACK_IDR_MONTHLY}*12` };
  }
}

/** Fill Others (Infrastructure) data rows */
function fillOthersData(ws: ExcelJS.Worksheet, vciResult: VCIResult | null | undefined, infraServices?: InfraServiceConfig, addonsSelection?: any) {
  const items = buildInfraItems(vciResult);
  if (infraServices) {
    const infraSvcItems = calcInfraServiceMonthly(infraServices);
    for (const item of infraSvcItems) {
      items.push({ name: item.name, desc: item.desc, type: "PAYG", price: "-", monthly: item.monthly });
    }
  }
  if (addonsSelection) {
    const addonItems = calcAllAddons(addonsSelection);
    for (const item of addonItems) {
      items.push({ name: item.name, desc: item.usage, type: item.billingMode, price: item.unitPrice, monthly: item.monthly });
    }
  }
  let row = ROW.OTHERS_DATA_START;
  let no = 1;

  for (const item of items) {
    const r = ws.getRow(row);
    r.getCell("B").value = no++;
    r.getCell("C").value = item.name;
    r.getCell("D").value = "BytePlus";
    r.getCell("E").value = item.desc;
    r.getCell("F").value = 1;
    r.getCell("G").value = item.type;
    r.getCell("H").value = item.price;
    r.getCell("I").value = item.monthly;
    r.getCell("J").value = { formula: `I${row}*$J$21` };
    r.commit();
    row++;
  }

  // Update totals
  const count = items.length;
  if (count > 0) {
    const lastRow = ROW.OTHERS_DATA_START + count - 1;
    ws.getCell(`I${ROW.OTHERS_TOTAL}`).value = { formula: `SUM(I${ROW.OTHERS_DATA_START}:I${lastRow})` };
    ws.getCell(`J${ROW.OTHERS_TOTAL}`).value = { formula: `SUM(J${ROW.OTHERS_DATA_START}:J${lastRow})` };
  } else {
    setSectionTotal(ws, "I", ROW.OTHERS_TOTAL, 0);
    setSectionTotal(ws, "J", ROW.OTHERS_TOTAL, 0);
  }
}

/** Build infrastructure items list from VCI result */
function buildInfraItems(vciResult: VCIResult | null | undefined) {
  const items: Array<{ name: string; desc: string; type: string; price: string; monthly: number }> = [];

  if (!vciResult) return items;

  items.push({
    name: "VKE Cluster Mgmt",
    desc: "Control plane",
    type: "PAYG",
    price: `$${(vciResult.vkeClusterMonthly / 720).toFixed(4)}/hr`,
    monthly: vciResult.vkeClusterMonthly,
  });

  if (vciResult.natGatewayMonthly > 0) {
    items.push({ name: "NAT Gateway", desc: "Pay-by-CU", type: "PAYG", price: "-", monthly: vciResult.natGatewayMonthly });
  }
  if (vciResult.clbMonthly > 0) {
    items.push({ name: "CLB", desc: vciResult.infraConfig.clbSpec, type: "PAYG", price: "-", monthly: vciResult.clbMonthly });
  }
  if (vciResult.eipMonthly > 0) {
    items.push({ name: "EIP", desc: vciResult.infraConfig.eipBillingMode === "traffic" ? `PAYG ${vciResult.infraConfig.eipEgressGB}GB egress` : `Subs ${vciResult.infraConfig.eipBandwidthMbps} Mbps`, type: vciResult.infraConfig.eipBillingMode === "traffic" ? "PAYG" : "Subscription", price: "-", monthly: vciResult.eipMonthly });
  }
  if (vciResult.containerRegistryMonthly > 0) {
    items.push({ name: "Container Registry", desc: "CR Enterprise", type: "PAYG", price: "-", monthly: vciResult.containerRegistryMonthly });
  }
  if (vciResult.ebsMonthly > 0) {
    items.push({ name: "EBS", desc: `${vciResult.infraConfig.ebsType} ${vciResult.infraConfig.ebsSizeGB}GB`, type: "Subscription", price: "-", monthly: vciResult.ebsMonthly });
  }
  if (vciResult.tlsMonthly > 0) {
    items.push({ name: "TLS", desc: "Log service", type: "PAYG", price: "-", monthly: vciResult.tlsMonthly });
  }
  if (vciResult.nasMonthly > 0) {
    items.push({ name: "FileNAS", desc: `${vciResult.infraConfig.nasSizeGiB} GiB`, type: "PAYG", price: "-", monthly: vciResult.nasMonthly });
  }
  if (vciResult.vmpMonthly > 0) {
    items.push({ name: "VMP", desc: "Monitoring", type: "PAYG", price: "-", monthly: vciResult.vmpMonthly });
  }

  return items;
}

/**
 * Fill the Production summary sheet following the Nurosoft reference pattern.
 *
 * Each instance (ECS, VKE node, VCI workload, RDS) gets its own row.
 * Columns: A=No, B=Item, C=Specification Details, D=Qty,
 *          E=PAYG(Hourly)USD, F=Subscription(Monthly)USD,
 *          G=PAYG(IDR) formula =(E{row}*744)*$L$1, H=Subscription(IDR) formula =F{row}*L1,
 *          I=Remarks
 *
 * Template structure (before row insertion):
 *   Compute:    R6 data(1), R7 subtotal=SUM(G6), R8 yearly=G7*12
 *   Kubernetes: R13 data(1), R14 subtotal=SUM(G13), R15 yearly
 *   Databases:  R20 data(1), R21 subtotal=SUM(G20), R22 yearly
 *   Others:     R27-30 data(4), R31 subtotal=SUM(G27:G30), R32 yearly
 *   Summary:    L1=KURS, L2=Total Monthly PAYG, L3=Yearly PAYG, L4=Total Monthly SUBS, L5=Yearly SUBS, L6=Saving Monthly, L7=Saving Yearly
 */
function fillProductionSheet(ws: ExcelJS.Worksheet, params: ExportBOMParams, _leaveRdsVkeEmpty: boolean) {
  const { result, vciResult, rdsResult, kurs } = params;
  const comparisons = result.comparisons;

  // === Step 1: KURS ===
  ws.getCell("L1").value = kurs;

  // === Step 2: Build data rows for each section ===
  interface ProdDataRow {
    name: string; spec: string; qty: number;
    paygHourly: number; subsMonthly: number; remarks: string;
  }
  interface OthersDataRow {
    name: string; spec: string; qty: number;
    paygHourly: number; subsMonthly: number; remarks: string;
    paygFormula?: string; // custom G formula override (e.g. EIP)
  }

  // --- Compute (ECS) data rows ---
  const ecsRows: ProdDataRow[] = comparisons.map((c) => {
    const inst = c.matchedByteplus;
    const sel = params.bomSelections?.find(s => s.instanceType === inst.instanceType);
    const count = sel?.count || 1;
    const isSubs = sel?.billingType === "subscription";
    const hoursMo = isSubs ? 744 : (sel?.customHoursPerMonth && sel.customHoursPerMonth > 0 ? sel.customHoursPerMonth : 744);
    const hoursNote = isSubs ? "" : (hoursMo !== 744 ? ` | Usage: ${hoursMo}h/mo` : "");
    return {
      name: inst.instanceType,
      spec: `- Instance Type: ${inst.instanceType} (${inst.vcpu}Core ${inst.memoryGB}GB RAM)${hoursNote}`,
      qty: count,
      paygHourly: inst.pricePerHour,
      subsMonthly: inst.pricePerMonth,
      remarks: isSubs ? "Subscription" : `PAYG (${hoursMo}h/mo)`,
    };
  });

  // --- Kubernetes (VKE) data rows ---
  const vkeRows: ProdDataRow[] = [];
  if (vciResult) {
    if (vciResult.ecsNodeResults) {
      for (const n of vciResult.ecsNodeResults) {
        vkeRows.push({
          name: `VKE Node ${n.instanceType}`,
          spec: `- Instance Type: ${n.instanceType} (${n.vcpu}Core ${n.memoryGB}GB RAM)`,
          qty: 1,
          paygHourly: n.pricePerHour,
          subsMonthly: n.pricePerMonth,
          remarks: "Managed Node Pool",
        });
      }
    }
    for (const w of vciResult.workloads) {
      vkeRows.push({
        name: `VCI ${w.workload.name}`,
        spec: `- Family: ${w.workload.family} (${w.workload.vcpu}vCPU ${w.workload.memoryGB}GB) x${w.workload.replicas} replicas`,
        qty: w.workload.replicas,
        paygHourly: w.hourlyPerInstance,
        subsMonthly: w.totalMonthly,
        remarks: "VCI Serverless",
      });
    }
  }

  // --- Databases (RDS) data rows ---
  const rdsRows: ProdDataRow[] = [];
  if (rdsResult) {
    for (const r of rdsResult.instances) {
      rdsRows.push({
        name: r.config.spec || "redis",
        spec: `- Engine: ${r.config.engine} | ${r.vcpu}C/${r.memoryGB}G | ${r.config.nodeCount} nodes | ${r.config.storageGB}GB storage`,
        qty: r.config.nodeCount,
        paygHourly: r.config.billingMode === "payg" ? r.nodeMonthly / 720 : 0,
        subsMonthly: r.config.billingMode === "subscription" ? r.totalMonthly : 0,
        remarks: r.config.billingMode === "payg" ? "Pay-as-you-go" : "Subscription",
      });
    }
  }

  // --- Others data rows ---
  const ecsEipMonthly = comparisons.reduce((s, c) => s + (c.addOnCosts.eipMonthly || 0), 0);
  const ecsSnapshotMonthly = comparisons.reduce((s, c) => s + (c.addOnCosts.snapshotMonthly || 0), 0);
  const othersRows: OthersDataRow[] = [];
  // ECS EIP
  if (ecsEipMonthly > 0) {
    const egress = result.defaultAddOns?.eipEgressGB || 50;
    const eipCount = comparisons.length;
    othersRows.push({
      name: "EIP",
      spec: `- Static IP: ${eipCount}\n- Data Transfer: ${egress}GB/IP`,
      qty: eipCount,
      paygHourly: 0.006 + 0.09,
      subsMonthly: 0,
      remarks: "PAYG",
      paygFormula: `((0.006*744)+(0.09*${egress}))*${eipCount}*$L$1`,
    });
  }
  // ECS Snapshot
  if (ecsSnapshotMonthly > 0) {
    othersRows.push({
      name: "Snapshot",
      spec: "- ECS disk snapshot",
      qty: 1,
      paygHourly: ecsSnapshotMonthly / 744,
      subsMonthly: 0,
      remarks: "PAYG",
    });
  }
  // VKE infrastructure items (Cluster Mgmt, NAT, CLB, EIP, CR, EBS, TLS, NAS, VMP)
  if (vciResult) {
    const infraItems = buildInfraItems(vciResult);
    for (const item of infraItems) {
      othersRows.push({
        name: item.name,
        spec: item.desc,
        qty: 1,
        paygHourly: item.monthly / 744,
        subsMonthly: 0,
        remarks: item.type,
      });
    }
  }
  // Standalone infrastructure services (NAT Gateway, VPN, NLB, CLB, ALB)
  if (params.infraServices) {
    const infraItems = calcInfraServiceMonthly(params.infraServices);
    for (const item of infraItems) {
      othersRows.push({
        name: item.name,
        spec: item.desc,
        qty: 1,
        paygHourly: item.monthly / 744,
        subsMonthly: 0,
        remarks: "PAYG",
      });
    }
  }
  // Standalone addon selections (EBS, FileNAS, TOS, NAT, VPN, LB)
  if (params.addonsSelection) {
    const addonItems = calcAllAddons(params.addonsSelection);
    for (const item of addonItems) {
      othersRows.push({
        name: item.name,
        spec: item.usage,
        qty: 1,
        paygHourly: item.monthly / 744,
        subsMonthly: 0,
        remarks: item.billingMode,
      });
    }
  }

  // === Step 3: Fill each section (insert rows if needed) ===
  // Process top-to-bottom, tracking cumulative shift.
  let shift = 0;

  /**
   * Fill a Production sheet section with data rows.
   * Inserts rows into the worksheet if more data rows are needed than the template provides.
   * Updates subtotal and yearly formulas with correct ranges.
   * Returns the subtotal row number (for summary formula references).
   */
  function fillProdSection(
    baseDataStart: number,  // template's first data row
    templateDataRows: number, // how many data rows the template has
    dataRows: ProdDataRow[] | OthersDataRow[],
    isOthers: boolean = false
  ): number {
    const dataStart = baseDataStart + shift;
    const needed = Math.max(1, dataRows.length); // at least 1 row
    const insertCount = Math.max(0, needed - templateDataRows);

    if (insertCount > 0) {
      // Insert rows after the last template data row (before subtotal)
      // spliceRows(start, removeCount, ...rowsToInsert) — each row is an array
      const emptyRows: any[][] = Array.from({ length: insertCount }, () => []);
      ws.spliceRows(dataStart + templateDataRows, 0, ...emptyRows);
      shift += insertCount;
    }

    const totalDataRows = Math.max(needed, templateDataRows);
    const dataEnd = dataStart + dataRows.length - 1;
    const subRow = dataStart + totalDataRows;       // subtotal row
    const yearRow = subRow + 1;                       // yearly row

    // Fill data rows
    for (let i = 0; i < dataRows.length; i++) {
      const row = ws.getRow(dataStart + i);
      const d = dataRows[i] as (ProdDataRow & OthersDataRow);
      const rowNum = dataStart + i;
      row.getCell("A").value = i + 1;
      row.getCell("B").value = d.name;
      row.getCell("C").value = d.spec;
      row.getCell("D").value = d.qty > 1 ? d.qty : null;
      row.getCell("E").value = d.paygHourly;
      row.getCell("F").value = d.subsMonthly;
      // G: PAYG IDR formula
      if (isOthers && d.paygFormula) {
        row.getCell("G").value = { formula: d.paygFormula };
      } else {
        const qtyMul = d.qty > 1 ? `*${d.qty}` : "";
        row.getCell("G").value = { formula: `(E${rowNum}*744)${qtyMul}*$L$1` };
      }
      // H: SUBS IDR formula
      const qtyMulH = d.qty > 1 ? `*${d.qty}` : "";
      row.getCell("H").value = { formula: `F${rowNum}${qtyMulH}*L1` };
      row.getCell("I").value = d.remarks;
      row.commit();
    }

    // Clear unused data rows (template has more rows than data)
    for (let i = dataRows.length; i < totalDataRows; i++) {
      const row = ws.getRow(dataStart + i);
      for (const col of ["A", "B", "C", "D", "E", "F", "G", "H", "I"]) {
        row.getCell(col).value = null;
      }
      row.commit();
    }

    // Update subtotal formulas
    const lastDataRow = dataStart + Math.max(dataRows.length, 1) - 1;
    ws.getCell(`G${subRow}`).value = { formula: `SUM(G${dataStart}:G${lastDataRow})` };
    ws.getCell(`H${subRow}`).value = { formula: `SUM(H${dataStart}:H${lastDataRow})` };
    // Update yearly formulas
    ws.getCell(`G${yearRow}`).value = { formula: `G${subRow}*12` };
    ws.getCell(`H${yearRow}`).value = { formula: `H${subRow}*12` };

    return subRow;
  }

  // Fill sections top-to-bottom (each insertion shifts subsequent sections)
  const computeSubRow = fillProdSection(6, 1, ecsRows, false);          // Compute: R6, 1 template row
  const k8sSubRow = fillProdSection(13, 1, vkeRows, false);            // Kubernetes: R13, 1 template row
  const dbSubRow = fillProdSection(20, 1, rdsRows, false);             // Databases: R20, 1 template row
  const othersSubRow = fillProdSection(27, 4, othersRows, true);       // Others: R27-30, 4 template rows

  // === Step 4: Update summary formulas (L2-L7) ===
  // L2 = Total Monthly PAYG = sum of all section subtotal G cells
  ws.getCell("L2").value = { formula: `G${computeSubRow}+G${k8sSubRow}+G${dbSubRow}+G${othersSubRow}` };
  // L3 = Total Yearly PAYG
  ws.getCell("L3").value = { formula: `L2*12` };
  // L4 = Total Monthly SUBS = sum of all section subtotal H cells
  ws.getCell("L4").value = { formula: `H${computeSubRow}+H${k8sSubRow}+H${dbSubRow}+H${othersSubRow}` };
  // L5 = Total Yearly SUBS
  ws.getCell("L5").value = { formula: `L4*12` };
  // L6 = Saving Monthly SUBS
  ws.getCell("L6").value = { formula: `((L2-L4)/L2)` };
  // L7 = Saving Yearly SUBS
  ws.getCell("L7").value = { formula: `((L3-L5)/L3)` };

  // === Step 5: Apply table formatting (merge, borders, protection) ===
  // After spliceRows, existing merges are at old positions — must re-apply at shifted positions.
  applyTableFormatting(ws, computeSubRow, k8sSubRow, dbSubRow, othersSubRow);
}

// ============================================================
// Table Formatting: Merge, Protection, Borders
// ============================================================

/** Standard thin border for all cells in data rows */
const THIN_BORDER = {
  top: { style: "thin" as const, color: { argb: "FF000000" } },
  bottom: { style: "thin" as const, color: { argb: "FF000000" } },
  left: { style: "thin" as const, color: { argb: "FF000000" } },
  right: { style: "thin" as const, color: { argb: "FF000000" } },
};

/** Safely unmerge then re-merge a range (handles shifted positions after spliceRows) */
function reMerge(ws: ExcelJS.Worksheet, range: string): void {
  try { ws.unMergeCells(range); } catch { /* not merged */ }
  try { ws.mergeCells(range); } catch { /* merge conflict */ }
}

/**
 * Apply formatting to all 4 tables (compute, kubernetes, database, others) in the Production sheet:
 *
 * 1. Re-merge all header, subtotal, and yearly rows (A:F) at correct positions after row insertion.
 * 2. Lock merged cells and enable sheet protection.
 * 3. Apply all-border to data rows + 10 buffer empty rows (for user-added rows).
 *
 * Section structure (each table):
 *   titleRow:     Section title (B:I merged) + "No" column (A:title:A:header2 vertical merge)
 *   headerRow1:   Column group headers (E:F, G:H merged) + vertical merges (B, C, D, I)
 *   headerRow2:   Sub-column headers (individual cells)
 *   dataStart:    First data row
 *   subRow:       Subtotal row (A:F merged)
 *   yearlyRow:    Yearly row (A:F merged)
 *
 * Pattern: titleRow = prevSubRow + 3, dataStart = prevSubRow + 6
 *          (3 header rows: title, headerRow1, headerRow2; then data; gap row before next title)
 */
function applyTableFormatting(
  ws: ExcelJS.Worksheet,
  computeSubRow: number,
  k8sSubRow: number,
  dbSubRow: number,
  othersSubRow: number
): void {
  // === 5a. Clear ALL existing merges (spliceRows left them at old positions) ===
  const existingMerges = [...(ws.model.merges || [])];
  for (const range of existingMerges) {
    try { ws.unMergeCells(range); } catch { /* ignore */ }
  }

  // === 5b. Define section positions based on returned subtotal rows ===
  // Pattern: title = prevSub + 3, headerRow1 = prevSub + 4, headerRow2 = prevSub + 5, dataStart = prevSub + 6
  // Compute starts at R3 (title), R6 (data) — before any insertion, so fixed
  const sections = [
    {
      name: "compute",
      title: 3,
      headerRow1: 4,
      headerRow2: 5,
      dataStart: 6,
      sub: computeSubRow,
      yearly: computeSubRow + 1,
    },
    {
      name: "kubernetes",
      title: computeSubRow + 3,
      headerRow1: computeSubRow + 4,
      headerRow2: computeSubRow + 5,
      dataStart: computeSubRow + 6,
      sub: k8sSubRow,
      yearly: k8sSubRow + 1,
    },
    {
      name: "database",
      title: k8sSubRow + 3,
      headerRow1: k8sSubRow + 4,
      headerRow2: k8sSubRow + 5,
      dataStart: k8sSubRow + 6,
      sub: dbSubRow,
      yearly: dbSubRow + 1,
    },
    {
      name: "others",
      title: dbSubRow + 3,
      headerRow1: dbSubRow + 4,
      headerRow2: dbSubRow + 5,
      dataStart: dbSubRow + 6,
      sub: othersSubRow,
      yearly: othersSubRow + 1,
    },
  ];

  // === 5c. Re-apply all merges at correct positions ===
  // Main title row (R1)
  reMerge(ws, "A1:I1");

  for (const s of sections) {
    // Section title row: B:I (section name), A:title:A:header2 ("No" vertical)
    reMerge(ws, `B${s.title}:I${s.title}`);
    reMerge(ws, `A${s.title}:A${s.headerRow2}`);
    // Column header row 1: E:F (Subscription Type), G:H (Total Monthly Price)
    reMerge(ws, `E${s.headerRow1}:F${s.headerRow1}`);
    reMerge(ws, `G${s.headerRow1}:H${s.headerRow1}`);
    // Column header verticals: B, C, D, I (headerRow1:headerRow2)
    reMerge(ws, `B${s.headerRow1}:B${s.headerRow2}`);
    reMerge(ws, `C${s.headerRow1}:C${s.headerRow2}`);
    reMerge(ws, `D${s.headerRow1}:D${s.headerRow2}`);
    reMerge(ws, `I${s.headerRow1}:I${s.headerRow2}`);
    // Subtotal row: A:F merged
    reMerge(ws, `A${s.sub}:F${s.sub}`);
    // Yearly row: A:F merged
    reMerge(ws, `A${s.yearly}:F${s.yearly}`);
  }

  // === 5d. Apply all-border to data rows + 10 buffer empty rows ===
  // Pre-formatting empty rows ensures user-added rows already have borders.
  const BUFFER_ROWS = 10;
  const MAX_COL = 9; // Columns A through I

  for (const s of sections) {
    for (let r = s.dataStart; r <= s.yearly + BUFFER_ROWS; r++) {
      for (let c = 1; c <= MAX_COL; c++) {
        const cell = ws.getCell(r, c);
        cell.border = {
          top: { ...THIN_BORDER.top },
          bottom: { ...THIN_BORDER.bottom },
          left: { ...THIN_BORDER.left },
          right: { ...THIN_BORDER.right },
        };
      }
    }
  }

  // === 5e. Cell protection: lock merged cells, unlock data cells ===
  // Lock: R1 (title), section title, header rows, subtotal, yearly
  const lockRows = new Set<number>([1]); // R1
  for (const s of sections) {
    lockRows.add(s.title);
    lockRows.add(s.headerRow1);
    lockRows.add(s.headerRow2);
    lockRows.add(s.sub);
    lockRows.add(s.yearly);
  }
  for (const r of lockRows) {
    for (let c = 1; c <= MAX_COL; c++) {
      ws.getCell(r, c).protection = { locked: true };
    }
  }

  // Unlock: all data rows + buffer rows (excluding locked rows)
  for (const s of sections) {
    for (let r = s.dataStart; r <= s.yearly + BUFFER_ROWS; r++) {
      if (lockRows.has(r)) continue;
      for (let c = 1; c <= MAX_COL; c++) {
        ws.getCell(r, c).protection = { locked: false };
      }
    }
  }

  // === 5f. Enable sheet protection ===
  // Allows: selecting cells, inserting rows, sorting, auto-filter
  // Prevents: formatting cells/columns/rows (preserves borders), deleting rows/columns
  ws.protect("", {
    selectLockedCells: true,
    selectUnlockedCells: true,
    formatCells: false,
    formatColumns: false,
    formatRows: false,
    insertRows: true,
    insertColumns: false,
    deleteRows: false,
    deleteColumns: false,
    sort: true,
    autoFilter: true,
  });
}
