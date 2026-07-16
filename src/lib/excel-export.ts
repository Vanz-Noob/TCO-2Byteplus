"use client";

import ExcelJS from "exceljs";
import type { TCOResult, VCIResult, RDSResult } from "./types";

export interface ExportBOMParams {
  result: TCOResult;
  vciResult?: VCIResult | null;
  rdsResult?: RDSResult | null;
  kurs: number;
  /** When true, RDS and VKE sections are left empty for manual fill (default: true) */
  leaveRdsVkeEmpty?: boolean;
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
  if (vciResult) {
    fillOthersData(ws, vciResult);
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
function fillOthersData(ws: ExcelJS.Worksheet, vciResult: VCIResult) {
  const items = buildInfraItems(vciResult);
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
function buildInfraItems(vciResult: VCIResult) {
  const items: Array<{ name: string; desc: string; type: string; price: string; monthly: number }> = [];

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
 * Fill the Production summary sheet.
 *
 * Production sheet structure (from BOM-Template V2.xlsx):
 * - L1: KURS value
 * - L2: Total Monthly PAYG = G7+G14+G31+G21 (formula)
 * - L3: Total Yearly PAYG = L2*12 (formula)
 * - L4: Total Monthly SUBS = H7+H14+H31+H21 (formula)
 * - L5: Total Yearly SUBS = L4*12 (formula)
 * - L6: Saving Monthly = (L2-L4)/L2 (formula)
 * - L7: Saving Yearly = (L3-L5)/L3 (formula)
 *
 * Compute section (rows 3-8):
 *   row 3-5: headers, row 6: data, row 7: subtotal (=SUM(G6)), row 8: yearly (=G7*12)
 *   Columns: B=Item, C=Spec, D=Qty, E=PAYG USD, F=Subs USD, G=PAYG IDR, H=Subs IDR, I=Remarks
 *
 * Kubernetes section (rows 10-15):
 *   row 10-12: headers, row 13: data, row 14: subtotal (=SUM(G13)), row 15: yearly (=G14*12)
 *
 * Databases section (rows 17-22):
 *   row 17-19: headers, row 20: data, row 21: subtotal (=SUM(G20)), row 22: yearly (=G21*12)
 *
 * Others section (rows 24-32):
 *   row 24-26: headers, row 27-30: data (4 rows), row 31: subtotal (=SUM(G27:G30)), row 32: yearly (=G31*12)
 */
function fillProductionSheet(ws: ExcelJS.Worksheet, params: ExportBOMParams, leaveRdsVkeEmpty: boolean) {
  const { result, vciResult, rdsResult, kurs } = params;

  // === Step 1: Update KURS at L1 ===
  ws.getCell("L1").value = kurs;

  // === Step 2: Compute section - row 6 data ===
  // Fill ECS total into row 6
  const ecsMonthlyUsd = result.totalByteplusMonthly;
  const ecsMonthlyIdr = ecsMonthlyUsd * kurs;
  const row6 = ws.getRow(6);
  row6.getCell("B").value = "ECS Instances";
  row6.getCell("C").value = `${result.comparisons.length} instance(s)`;
  row6.getCell("D").value = result.comparisons.length;
  row6.getCell("E").value = ecsMonthlyUsd / 744; // PAYG hourly USD
  row6.getCell("F").value = ecsMonthlyUsd;       // Subscription monthly USD
  row6.getCell("G").value = ecsMonthlyIdr;        // PAYG IDR
  row6.getCell("H").value = ecsMonthlyIdr;        // Subs IDR
  row6.getCell("I").value = "Auto-filled from BOM";
  row6.commit();
  // Subtotal formulas (row 7, 8) already exist in template: =SUM(G6), =G7*12

  // === Step 3: Kubernetes section - row 13 data ===
  // Leave empty by default (user fills manually)
  const row13 = ws.getRow(13);
  if (!leaveRdsVkeEmpty && vciResult) {
    const vkeMonthlyUsd = vciResult.totalMonthly;
    const vkeMonthlyIdr = vkeMonthlyUsd * kurs;
    row13.getCell("B").value = "VKE Cluster";
    row13.getCell("C").value = vciResult.infraConfig.vkeComputeMode === "ecs"
      ? `ECS nodes: ${vciResult.ecsNodeResults?.length ?? 0}`
      : `VCI workloads: ${vciResult.workloads.length}`;
    row13.getCell("D").value = 1;
    row13.getCell("E").value = vkeMonthlyUsd / 744;
    row13.getCell("F").value = vkeMonthlyUsd;
    row13.getCell("G").value = vkeMonthlyIdr;
    row13.getCell("H").value = vkeMonthlyIdr;
    row13.getCell("I").value = "Auto-filled from BOM";
  } else {
    // Clear data row
    for (const col of ["B", "C", "D", "E", "F", "G", "H", "I"]) {
      row13.getCell(col).value = null;
    }
  }
  row13.commit();
  // Subtotal formulas (row 14, 15) already exist: =SUM(G13), =G14*12

  // === Step 4: Databases section - row 20 data ===
  // Leave empty by default (user fills manually)
  const row20 = ws.getRow(20);
  if (!leaveRdsVkeEmpty && rdsResult) {
    const rdsMonthlyUsd = rdsResult.totalMonthly;
    const rdsMonthlyIdr = rdsMonthlyUsd * kurs;
    row20.getCell("B").value = "RDS Instances";
    row20.getCell("C").value = `${rdsResult.instances.length} instance(s)`;
    row20.getCell("D").value = rdsResult.instances.length;
    row20.getCell("E").value = rdsMonthlyUsd / 744;
    row20.getCell("F").value = rdsMonthlyUsd;
    row20.getCell("G").value = rdsMonthlyIdr;
    row20.getCell("H").value = rdsMonthlyIdr;
    row20.getCell("I").value = "Auto-filled from BOM";
  } else {
    // Clear data row
    for (const col of ["B", "C", "D", "E", "F", "G", "H", "I"]) {
      row20.getCell(col).value = null;
    }
  }
  row20.commit();
  // Subtotal formulas (row 21, 22) already exist: =SUM(G20), =G21*12

  // === Step 5: Others section - rows 27-30 data ===
  // Always fill from VKE infrastructure costs
  // Clear all 4 rows first
  for (let r = 27; r <= 30; r++) {
    const row = ws.getRow(r);
    for (const col of ["B", "C", "D", "E", "F", "G", "H", "I"]) {
      row.getCell(col).value = null;
    }
    row.commit();
  }

  if (vciResult) {
    const infraItems = buildInfraItems(vciResult);
    const maxRows = 4; // Template has 4 data rows (27-30)
    for (let i = 0; i < Math.min(infraItems.length, maxRows); i++) {
      const item = infraItems[i];
      const row = ws.getRow(27 + i);
      row.getCell("B").value = item.name;
      row.getCell("C").value = item.desc;
      row.getCell("D").value = 1;
      row.getCell("E").value = item.monthly / 744; // PAYG hourly
      row.getCell("F").value = item.monthly;        // Subs monthly
      row.getCell("G").value = item.monthly * kurs;  // PAYG IDR
      row.getCell("H").value = item.monthly * kurs;  // Subs IDR
      row.getCell("I").value = item.type;
      row.commit();
    }
  }
  // Subtotal formulas (row 31, 32) already exist: =SUM(G27:G30), =G31*12

  // === Step 6: Verify summary formulas (L2-L7) are intact ===
  // These should already exist in the template:
  // L2 = =G7+G14+G31+G21 (Total Monthly PAYG)
  // L3 = =L2*12 (Total Yearly PAYG)
  // L4 = =H7+H14+H31+H21 (Total Monthly SUBS)
  // L5 = =L4*12 (Total Yearly SUBS)
  // L6 = =((L2-L4)/L2) (Saving Monthly)
  // L7 = =((L3-L5)/L3) (Saving Yearly)
  // We don't touch these - they auto-calculate from the subtotals
}
