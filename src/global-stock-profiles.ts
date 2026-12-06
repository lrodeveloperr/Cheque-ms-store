/**
 * Source-backed measurements for overprinting bank-issued cheque stock.
 * International profiles require a NON-NEGOTIABLE calibration sample before
 * live output. The app never creates security features or MICR encoding.
 */
export type StockMeasurementKind = "FIXED" | "MINIMUM" | "MAXIMUM";
export type StockPresetReadiness = "MEASURED_OVERPRINT_PRESET" | "MEASURED_PRESET_REQUIRES_CALIBRATION";
export type GlobalStockAvailability = "LIVE_ENGINE" | "LIVE_AFTER_GUIDED_CALIBRATION";

export interface StockMeasurementSource {
  readonly authority: string;
  readonly title: string;
  readonly url: string;
  readonly verifiedOn: string;
}

export interface FieldBoxMm {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly align: "left" | "right" | "center";
}

export interface ChequeFieldGeometryMm {
  readonly checkNumber: FieldBoxMm;
  readonly date: FieldBoxMm;
  readonly payee: FieldBoxMm;
  readonly amountNumeric: FieldBoxMm;
  readonly amountWords: FieldBoxMm;
  readonly memo: FieldBoxMm;
}

export interface GlobalStockProfile {
  readonly id: string;
  readonly countryCode: string;
  readonly displayName: string;
  readonly widthMm: number;
  readonly heightMm: number;
  readonly measurementKind: StockMeasurementKind;
  readonly readiness: StockPresetReadiness;
  readonly availability: GlobalStockAvailability;
  readonly clearBandBottomMm: number;
  readonly currencyCodes: readonly string[];
  readonly dateFormat: "MM/DD/YYYY" | "YYYY-MM-DD" | "DD/MM/YYYY";
  readonly fields: ChequeFieldGeometryMm;
  readonly source: StockMeasurementSource;
  readonly customerNotice: string;
}

const source = (authority: string, title: string, url: string): StockMeasurementSource =>
  Object.freeze({ authority, title, url, verifiedOn: "2026-12-06" });

const SOURCES = Object.freeze({
  US: source("Federal Reserve Financial Services / ANSI ASC X9", "Federal Reserve check processing technical information", "https://www.frbservices.org/financial-services/check-services/check-services-setup/electronic-check-technical-information/"),
  CA: source("Payments Canada", "Standard 006 — Imageable MICR-Encoded Payment Items", "https://www.payments.ca/payment-resources/support-guides/business-guides/issuing-or-receiving-cheques"),
  AU: source("Australian Payments Network", "Design Specifications for Cheques and Deposit Forms, version 11.5.5", "https://auspaynet.com.au/sites/default/files/2017-10/Design%20Specifications%20for%20cheques%20and%20deposit%20forms.pdf"),
  IN: source("Reserve Bank of India", "Mechanised Cheque Processing System — General Guidelines", "https://www.rbi.org.in/Scripts/PublicationsView.aspx?id=1862"),
  GH: source("Bank of Ghana", "Cheque Printer Accreditation Standard, Schedules Five to Seven", "https://www.bog.gov.gh/wp-content/uploads/2021/11/Cheque-Printer-Accreditation-Standard.pdf"),
  KE: source("Central Bank of Kenya / Kenya Bankers Association", "Cheque Truncation System customer guide", "https://www.centralbank.go.ke/images/docs/NPS/CTS%20FAQs-revised.pdf"),
  GM: source("Central Bank of The Gambia", "Cheque Standard and Cheque Printer Accreditation Scheme", "https://www.cbg.gm/downloads-file/5861c32a-06e9-11ea-876c-02e599c15748"),
  BD: source("Bangladesh Bank", "Cheque Design Standards — Image and MICR Encoded Cheques", "https://www.bb.org.bd/aboutus/regulationguideline/hbchequedesignspec.pdf"),
  LK: source("LankaPay / Central Bank of Sri Lanka", "Cheque Imaging and Truncation System — standard cheque template", "https://www.lankapay.net/en/for-financial/cheque-clearing-%28cits%29"),
  JM: source("Retail Payments Jamaica Limited / Bank of Jamaica", "ACH Rules — Section A, Paper Items", "https://boj.org.jm/wp-content/uploads/2023/09/RPJL-ACH-Rules-Section-A-Paper-Items-Amended-July-2020.pdf"),
  TT: source("Bankers Association of Trinidad and Tobago / Central Bank of Trinidad and Tobago", "Electronic Cheque Clearing — CPA Standard 006 format", "https://batt.org.tt/cheque-clearing/"),
  BH: source("Central Bank of Bahrain", "Cheque Standards and Specifications", "https://cbb.gov.bh/wp-content/uploads/2018/12/FAQ-04-08-09-2.pdf"),
  OM: source("Central Bank of Oman", "Electronic Cheque Clearing Operating Rules — Rule 5", "https://cbo.gov.om/sites/assets/Documents/English/Publications/PaymentSystems/ECCOperatingRules.pdf"),
});

const notice = "Use only bank-issued preprinted stock. Print a NON-NEGOTIABLE sample, calibrate at 100% / Actual Size, and ask the account-holding bank to review a specimen when required.";

function portableFields(widthMm: number, heightMm: number, clearBandBottomMm: number): ChequeFieldGeometryMm {
  const safeBottom = heightMm - clearBandBottomMm;
  const amountWidth = Math.min(48, widthMm * 0.28);
  const amountY = Math.max(20, Math.min(safeBottom - 18, heightMm * 0.36));
  return Object.freeze({
    checkNumber: { x: widthMm - 36, y: 3, width: 30, height: 5, align: "right" },
    date: { x: widthMm - 50, y: 10, width: 44, height: 7, align: "right" },
    payee: { x: 20, y: amountY, width: widthMm - 20 - amountWidth - 11, height: 7, align: "left" },
    amountNumeric: { x: widthMm - amountWidth - 6, y: amountY, width: amountWidth, height: 7, align: "right" },
    amountWords: { x: 6, y: amountY + 11, width: widthMm - 12, height: 7, align: "left" },
    memo: { x: 14, y: safeBottom - 8, width: Math.min(90, widthMm * 0.48), height: 6, align: "left" },
  }) as ChequeFieldGeometryMm;
}

function withAmount(widthMm: number, heightMm: number, bandMm: number, amountNumeric: FieldBoxMm): ChequeFieldGeometryMm {
  const base = portableFields(widthMm, heightMm, bandMm);
  return Object.freeze({
    ...base,
    payee: { ...base.payee, y: Math.max(5, amountNumeric.y - 11), width: Math.max(30, amountNumeric.x - base.payee.x - 4) },
    amountNumeric,
    amountWords: { x: 6, y: amountNumeric.y, width: Math.max(30, amountNumeric.x - 12), height: Math.min(7, amountNumeric.height), align: "left" },
  }) as ChequeFieldGeometryMm;
}

type ProfileInput = Omit<GlobalStockProfile, "fields" | "customerNotice" | "readiness" | "availability"> & {
  fields?: ChequeFieldGeometryMm;
  native?: boolean;
};

function make(input: ProfileInput): GlobalStockProfile {
  const native = input.native === true;
  return Object.freeze({
    ...input,
    readiness: native ? "MEASURED_OVERPRINT_PRESET" : "MEASURED_PRESET_REQUIRES_CALIBRATION",
    availability: native ? "LIVE_ENGINE" : "LIVE_AFTER_GUIDED_CALIBRATION",
    fields: input.fields ?? portableFields(input.widthMm, input.heightMm, input.clearBandBottomMm),
    customerNotice: notice,
  });
}

export const GLOBAL_STOCK_PROFILES: readonly GlobalStockProfile[] = Object.freeze([
  make({ id:"US_BUSINESS_8.5X3.5", countryCode:"US", displayName:"United States — business check 8.5 × 3.5 in", widthMm:215.9, heightMm:88.9, measurementKind:"FIXED", clearBandBottomMm:15.875, currencyCodes:["USD"], dateFormat:"MM/DD/YYYY", source:SOURCES.US, native:true }),
  make({ id:"CA_BUSINESS_8.5X3.5", countryCode:"CA", displayName:"Canada — business cheque 8.5 × 3.5 in", widthMm:215.9, heightMm:88.9, measurementKind:"FIXED", clearBandBottomMm:15.875, currencyCodes:["CAD","USD"], dateFormat:"YYYY-MM-DD", source:SOURCES.CA, native:true }),
  make({ id:"AU_CHEQUE_MIN_159X64", countryCode:"AU", displayName:"Australia — minimum cheque 159 × 64 mm", widthMm:159, heightMm:64, measurementKind:"MINIMUM", clearBandBottomMm:16, currencyCodes:["AUD"], dateFormat:"DD/MM/YYYY", source:SOURCES.AU, fields:withAmount(159,64,16,{x:102,y:16,width:51,height:10,align:"right"}) }),
  make({ id:"AU_CHEQUE_MAX_210X93", countryCode:"AU", displayName:"Australia — maximum cheque 210 × 93 mm", widthMm:210, heightMm:93, measurementKind:"MAXIMUM", clearBandBottomMm:16, currencyCodes:["AUD"], dateFormat:"DD/MM/YYYY", source:SOURCES.AU, fields:withAmount(210,93,16,{x:153,y:45,width:51,height:10,align:"right"}) }),
  make({ id:"IN_STANDARD_8X3.667", countryCode:"IN", displayName:"India CTS — 8 × 3⅔ in", widthMm:203.2, heightMm:93.133, measurementKind:"FIXED", clearBandBottomMm:15.875, currencyCodes:["INR"], dateFormat:"DD/MM/YYYY", source:SOURCES.IN }),
  make({ id:"GH_PERSONAL_179X73", countryCode:"GH", displayName:"Ghana — personal cheque 179 × 73 mm", widthMm:179, heightMm:73, measurementKind:"FIXED", clearBandBottomMm:16, currencyCodes:["GHS"], dateFormat:"DD/MM/YYYY", source:SOURCES.GH, fields:withAmount(179,73,16,{x:122,y:29,width:52,height:9,align:"right"}) }),
  make({ id:"GH_CORPORATE_210X102", countryCode:"GH", displayName:"Ghana — corporate cheque 210 × 102 mm", widthMm:210, heightMm:102, measurementKind:"FIXED", clearBandBottomMm:16, currencyCodes:["GHS"], dateFormat:"DD/MM/YYYY", source:SOURCES.GH, fields:withAmount(210,102,16,{x:153,y:48,width:52,height:10,align:"right"}) }),
  make({ id:"KE_CTS_CORPORATE_7X4", countryCode:"KE", displayName:"Kenya CTS — corporate cheque 7 × 4 in", widthMm:177.8, heightMm:101.6, measurementKind:"FIXED", clearBandBottomMm:15.875, currencyCodes:["KES","GBP","USD","EUR"], dateFormat:"DD/MM/YYYY", source:SOURCES.KE }),
  make({ id:"GM_PERSONAL_174.6X73", countryCode:"GM", displayName:"The Gambia — personal cheque 174.6 × 73 mm", widthMm:174.6, heightMm:73, measurementKind:"FIXED", clearBandBottomMm:16, currencyCodes:["GMD"], dateFormat:"DD/MM/YYYY", source:SOURCES.GM }),
  make({ id:"GM_LARGE_COMPUTER_210X99", countryCode:"GM", displayName:"The Gambia — large computer-infill cheque 210 × 99 mm", widthMm:210, heightMm:99, measurementKind:"FIXED", clearBandBottomMm:16, currencyCodes:["GMD"], dateFormat:"DD/MM/YYYY", source:SOURCES.GM }),
  make({ id:"GM_LARGE_MANUAL_174.6X99", countryCode:"GM", displayName:"The Gambia — large manual-infill cheque 174.6 × 99 mm", widthMm:174.6, heightMm:99, measurementKind:"FIXED", clearBandBottomMm:16, currencyCodes:["GMD"], dateFormat:"DD/MM/YYYY", source:SOURCES.GM }),
  make({ id:"BD_BACPS_7.5X3.5", countryCode:"BD", displayName:"Bangladesh BACPS — 7.5 × 3.5 in", widthMm:190.5, heightMm:88.9, measurementKind:"FIXED", clearBandBottomMm:15.875, currencyCodes:["BDT"], dateFormat:"DD/MM/YYYY", source:SOURCES.BD }),
  make({ id:"LK_CITS_7X3.5", countryCode:"LK", displayName:"Sri Lanka CITS — 7 × 3.5 in", widthMm:177.8, heightMm:88.9, measurementKind:"FIXED", clearBandBottomMm:15.875, currencyCodes:["LKR"], dateFormat:"DD/MM/YYYY", source:SOURCES.LK }),
  make({ id:"JM_MIN_6X2.75", countryCode:"JM", displayName:"Jamaica — minimum cheque 6 × 2.75 in", widthMm:152.4, heightMm:69.85, measurementKind:"MINIMUM", clearBandBottomMm:15.875, currencyCodes:["JMD","USD"], dateFormat:"DD/MM/YYYY", source:SOURCES.JM }),
  make({ id:"JM_POCKET_6.25X2.75", countryCode:"JM", displayName:"Jamaica — pocket cheque 6.25 × 2.75 in", widthMm:158.75, heightMm:69.85, measurementKind:"FIXED", clearBandBottomMm:15.875, currencyCodes:["JMD","USD"], dateFormat:"DD/MM/YYYY", source:SOURCES.JM }),
  make({ id:"JM_LARGE_7.375X3.25", countryCode:"JM", displayName:"Jamaica — large cheque 7.375 × 3.25 in", widthMm:187.325, heightMm:82.55, measurementKind:"FIXED", clearBandBottomMm:15.875, currencyCodes:["JMD","USD"], dateFormat:"DD/MM/YYYY", source:SOURCES.JM }),
  make({ id:"JM_MAX_8.5X3.66", countryCode:"JM", displayName:"Jamaica — maximum cheque 8.5 × 3.66 in", widthMm:215.9, heightMm:93.1, measurementKind:"MAXIMUM", clearBandBottomMm:15.875, currencyCodes:["JMD","USD"], dateFormat:"DD/MM/YYYY", source:SOURCES.JM }),
  make({ id:"TT_CPA006_8.5X3.5", countryCode:"TT", displayName:"Trinidad and Tobago — CPA 006 business cheque 8.5 × 3.5 in", widthMm:215.9, heightMm:88.9, measurementKind:"FIXED", clearBandBottomMm:15.875, currencyCodes:["TTD"], dateFormat:"DD/MM/YYYY", source:SOURCES.TT }),
  make({ id:"BH_STANDARD_7X3.5", countryCode:"BH", displayName:"Bahrain — standard cheque 7 × 3.5 in", widthMm:177.799, heightMm:88.899, measurementKind:"FIXED", clearBandBottomMm:15.875, currencyCodes:["BHD"], dateFormat:"DD/MM/YYYY", source:SOURCES.BH }),
  make({ id:"OM_MIN_7X2.75", countryCode:"OM", displayName:"Oman — minimum cheque 7 × 2.75 in", widthMm:177.8, heightMm:69.85, measurementKind:"MINIMUM", clearBandBottomMm:15.875, currencyCodes:["OMR"], dateFormat:"DD/MM/YYYY", source:SOURCES.OM }),
  make({ id:"OM_MAX_8.75X3.667", countryCode:"OM", displayName:"Oman — maximum cheque 8.75 × 3⅔ in", widthMm:222.25, heightMm:93.133, measurementKind:"MAXIMUM", clearBandBottomMm:15.875, currencyCodes:["OMR"], dateFormat:"DD/MM/YYYY", source:SOURCES.OM }),
]);

const byId = new Map(GLOBAL_STOCK_PROFILES.map((item) => [item.id, item]));
export function stockProfileById(id: string): GlobalStockProfile | undefined { return byId.get(id); }
export function stockProfilesForCountry(countryCode: string): readonly GlobalStockProfile[] {
  const normalized = countryCode.trim().toUpperCase();
  return GLOBAL_STOCK_PROFILES.filter((item) => item.countryCode === normalized);
}
export function supportedChequeCountries(): readonly string[] {
  return Object.freeze([...new Set(GLOBAL_STOCK_PROFILES.map((item) => item.countryCode))]);
}
export function hasMeasuredStockPreset(countryCode: string): boolean { return stockProfilesForCountry(countryCode).length > 0; }
export function stockProfilesReadyForLiveOverprint(): readonly GlobalStockProfile[] { return GLOBAL_STOCK_PROFILES.filter((item) => item.availability === "LIVE_ENGINE"); }
export function stockProfileRequiresGuidedCalibration(id: string): boolean { return stockProfileById(id)?.availability === "LIVE_AFTER_GUIDED_CALIBRATION"; }
export function millimetresToPoints(value: number): number {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError("Millimetres must be positive.");
  return value * 72 / 25.4;
}
export function validateGlobalStockCatalog(): readonly string[] {
  const failures: string[] = []; const ids = new Set<string>();
  for (const item of GLOBAL_STOCK_PROFILES) {
    if (ids.has(item.id)) failures.push(`duplicate:${item.id}`); ids.add(item.id);
    if (!/^[A-Z]{2}$/.test(item.countryCode)) failures.push(`country:${item.id}`);
    if (!(item.widthMm > 0 && item.heightMm > 0)) failures.push(`dimensions:${item.id}`);
    if (!(item.clearBandBottomMm > 0 && item.clearBandBottomMm < item.heightMm)) failures.push(`clear-band:${item.id}`);
    if (item.currencyCodes.length === 0 || item.currencyCodes.some((currency) => !/^[A-Z]{3}$/.test(currency))) failures.push(`currency:${item.id}`);
    if (!item.source.url.startsWith("https://")) failures.push(`source:${item.id}`);
    const safeBottom = item.heightMm - item.clearBandBottomMm;
    for (const [field, box] of Object.entries(item.fields)) {
      if (!(box.x >= 0 && box.y >= 0 && box.width > 0 && box.height > 0 && box.x + box.width <= item.widthMm + 0.001 && box.y + box.height <= safeBottom + 0.001)) failures.push(`field:${item.id}:${field}`);
    }
  }
  return Object.freeze(failures);
}
