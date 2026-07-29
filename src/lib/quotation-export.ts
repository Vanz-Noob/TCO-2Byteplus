"use client";

import ExcelJS from "exceljs";
import type { TCOResult, VCIResult, RDSResult, BOMSelection, InfraServiceConfig } from "./types";
import { calcInfraServiceMonthly, calcAllAddons } from "./additional-pricing";

export interface ExportQuotationParams {
  result: TCOResult;
  vciResult?: VCIResult | null;
  rdsResult?: RDSResult | null;
  kurs: number;
  bomSelections?: BOMSelection[];
  /** Customer info (optional) */
  customerName?: string;
  customerAddress?: string;
  customerEmail?: string;
  /** Standalone infrastructure services (NAT Gateway, VPN, NLB, CLB, ALB) */
  infraServices?: InfraServiceConfig;
  /** Standalone addon selections (EBS, FileNAS, TOS, NAT, VPN, LB) */
  addonsSelection?: any;
}

/** A single line item in the quotation */
interface QuotationItem {
  name: string;            // Product name (e.g. "ECS (ecs.c3a.24xlarge)")
  description: string;      // Short description line (e.g. "BytePlus Elastic Compute Service, ecs.c3a.24xlarge")
  priceUsd: number;
  qty: number;
  specLines: string[];      // Each line goes in column C on separate rows (e.g. "spesification: 96 Core CPU, 192 GB RAM")
}

/**
 * Validate that all required fields are present before generating the quotation.
 */
function validateQuotationParams(params: ExportQuotationParams): void {
  const { result, kurs } = params;

  if (kurs === undefined || kurs === null || isNaN(kurs)) {
    throw new Error("Nilai KURS tidak valid. Masukkan angka yang benar.");
  }
  if (kurs <= 0) {
    throw new Error("Nilai KURS harus positif (> 0).");
  }
  if (kurs < 100 || kurs > 100000) {
    throw new Error("Nilai KURS di luar rentang wajar (100-100000).");
  }

  if (!result) {
    throw new Error("Data hasil perhitungan tidak ditemukan. Generate BOM terlebih dahulu.");
  }

  const hasECS = result.comparisons && result.comparisons.length > 0;
  const hasVKE = params.vciResult && (
    (params.vciResult.workloads && params.vciResult.workloads.length > 0) ||
    (params.vciResult.ecsNodeResults && params.vciResult.ecsNodeResults.length > 0)
  );
  const hasRDS = params.rdsResult && params.rdsResult.instances && params.rdsResult.instances.length > 0;
  const hasAddons = params.addonsSelection && Object.values(params.addonsSelection).some((a: any) => a.enabled);
  const hasInfraServices = params.infraServices && Object.values(params.infraServices).some((s: any) => s.enabled);

  if (!hasECS && !hasVKE && !hasRDS && !hasAddons && !hasInfraServices) {
    throw new Error("Tidak ada data untuk di-export. Pilih minimal 1 instance ECS, VKE workload, RDS database, atau infrastruktur addon.");
  }

  if (hasECS) {
    for (let i = 0; i < result.comparisons.length; i++) {
      const c = result.comparisons[i];
      if (!c.matchedByteplus) {
        throw new Error(`Data ECS baris ${i + 1}: matchedByteplus tidak boleh kosong.`);
      }
      const inst = c.matchedByteplus;
      if (!inst.instanceType || typeof inst.vcpu !== "number" || typeof inst.memoryGB !== "number") {
        throw new Error(`Data ECS baris ${i + 1}: spesifikasi instance tidak lengkap.`);
      }
      if (typeof inst.pricePerMonth !== "number" || inst.pricePerMonth < 0) {
        throw new Error(`Data ECS baris ${i + 1}: harga tidak valid.`);
      }
      if (!c.instanceAddOn) {
        throw new Error(`Data ECS baris ${i + 1}: konfigurasi add-on tidak boleh kosong.`);
      }
    }
  }

  if (params.vciResult) {
    if (typeof params.vciResult.totalMonthly !== "number") {
      throw new Error("Data VKE: totalMonthly tidak valid.");
    }
    if (!params.vciResult.infraConfig) {
      throw new Error("Data VKE: infraConfig tidak boleh kosong.");
    }
  }

  if (params.rdsResult) {
    if (!params.rdsResult.instances || !Array.isArray(params.rdsResult.instances)) {
      throw new Error("Data RDS: instances tidak valid atau bukan array.");
    }
  }
}

/**
 * Export a Quotation file following the BytePlus Quotation format.
 *
 * Template: public/(CONFIG) BytePlus Qoutation.xlsx, sheet "config"
 *
 * CRITICAL RULES (per user specification):
 * 1. Column B (Item): filled with full product name
 * 2. Column C (Description): filled with complete product details
 * 3. Column E: filled with USD price (number) — the base price
 * 4. Column F: filled with IDR formula =E{row}*$F$15 (USD × KURS = IDR)
 * 5. F15 = KURS (IDR per USD)
 * 6. DO NOT modify template structure: no unmerge, no re-merge, no style changes,
 *    no width/height changes, no format changes. Only fill data values.
 *
 * Template structure (sheet "config"):
 * - R2-R7:  Company header (PT. Blue Power Technology) — preserved
 * - R11-R13: Customer info + dates
 * - R15:    B15="Virtual Server: Jakarta", F15=KURS
 * - R16:    "Monthly Subscription" header (merged B16:F16)
 * - R17:    Column headers (B=Item, C/D=Description, E/F="Price Total (IDR)")
 * - R18-R23: Subscription data rows (6 rows, C:D merged per row)
 * - R24:    Gap row
 * - R25:    "Others - Pay as you go" header (merged B25:F25)
 * - R26:    Column headers (merged C26:D26, E26:F26)
 * - R27-R31: Others data rows (5 rows, C:D merged per row)
 * - R32:    Gap row
 * - R33:    Total (merged B33:D33, E33:F33) = SUM(E18:F23,E27:F31)
 * - R34:    Special Disc (merged B34:D34, E34:F34) = 0.1
 * - R35:    GRAND TOTAL (merged B35:D35, E35:F35) = (1-E34)*E33
 * - R37+:   Terms of Service (preserved)
 */
export async function exportQuotationToExcel(params: ExportQuotationParams): Promise<void> {
  const { result, vciResult, rdsResult, kurs } = params;
  const comparisons = result.comparisons;

  // === Step 0: Validate ===
  validateQuotationParams(params);

  // === Step 1: Fetch template ===
  let templateBuffer: ArrayBuffer;
  try {
    const response = await fetch("/(CONFIG) BytePlus Qoutation.xlsx");
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    templateBuffer = await response.arrayBuffer();
  } catch (err) {
    throw new Error(
      "Gagal memuat template Quotation. Pastikan file '(CONFIG) BytePlus Qoutation.xlsx' tersedia di folder public/. " +
      (err instanceof Error ? `Detail: ${err.message}` : "")
    );
  }

  // === Step 2: Load workbook ===
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(templateBuffer);
  } catch {
    throw new Error("Gagal membaca template Quotation. File mungkin rusak atau format tidak didukung.");
  }

  // Sheet name is "config" (NOT "Yayasan Tifa" which is in the root copy)
  const ws = workbook.getWorksheet("config");
  if (!ws) {
    throw new Error("Sheet 'config' tidak ditemukan dalam template Quotation.");
  }

  // === Step 3: Set KURS at F15 ===
  ws.getCell("F15").value = kurs;

  // === Step 4: Fill customer info (if provided) ===
  if (params.customerName) ws.getCell("C11").value = params.customerName;
  if (params.customerAddress) ws.getCell("C12").value = params.customerAddress;
  if (params.customerEmail) ws.getCell("C13").value = params.customerEmail;

  // === Step 5: Set Date Of Issue (F12) and Valid Until (F13) ===
  ws.getCell("F12").value = new Date();
  ws.getCell("F13").value = { formula: "F12+30" };

  // === Step 6: Build data items from app configuration ===
  // Each item uses multiple rows:
  //   Row 1: B=product name, C=description (e.g. "BytePlus Elastic Compute Service, ecs.c3a.24xlarge"), E=USD, F=IDR formula
  //   Row 2: C="spesification: 96 Core CPU, 192 GB RAM"
  //   Row 3: C="OS: Linux"
  //   Row 4: C="Region: Asia Pacific (Jakarta)"
  //   Row 5: C="System Disk: ESSD_PL0 40GB"
  //   Last row: B="Qty: N", C=billing type

  // --- ECS items ---
  const ecsItems: QuotationItem[] = comparisons.map((c) => {
    const inst = c.matchedByteplus;
    const sel = params.bomSelections?.find(s => s.instanceType === inst.instanceType);
    const qty = sel?.count || 1;
    const isSubs = sel?.billingType === "subscription";
    const hoursMo = isSubs ? 744 : (sel?.customHoursPerMonth && sel.customHoursPerMonth > 0 ? sel.customHoursPerMonth : 744);
    return {
      name: `ECS (${inst.instanceType})`,
      description: `BytePlus Elastic Compute Service, ${inst.instanceType}`,
      priceUsd: inst.pricePerMonth * qty,
      qty,
      specLines: [
        `spesification: ${inst.vcpu} Core CPU, ${inst.memoryGB} GB RAM`,
        `OS: ${c.instanceAddOn.osType || "Linux"}`,
        `Region: ${result.targetRegion}`,
        `System Disk: ${c.instanceAddOn.systemDiskType} ${c.instanceAddOn.systemDiskSizeGB}GB`,
        `Usage: ${hoursMo} hours/month${hoursMo !== 744 ? " (custom)" : ""}`,
        isSubs ? "Subscription" : `Pay as you go (${hoursMo}h/mo)`,
      ],
    };
  });

  // --- VKE items ---
  const vkeItems: QuotationItem[] = [];
  if (vciResult) {
    if (vciResult.ecsNodeResults) {
      for (const n of vciResult.ecsNodeResults) {
        vkeItems.push({
          name: `VKE Node (${n.instanceType})`,
          description: `BytePlus VKE Worker Node, ${n.instanceType}`,
          priceUsd: n.pricePerMonth,
          qty: 1,
          specLines: [
            `spesification: ${n.vcpu} Core CPU, ${n.memoryGB} GB RAM`,
            `Region: ${vciResult.targetRegion}`,
            "Managed Node Pool",
            "Subscription",
          ],
        });
      }
    }
    for (const w of vciResult.workloads) {
      vkeItems.push({
        name: `VCI (${w.workload.name})`,
        description: `BytePlus VCI Serverless, ${w.workload.family}`,
        priceUsd: w.totalMonthly,
        qty: w.workload.replicas,
        specLines: [
          `spesification: ${w.workload.vcpu} vCPU, ${w.workload.memoryGB} GB per instance`,
          `Region: ${vciResult.targetRegion}`,
          "VCI Serverless",
          "Pay as you go",
        ],
      });
    }
  }

  // --- RDS items ---
  const rdsItems: QuotationItem[] = [];
  if (rdsResult) {
    for (const r of rdsResult.instances) {
      const engineLabel = r.config.engine === "redis" ? "Cache for Redis" : `RDS for ${r.config.engine}`;
      rdsItems.push({
        name: `${engineLabel} (${r.config.spec || "redis"})`,
        description: `BytePlus ${engineLabel}, ${r.config.spec || "redis"}`,
        priceUsd: r.totalMonthly,
        qty: r.config.nodeCount,
        specLines: [
          `spesification: ${r.vcpu} Core CPU, ${r.memoryGB} GB RAM`,
          `Region: ${result.targetRegion}`,
          `Storage: ${r.config.storageGB} GB`,
          r.config.billingMode === "subscription" ? "Subscription" : "Pay as you go",
        ],
      });
    }
  }

  // --- Others items ---
  const othersItems: QuotationItem[] = [];
  const ecsEipMonthly = comparisons.reduce((s, c) => s + (c.addOnCosts.eipMonthly || 0), 0);
  const ecsSnapshotMonthly = comparisons.reduce((s, c) => s + (c.addOnCosts.snapshotMonthly || 0), 0);

  if (ecsEipMonthly > 0) {
    const egress = result.defaultAddOns?.eipEgressGB || 50;
    othersItems.push({
      name: "EIP (Elastic IP)",
      description: "BytePlus Elastic IP",
      priceUsd: ecsEipMonthly,
      qty: comparisons.length,
      specLines: [
        `spesification: ${comparisons.length} Static IP`,
        `Egress: ${egress} Gb`,
        "Pay as you go",
      ],
    });
  }
  if (ecsSnapshotMonthly > 0) {
    othersItems.push({
      name: "Snapshot",
      description: "BytePlus ECS Disk Snapshot",
      priceUsd: ecsSnapshotMonthly,
      qty: 1,
      specLines: ["spesification: ECS disk snapshot", "Pay as you go"],
    });
  }
  if (vciResult) {
    for (const item of buildInfraItemsForQuotation(vciResult)) {
      othersItems.push(item);
    }
  }
  // Standalone infrastructure services (NAT Gateway, VPN, NLB, CLB, ALB)
  if (params.infraServices) {
    const infraItems = calcInfraServiceMonthly(params.infraServices);
    for (const item of infraItems) {
      othersItems.push({
        name: item.name,
        description: `BytePlus ${item.name}`,
        priceUsd: item.monthly,
        qty: 1,
        specLines: [item.desc, "Pay as you go"],
      });
    }
  }
  // Standalone addon selections (EBS, FileNAS, TOS, NAT, VPN, LB)
  if (params.addonsSelection) {
    const addonItems = calcAllAddons(params.addonsSelection);
    for (const item of addonItems) {
      othersItems.push({
        name: item.name,
        description: `BytePlus ${item.name}`,
        priceUsd: item.monthly,
        qty: 1,
        specLines: [item.usage, item.billingMode],
      });
    }
  }

  // === Step 7: Fill Subscription data (R18-R23, 6 rows) ===
  // Each item uses multiple rows:
  //   Row 1: B=product name, C=description, E=USD price, F=IDR formula
  //   Row 2..N-1: C=spec lines (spesification, OS, Region, System Disk, etc.)
  //   Last row: B="Qty: N", C=billing type (last specLine)
  const subStartRow = 18;
  const subMaxRows = 6; // R18-R23
  const subItems = [...ecsItems, ...vkeItems, ...rdsItems];
  // Each item uses 1 (header) + specLines.length rows
  const subRowsNeeded = subItems.reduce((sum, item) => sum + 1 + item.specLines.length, 0);

  // Insert rows if needed
  if (subRowsNeeded > subMaxRows) {
    const insertCount = subRowsNeeded - subMaxRows;
    const emptyRows: any[][] = Array.from({ length: insertCount }, () => []);
    ws.spliceRows(subStartRow + subMaxRows, 0, ...emptyRows);
  }

  let currentSubRow = subStartRow;
  const subItemRows: number[] = []; // anchor rows for SUM range
  for (const item of subItems) {
    const anchorRow = currentSubRow;
    // Row 1: B=product name, C=description, E=USD price, F=IDR formula
    ws.getCell(`B${anchorRow}`).value = item.name;
    ws.getCell(`C${anchorRow}`).value = item.description;
    ws.getCell(`E${anchorRow}`).value = item.priceUsd;
    ws.getCell(`F${anchorRow}`).value = { formula: `E${anchorRow}*$F$15` };
    currentSubRow++;
    // Spec lines: each on its own row in column C
    for (let i = 0; i < item.specLines.length - 1; i++) {
      ws.getCell(`C${currentSubRow}`).value = item.specLines[i];
      currentSubRow++;
    }
    // Last spec line: B="Qty: N", C=last spec line (billing type)
    ws.getCell(`B${currentSubRow}`).value = `Qty: ${item.qty}`;
    ws.getCell(`C${currentSubRow}`).value = item.specLines[item.specLines.length - 1] || "";
    subItemRows.push(anchorRow);
    currentSubRow++;
  }
  const subEndRow = currentSubRow - 1;

  // Clear unused subscription data rows when no subItems (template may have sample data)
  if (subItems.length === 0) {
    for (let r = subStartRow; r < subStartRow + subMaxRows; r++) {
      for (const col of ["B", "C", "E", "F"]) {
        ws.getCell(`${col}${r}`).value = null;
      }
    }
  }

  // === Step 8: Fill Others data (multi-row per item, shifted by inserted rows) ===
  const othersShift = Math.max(0, subRowsNeeded - subMaxRows);
  const othersStartRow = 27 + othersShift;
  const othersMaxRows = 5;
  const othersRowsNeeded = othersItems.reduce((sum, item) => sum + 1 + item.specLines.length, 0);

  // Insert rows if needed
  if (othersRowsNeeded > othersMaxRows) {
    const insertCount = othersRowsNeeded - othersMaxRows;
    const emptyRows: any[][] = Array.from({ length: insertCount }, () => []);
    ws.spliceRows(othersStartRow + othersMaxRows, 0, ...emptyRows);
  }

  let currentOthersRow = othersStartRow;
  const othersItemRows: number[] = [];
  for (const item of othersItems) {
    const anchorRow = currentOthersRow;
    ws.getCell(`B${anchorRow}`).value = item.name;
    ws.getCell(`C${anchorRow}`).value = item.description;
    ws.getCell(`E${anchorRow}`).value = item.priceUsd;
    ws.getCell(`F${anchorRow}`).value = { formula: `E${anchorRow}*$F$15` };
    currentOthersRow++;
    for (let i = 0; i < item.specLines.length - 1; i++) {
      ws.getCell(`C${currentOthersRow}`).value = item.specLines[i];
      currentOthersRow++;
    }
    ws.getCell(`B${currentOthersRow}`).value = `Qty: ${item.qty}`;
    ws.getCell(`C${currentOthersRow}`).value = item.specLines[item.specLines.length - 1] || "";
    othersItemRows.push(anchorRow);
    currentOthersRow++;
  }
  const othersEndRow = currentOthersRow - 1;

  // Clear unused others data rows when no othersItems (template may have sample data)
  if (othersItems.length === 0) {
    for (let r = othersStartRow; r < othersStartRow + othersMaxRows; r++) {
      for (const col of ["B", "C", "E", "F"]) {
        ws.getCell(`${col}${r}`).value = null;
      }
    }
  }

  // === Step 9: Update Total, Discount, Grand Total formulas ===
  // Calculate how many rows were inserted (shift from original template position R33)
  const totalInsertedRows = Math.max(0, subRowsNeeded - subMaxRows) + Math.max(0, othersRowsNeeded - othersMaxRows);
  const totalRow = 33 + totalInsertedRows;
  const discountRow = totalRow + 1;
  const grandTotalRow = discountRow + 1;

  // Update Total formula: SUM of subscription + others ranges
  // Handle cases where one section is empty (subEndRow < subStartRow or othersEndRow < othersStartRow)
  const subRange = subEndRow >= subStartRow ? `E${subStartRow}:F${subEndRow}` : null;
  const othersRange = othersEndRow >= othersStartRow ? `E${othersStartRow}:F${othersEndRow}` : null;
  let sumFormula: string;
  if (subRange && othersRange) {
    sumFormula = `SUM(${subRange},${othersRange})`;
  } else if (subRange) {
    sumFormula = `SUM(${subRange})`;
  } else if (othersRange) {
    sumFormula = `SUM(${othersRange})`;
  } else {
    sumFormula = "0";
  }
  ws.getCell(`E${totalRow}`).value = { formula: sumFormula };
  // Update Grand Total formula: (1-E{discountRow})*E{totalRow}
  ws.getCell(`E${grandTotalRow}`).value = { formula: `(1-E${discountRow})*E${totalRow}` };

  // === Step 9.5: Re-apply merged cells at correct positions after row insertion ===
  // When spliceRows inserts rows, ExcelJS does NOT automatically shift merged cells
  // below the insertion point. This causes merged cells like B25:F25 ("Others - Pay
  // as you go") to break or stay at old positions. We must explicitly re-merge them.

  // Helper: safely unmerge then re-merge a range
  const reMerge = (range: string) => {
    try { ws.unMergeCells(range); } catch { /* not merged, ignore */ }
    try { ws.mergeCells(range); } catch { /* merge failed, ignore */ }
  };

  const subShift = Math.max(0, subRowsNeeded - subMaxRows); // rows inserted in subscription
  const othersHeaderRow = 25 + subShift;                    // was R25, shifted by sub insertion
  const othersTableHeaderRow = 26 + subShift;               // was R26
  const othersDataStart = 27 + subShift;                     // was R27

  // Others section header: B{headerRow}:F{headerRow} — "Others - Pay as you go"
  reMerge(`B${othersHeaderRow}:F${othersHeaderRow}`);

  // Others table headers: C:D and E:F
  reMerge(`C${othersTableHeaderRow}:D${othersTableHeaderRow}`);
  reMerge(`E${othersTableHeaderRow}:F${othersTableHeaderRow}`);

  // Total row merges: B:D and E:F
  reMerge(`B${totalRow}:D${totalRow}`);
  reMerge(`E${totalRow}:F${totalRow}`);

  // Discount row merges: B:D and E:F
  reMerge(`B${discountRow}:D${discountRow}`);
  reMerge(`E${discountRow}:F${discountRow}`);

  // Grand Total row merges: B:D and E:F
  reMerge(`B${grandTotalRow}:D${grandTotalRow}`);
  reMerge(`E${grandTotalRow}:F${grandTotalRow}`);

  // Subscription section header: B16:F16 (not shifted, stays at R16)
  reMerge("B16:F16");
  // Subscription column headers: C17:D17 and E17:F17 (not shifted)
  reMerge("C17:D17");
  reMerge("E17:F17");
  // Subscription title: B15:C15 (not shifted)
  reMerge("B15:C15");

  // === Step 9.6: Apply uniform formatting to all filled data cells ===
  // Template uses: Font=Verdana, thin black borders (FF000000) on all sides,
  // E column = USD currency format, F column = IDR currency format.
  // When rows are inserted via spliceRows, new rows don't inherit these formats,
  // so we must explicitly apply them to every cell we filled.

  // Standard thin border (matching template)
  const thinBorder = {
    top: { style: "thin" as const, color: { argb: "FF000000" } },
    bottom: { style: "thin" as const, color: { argb: "FF000000" } },
    left: { style: "thin" as const, color: { argb: "FF000000" } },
    right: { style: "thin" as const, color: { argb: "FF000000" } },
  };
  // Standard fonts (matching template)
  const dataFont = { name: "Verdana", size: 10, bold: false };
  const itemFont = { name: "Verdana", size: 11, bold: true };
  // Number formats
  const usdFmt = '"$"#,##0.00';       // USD: $1,234.56
  const idrFmt = '"Rp" #,##0';        // IDR: Rp 1,234,567
  const pctFmt = "0.00%";             // Percentage: 10.00%

  // Helper: apply border + font to a cell
  const styleCell = (rowNum: number, col: string, font: object, withBorder: boolean = true) => {
    const cell = ws.getCell(`${col}${rowNum}`);
    cell.font = { ...cell.font, ...font } as any;
    if (withBorder) cell.border = { ...thinBorder } as any;
  };

  // Format subscription data rows (R18 to subEndRow)
  for (let r = subStartRow; r <= subEndRow; r++) {
    styleCell(r, "B", itemFont);   // Column B: item names (bold)
    styleCell(r, "C", dataFont);   // Column C: descriptions
    // Column E: USD price format
    const eCell = ws.getCell(`E${r}`);
    eCell.font = dataFont as any;
    eCell.border = { ...thinBorder } as any;
    eCell.numFmt = usdFmt;
    eCell.alignment = { horizontal: "right" as const, vertical: "middle" as const };
    // Column F: IDR formula format
    const fCell = ws.getCell(`F${r}`);
    fCell.font = dataFont as any;
    fCell.border = { ...thinBorder } as any;
    fCell.numFmt = idrFmt;
    fCell.alignment = { horizontal: "right" as const, vertical: "middle" as const };
  }

  // Format Others header row
  styleCell(othersHeaderRow, "B", itemFont);
  styleCell(othersTableHeaderRow, "B", itemFont);
  styleCell(othersTableHeaderRow, "C", itemFont);
  styleCell(othersTableHeaderRow, "E", itemFont);

  // Format Others data rows (othersStartRow to othersEndRow)
  for (let r = othersStartRow; r <= othersEndRow; r++) {
    styleCell(r, "B", itemFont);
    styleCell(r, "C", dataFont);
    const eCell = ws.getCell(`E${r}`);
    eCell.font = dataFont as any;
    eCell.border = { ...thinBorder } as any;
    eCell.numFmt = usdFmt;
    eCell.alignment = { horizontal: "right" as const, vertical: "middle" as const };
    const fCell = ws.getCell(`F${r}`);
    fCell.font = dataFont as any;
    fCell.border = { ...thinBorder } as any;
    fCell.numFmt = idrFmt;
    fCell.alignment = { horizontal: "right" as const, vertical: "middle" as const };
  }

  // Format Total row (yellow fill, bold, USD/IDR formats)
  const totalFont = { name: "Verdana", size: 11, bold: true, color: { argb: "FF444444" } };
  styleCell(totalRow, "B", totalFont);
  const eTotalCell = ws.getCell(`E${totalRow}`);
  eTotalCell.font = totalFont as any;
  eTotalCell.numFmt = usdFmt;
  eTotalCell.alignment = { horizontal: "center" as const, vertical: "middle" as const };
  const fTotalCell = ws.getCell(`F${totalRow}`);
  fTotalCell.font = totalFont as any;
  fTotalCell.numFmt = idrFmt;
  fTotalCell.alignment = { horizontal: "center" as const, vertical: "middle" as const };

  // Format Discount row
  styleCell(discountRow, "B", totalFont);
  const eDiscCell = ws.getCell(`E${discountRow}`);
  eDiscCell.font = totalFont as any;
  eDiscCell.numFmt = pctFmt;
  const fDiscCell = ws.getCell(`F${discountRow}`);
  fDiscCell.font = totalFont as any;
  fDiscCell.numFmt = pctFmt;

  // Format Grand Total row
  styleCell(grandTotalRow, "B", totalFont);
  const eGrandCell = ws.getCell(`E${grandTotalRow}`);
  eGrandCell.font = totalFont as any;
  eGrandCell.numFmt = usdFmt;
  eGrandCell.alignment = { horizontal: "center" as const, vertical: "middle" as const };
  const fGrandCell = ws.getCell(`F${grandTotalRow}`);
  fGrandCell.font = totalFont as any;
  fGrandCell.numFmt = idrFmt;
  fGrandCell.alignment = { horizontal: "center" as const, vertical: "middle" as const };

  // === Step 10: Post-fill validation ===
  if (ws.getCell("F15").value !== kurs) {
    throw new Error("Validasi gagal: F15 (KURS) tidak terisi dengan benar.");
  }
  // Verify at least one E cell has USD price (check anchor rows only)
  let hasUsdPrice = false;
  for (const anchorRow of [...subItemRows, ...othersItemRows]) {
    const eVal = ws.getCell(`E${anchorRow}`).value;
    if (typeof eVal === "number" && eVal > 0) { hasUsdPrice = true; break; }
  }
  if (!hasUsdPrice) {
    throw new Error("Validasi gagal: Tidak ada harga USD yang terisi di kolom E.");
  }

  // === Step 11: Generate and download ===
  const outputBuffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([outputBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Byteplus-Quotation-${new Date().toISOString().split("T")[0]}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Build VKE infrastructure items for quotation (Others section) */
function buildInfraItemsForQuotation(vciResult: VCIResult): QuotationItem[] {
  const items: QuotationItem[] = [];

  items.push({
    name: "VKE Cluster Mgmt",
    description: "BytePlus VKE Cluster Management (Control Plane)",
    priceUsd: vciResult.vkeClusterMonthly,
    qty: 1,
    specLines: ["Pay as you go"],
  });
  if (vciResult.natGatewayMonthly > 0) {
    items.push({ name: "NAT Gateway", description: "BytePlus NAT Gateway (Pay-by-CU)", priceUsd: vciResult.natGatewayMonthly, qty: 1, specLines: ["Pay as you go"] });
  }
  if (vciResult.clbMonthly > 0) {
    items.push({ name: "CLB", description: `BytePlus Cloud Load Balancer (${vciResult.infraConfig.clbSpec})`, priceUsd: vciResult.clbMonthly, qty: 1, specLines: ["Pay as you go"] });
  }
  if (vciResult.eipMonthly > 0) {
    items.push({ name: "EIP (VKE)", description: `BytePlus Elastic IP for VKE (${vciResult.infraConfig.eipBillingMode === "traffic" ? vciResult.infraConfig.eipEgressGB + "GB egress" : vciResult.infraConfig.eipBandwidthMbps + " Mbps"})`, priceUsd: vciResult.eipMonthly, qty: 1, specLines: ["Pay as you go"] });
  }
  if (vciResult.containerRegistryMonthly > 0) {
    items.push({ name: "Container Registry", description: "BytePlus Container Registry Enterprise", priceUsd: vciResult.containerRegistryMonthly, qty: 1, specLines: ["Pay as you go"] });
  }
  if (vciResult.ebsMonthly > 0) {
    items.push({ name: "EBS", description: `BytePlus Elastic Block Storage (${vciResult.infraConfig.ebsType} ${vciResult.infraConfig.ebsSizeGB}GB)`, priceUsd: vciResult.ebsMonthly, qty: 1, specLines: ["Subscription"] });
  }
  if (vciResult.tlsMonthly > 0) {
    items.push({ name: "TLS", description: "BytePlus Torch Log Service", priceUsd: vciResult.tlsMonthly, qty: 1, specLines: ["Pay as you go"] });
  }
  if (vciResult.nasMonthly > 0) {
    items.push({ name: "FileNAS", description: `BytePlus File NAS (${vciResult.infraConfig.nasSizeGiB} GiB)`, priceUsd: vciResult.nasMonthly, qty: 1, specLines: ["Pay as you go"] });
  }
  if (vciResult.vmpMonthly > 0) {
    items.push({ name: "VMP", description: "BytePlus VMP (Prometheus Monitoring)", priceUsd: vciResult.vmpMonthly, qty: 1, specLines: ["Pay as you go"] });
  }

  return items;
}
