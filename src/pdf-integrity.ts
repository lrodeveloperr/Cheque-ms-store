import { NORTH_AMERICAN_TOP_CHEQUE, STOCK_LAYOUTS } from "./calibration.ts";
import { millimetresToPoints, stockProfileById } from "./global-stock-profiles.ts";
import { PDF_FONT_CAP_HEIGHT_RATIO } from "./pdf-font.ts";
import { CANADIAN_PREVIEW_DATE_PATTERN, type RenderedPdfArtifact } from "./pdf-renderer-core.ts";
import type { PrintPlan } from "./types.ts";

export interface PdfInspection {
  pageCount: number;
  exactLetter: boolean;
  exactPageSize: true;
  embeddedFonts: true;
  printScalingNone: true;
  fixedPageBoxes: true;
  micrBandClear: true;
  productionFurnitureAbsent: true;
  canadianDateClearancePt: number;
}

function requireCondition(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`PDF integrity failure: ${message}`);
}

function intersects(a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function inspectPdfArtifact(artifact: RenderedPdfArtifact, plan: PrintPlan): PdfInspection {
  const raw = Buffer.from(artifact.bytes).toString("latin1");
  requireCondition(raw.startsWith("%PDF-1.7"), "unexpected PDF version");
  requireCondition(artifact.integrity.planHash.length === 64 && artifact.integrity.pdfSha256.length === 64, "missing SHA-256 evidence");
  requireCondition(artifact.integrity.checkIds.join("\u0000") === plan.checkIds.join("\u0000"), "check IDs differ from the rendered plan");
  requireCondition(artifact.integrity.pageCount === plan.pages.length, "page count differs from the rendered plan");
  requireCondition((raw.match(/\/Type \/Page\b/g) ?? []).length === plan.pages.length, "PDF page tree count is wrong");
  for (const page of plan.pages) {
    const box = `0 0 ${Number(page.widthPt.toFixed(3))} ${Number(page.heightPt.toFixed(3))}`;
    requireCondition(raw.includes(`/MediaBox [${box}]`), "MediaBox does not match the print plan");
    requireCondition(raw.includes(`/CropBox [${box}]`), "CropBox differs from MediaBox");
    requireCondition(raw.includes(`/TrimBox [${box}]`), "TrimBox differs from MediaBox");
  }
  requireCondition((raw.match(/\/Rotate 0/g) ?? []).length === plan.pages.length, "page rotation is not fixed at zero");
  requireCondition(raw.includes("/PrintScaling /None") && raw.includes("/PickTrayByPDFSize true"), "actual-size viewer preferences are absent");
  requireCondition((raw.match(/\/FontFile2 /g) ?? []).length === 2, "both approved fonts must be embedded");
  requireCondition(!raw.includes("/Encrypt") && !raw.includes("/AcroForm") && !raw.includes("/JavaScript"), "active or encrypted PDF content is prohibited");

  for (const page of plan.pages) {
    for (const element of page.elements) {
      if (element.kind === "line") continue;
      requireCondition(element.xPt >= 0 && element.yPt >= 0 && element.xPt + element.widthPt <= page.widthPt + 0.01 && element.yPt + element.heightPt <= page.heightPt + 0.01, `${element.role} leaves the page`);
    }
  }
  const layout = STOCK_LAYOUTS[plan.layout]; const globalStock = plan.stockProfileId ? stockProfileById(plan.stockProfileId) : undefined;
  for (const page of plan.pages) for (const origin of layout.origins) {
    const bandHeight = globalStock ? millimetresToPoints(globalStock.clearBandBottomMm) : NORTH_AMERICAN_TOP_CHEQUE.micrClearBand.heightPt;
    const band = { x: 0, y: globalStock ? page.heightPt - bandHeight : origin.y + NORTH_AMERICAN_TOP_CHEQUE.micrClearBand.topPt, width: page.widthPt, height: bandHeight };
    for (const element of page.elements) {
      if (element.kind !== "text") continue;
      requireCondition(!intersects({ x: element.xPt, y: element.yPt, width: element.widthPt, height: element.heightPt }, band), `${element.role} enters the MICR band`);
    }
  }

  let productionFurnitureAbsent = true;
  if (artifact.integrity.renderMode === "production") {
    productionFurnitureAbsent = !raw.includes("WORKSBIEN BROWSER TEST") && !raw.includes("CHECK PREVIEW") && !raw.includes("Y Y Y Y M M D D") && !raw.includes("A A A A M M J J") && !raw.includes("SAMPLE ");
    requireCondition(productionFurnitureAbsent, "production PDF contains sample or simulated-stock furniture");
  }

  const amountTop = NORTH_AMERICAN_TOP_CHEQUE.convenienceAmount.yPt;
  const datePatternInkBottom = CANADIAN_PREVIEW_DATE_PATTERN.yPt + CANADIAN_PREVIEW_DATE_PATTERN.fontSizePt * PDF_FONT_CAP_HEIGHT_RATIO;
  const canadianDateClearancePt = amountTop - datePatternInkBottom;
  if (!globalStock) requireCondition(canadianDateClearancePt >= NORTH_AMERICAN_TOP_CHEQUE.convenienceAmount.clearPt, "Canadian date indicators do not have the normal 0.25-inch amount-box clearance");
  const exactLetter = plan.pages.every((page) => page.widthPt === 612 && page.heightPt === 792);
  return { pageCount: plan.pages.length, exactLetter, exactPageSize: true, embeddedFonts: true, printScalingNone: true, fixedPageBoxes: true, micrBandClear: true, productionFurnitureAbsent, canadianDateClearancePt };
}
