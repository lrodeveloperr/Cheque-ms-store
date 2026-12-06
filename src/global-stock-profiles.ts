/**
 * Publicly verifiable cheque-stock measurements used by the international
 * setup flow. These records describe physical stock only. They are not a
 * claim that WorksBien, a printer, or a user's bank has certified a cheque.
 * Users must select preprinted bank-approved stock and complete calibration.
 */

export type StockMeasurementKind = "FIXED" | "MINIMUM" | "MAXIMUM";
export type StockPresetReadiness =
  | "MEASURED_OVERPRINT_PRESET"
  | "DIMENSIONS_ONLY_REQUIRES_FIELD_CALIBRATION";

export type GlobalStockAvailability =
  | "LIVE_NORTH_AMERICAN_ENGINE"
  | "GUIDED_CALIBRATION_REQUIRED";

export interface StockMeasurementSource {
  readonly authority: string;
  readonly title: string;
  readonly url: string;
  readonly verifiedOn: string;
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
  readonly clearBandBottomMm?: number;
  readonly currencyCodes: readonly string[];
  readonly source: StockMeasurementSource;
  readonly customerNotice: string;
}

const source = (
  authority: string,
  title: string,
  url: string,
  verifiedOn = "2026-12-06",
): StockMeasurementSource => Object.freeze({ authority, title, url, verifiedOn });

const PUBLIC_SOURCES = Object.freeze({
  unitedStates: source(
    "Federal Reserve Financial Services / ANSI ASC X9",
    "Federal Reserve check processing technical information and ANSI X9 standards",
    "https://www.frbservices.org/financial-services/check-services/check-services-setup/electronic-check-technical-information/",
  ),
  canada: source(
    "Payments Canada",
    "Standard 006 — Standards and Specifications for Imageable MICR-Encoded Payment Items",
    "https://www.payments.ca/payment-resources/support-guides/business-guides/issuing-or-receiving-cheques",
  ),
  australia: source(
    "Australian Payments Network",
    "Design Specifications for Cheques and Deposit Forms, version 11.5.5",
    "https://auspaynet.com.au/sites/default/files/2017-10/Design%20Specifications%20for%20cheques%20and%20deposit%20forms.pdf",
  ),
  india: source(
    "Reserve Bank of India",
    "Mechanised Cheque Processing System — General Guidelines",
    "https://www.rbi.org.in/Scripts/PublicationsView.aspx?id=1862",
  ),
  ghana: source(
    "Bank of Ghana",
    "Cheque Printer Accreditation Standard, Schedules Five to Seven",
    "https://www.bog.gov.gh/wp-content/uploads/2021/11/Cheque-Printer-Accreditation-Standard.pdf",
  ),
  kenya: source(
    "Central Bank of Kenya / Kenya Bankers Association",
    "Cheque Truncation System customer guide",
    "https://www.centralbank.go.ke/images/docs/NPS/CTS%20FAQs-revised.pdf",
  ),
  gambia: source(
    "Central Bank of The Gambia",
    "Cheque Standard and Cheque Printer Accreditation Scheme",
    "https://www.cbg.gm/downloads-file/5861c32a-06e9-11ea-876c-02e599c15748",
  ),
});

const notice =
  "Use only preprinted stock approved by the account-holding bank. Print a non-negotiable sample, calibrate at 100% / Actual Size, and ask the bank to review a specimen where required.";

/**
 * The North-American entries are the only launch presets whose field geometry
 * is already locked by the existing renderer. The other entries intentionally
 * expose dimensions first and require field-by-field calibration before live
 * printing is enabled.
 */
export const GLOBAL_STOCK_PROFILES: readonly GlobalStockProfile[] = Object.freeze([
  {
    id: "US_BUSINESS_8.5X3.5",
    countryCode: "US",
    displayName: "US business check — 8.5 × 3.5 in",
    widthMm: 215.9,
    heightMm: 88.9,
    measurementKind: "FIXED",
    readiness: "MEASURED_OVERPRINT_PRESET",
    availability: "LIVE_NORTH_AMERICAN_ENGINE",
    clearBandBottomMm: 15.875,
    currencyCodes: ["USD"],
    source: PUBLIC_SOURCES.unitedStates,
    customerNotice: notice,
  },
  {
    id: "CA_BUSINESS_8.5X3.5",
    countryCode: "CA",
    displayName: "Canadian business cheque — 8.5 × 3.5 in",
    widthMm: 215.9,
    heightMm: 88.9,
    measurementKind: "FIXED",
    readiness: "MEASURED_OVERPRINT_PRESET",
    availability: "LIVE_NORTH_AMERICAN_ENGINE",
    clearBandBottomMm: 15.875,
    currencyCodes: ["CAD", "USD"],
    source: PUBLIC_SOURCES.canada,
    customerNotice: notice,
  },
  {
    id: "AU_CHEQUE_MIN_159X64",
    countryCode: "AU",
    displayName: "Australian cheque — minimum 159 × 64 mm",
    widthMm: 159,
    heightMm: 64,
    measurementKind: "MINIMUM",
    readiness: "DIMENSIONS_ONLY_REQUIRES_FIELD_CALIBRATION",
    availability: "GUIDED_CALIBRATION_REQUIRED",
    clearBandBottomMm: 16,
    currencyCodes: ["AUD"],
    source: PUBLIC_SOURCES.australia,
    customerNotice: notice,
  },
  {
    id: "AU_CHEQUE_MAX_210X93",
    countryCode: "AU",
    displayName: "Australian cheque — maximum 210 × 93 mm",
    widthMm: 210,
    heightMm: 93,
    measurementKind: "MAXIMUM",
    readiness: "DIMENSIONS_ONLY_REQUIRES_FIELD_CALIBRATION",
    availability: "GUIDED_CALIBRATION_REQUIRED",
    clearBandBottomMm: 16,
    currencyCodes: ["AUD"],
    source: PUBLIC_SOURCES.australia,
    customerNotice: notice,
  },
  {
    id: "IN_STANDARD_8X3.667",
    countryCode: "IN",
    displayName: "India standard cheque — 8 × 3⅔ in",
    widthMm: 203.2,
    heightMm: 93.133,
    measurementKind: "FIXED",
    readiness: "DIMENSIONS_ONLY_REQUIRES_FIELD_CALIBRATION",
    availability: "GUIDED_CALIBRATION_REQUIRED",
    clearBandBottomMm: 15.875,
    currencyCodes: ["INR"],
    source: PUBLIC_SOURCES.india,
    customerNotice: notice,
  },
  {
    id: "GH_PERSONAL_179X73",
    countryCode: "GH",
    displayName: "Ghana personal cheque — 179 × 73 mm",
    widthMm: 179,
    heightMm: 73,
    measurementKind: "FIXED",
    readiness: "DIMENSIONS_ONLY_REQUIRES_FIELD_CALIBRATION",
    availability: "GUIDED_CALIBRATION_REQUIRED",
    clearBandBottomMm: 16,
    currencyCodes: ["GHS"],
    source: PUBLIC_SOURCES.ghana,
    customerNotice: notice,
  },
  {
    id: "GH_CORPORATE_210X102",
    countryCode: "GH",
    displayName: "Ghana corporate cheque — 210 × 102 mm",
    widthMm: 210,
    heightMm: 102,
    measurementKind: "FIXED",
    readiness: "DIMENSIONS_ONLY_REQUIRES_FIELD_CALIBRATION",
    availability: "GUIDED_CALIBRATION_REQUIRED",
    clearBandBottomMm: 16,
    currencyCodes: ["GHS"],
    source: PUBLIC_SOURCES.ghana,
    customerNotice: notice,
  },
  {
    id: "KE_CTS_CORPORATE_7X4",
    countryCode: "KE",
    displayName: "Kenya CTS corporate cheque — 7 × 4 in",
    widthMm: 177.8,
    heightMm: 101.6,
    measurementKind: "FIXED",
    readiness: "DIMENSIONS_ONLY_REQUIRES_FIELD_CALIBRATION",
    availability: "GUIDED_CALIBRATION_REQUIRED",
    currencyCodes: ["KES", "GBP", "USD", "EUR"],
    source: PUBLIC_SOURCES.kenya,
    customerNotice: notice,
  },
  {
    id: "GM_PERSONAL_174.6X73",
    countryCode: "GM",
    displayName: "The Gambia personal cheque — 174.6 × 73 mm",
    widthMm: 174.6,
    heightMm: 73,
    measurementKind: "FIXED",
    readiness: "DIMENSIONS_ONLY_REQUIRES_FIELD_CALIBRATION",
    availability: "GUIDED_CALIBRATION_REQUIRED",
    currencyCodes: ["GMD"],
    source: PUBLIC_SOURCES.gambia,
    customerNotice: notice,
  },
  {
    id: "GM_LARGE_COMPUTER_210X99",
    countryCode: "GM",
    displayName: "The Gambia large computer-infill cheque — 210 × 99 mm",
    widthMm: 210,
    heightMm: 99,
    measurementKind: "FIXED",
    readiness: "DIMENSIONS_ONLY_REQUIRES_FIELD_CALIBRATION",
    availability: "GUIDED_CALIBRATION_REQUIRED",
    currencyCodes: ["GMD"],
    source: PUBLIC_SOURCES.gambia,
    customerNotice: notice,
  },
  {
    id: "GM_LARGE_MANUAL_174.6X99",
    countryCode: "GM",
    displayName: "The Gambia large manual-infill cheque — 174.6 × 99 mm",
    widthMm: 174.6,
    heightMm: 99,
    measurementKind: "FIXED",
    readiness: "DIMENSIONS_ONLY_REQUIRES_FIELD_CALIBRATION",
    availability: "GUIDED_CALIBRATION_REQUIRED",
    currencyCodes: ["GMD"],
    source: PUBLIC_SOURCES.gambia,
    customerNotice: notice,
  },
]);

const byId = new Map(GLOBAL_STOCK_PROFILES.map((profile) => [profile.id, profile]));

export function stockProfileById(id: string): GlobalStockProfile | undefined {
  return byId.get(id);
}

export function stockProfilesForCountry(countryCode: string): readonly GlobalStockProfile[] {
  const normalized = countryCode.trim().toUpperCase();
  return GLOBAL_STOCK_PROFILES.filter((profile) => profile.countryCode === normalized);
}

export function hasMeasuredStockPreset(countryCode: string): boolean {
  return stockProfilesForCountry(countryCode).length > 0;
}

export function stockProfilesReadyForLiveOverprint(): readonly GlobalStockProfile[] {
  return GLOBAL_STOCK_PROFILES.filter(
    (profile) => profile.availability === "LIVE_NORTH_AMERICAN_ENGINE",
  );
}

export function stockProfileRequiresGuidedCalibration(id: string): boolean {
  return stockProfileById(id)?.availability === "GUIDED_CALIBRATION_REQUIRED";
}

export function millimetresToPoints(value: number): number {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError("Millimetres must be positive.");
  return value * 72 / 25.4;
}

export function validateGlobalStockCatalog(): readonly string[] {
  const failures: string[] = [];
  const ids = new Set<string>();
  for (const profile of GLOBAL_STOCK_PROFILES) {
    if (ids.has(profile.id)) failures.push(`duplicate:${profile.id}`);
    ids.add(profile.id);
    if (!/^[A-Z]{2}$/.test(profile.countryCode)) failures.push(`country:${profile.id}`);
    if (!(profile.widthMm > 0 && profile.heightMm > 0)) failures.push(`dimensions:${profile.id}`);
    if (profile.readiness === "MEASURED_OVERPRINT_PRESET" && profile.availability !== "LIVE_NORTH_AMERICAN_ENGINE") failures.push(`availability:${profile.id}`);
    if (profile.readiness === "DIMENSIONS_ONLY_REQUIRES_FIELD_CALIBRATION" && profile.availability !== "GUIDED_CALIBRATION_REQUIRED") failures.push(`availability:${profile.id}`);
    if (profile.clearBandBottomMm !== undefined && !(profile.clearBandBottomMm > 0 && profile.clearBandBottomMm < profile.heightMm)) failures.push(`clear-band:${profile.id}`);
    if (profile.currencyCodes.length === 0 || profile.currencyCodes.some((currency) => !/^[A-Z]{3}$/.test(currency))) failures.push(`currency:${profile.id}`);
    if (!profile.source.url.startsWith("https://")) failures.push(`source:${profile.id}`);
  }
  return Object.freeze(failures);
}
