import productionPartnerCenterConfig from "./partner-center.production.json" with { type: "json" };

export interface PartnerCenterIdentity {
  packageIdentityName: string;
  packageFamilyName: string;
  publisherSubject: string;
  appStoreId: string;
  lifetimeAddOnStoreId: string;
}

export interface PartnerCenterReleaseConfig extends PartnerCenterIdentity {
  publisherDisplayName: string;
}

export const PRODUCTION_PARTNER_CENTER_CONFIG = Object.freeze({
  packageIdentityName: productionPartnerCenterConfig.packageIdentityName,
  packageFamilyName: productionPartnerCenterConfig.packageFamilyName,
  publisherSubject: productionPartnerCenterConfig.publisherSubject,
  publisherDisplayName: productionPartnerCenterConfig.publisherDisplayName,
  appStoreId: productionPartnerCenterConfig.appStoreId,
  lifetimeAddOnStoreId: productionPartnerCenterConfig.lifetimeAddOnStoreId,
}) satisfies Readonly<PartnerCenterReleaseConfig>;

export const STORE_PRODUCT = Object.freeze({
  storeTitle: "Check Printer & Check Writer",
  localizedStoreTitles: Object.freeze({
    "en-US": "Check Printer & Check Writer",
    "en-CA": "Cheque Printer & Cheque Writer",
    "en-GB": "Cheque Printer & Cheque Writer",
    "en-AU": "Cheque Printer & Cheque Writer",
    "en-NZ": "Cheque Printer & Cheque Writer",
    "en-IN": "Cheque Printer & Cheque Writer",
    "en-ZA": "Cheque Printer & Cheque Writer",
    "en-IE": "Cheque Printer & Cheque Writer",
    "en-SG": "Cheque Printer & Cheque Writer",
    "fr-CA": "Impression et rédaction de chèques",
    "af-ZA": "Tjekdrukker en Tjekskrywer",
    "ar-SA": "طباعة وكتابة الشيكات",
    "bn-BD": "চেক প্রিন্টার ও চেক রাইটার",
    "bg-BG": "Печат и попълване на чекове",
    "ca-ES": "Impressió i emplenament de xecs",
    "zh-Hans-CN": "支票打印与填写",
    "zh-Hant-TW": "支票列印與填寫",
    "hr-HR": "Ispis i ispunjavanje čekova",
    "cs-CZ": "Tisk a vyplňování šeků",
    "da-DK": "Checkprinter og checkskriver",
    "nl-NL": "Cheques afdrukken en invullen",
    "fil-PH": "Check Printer at Check Writer",
    "fi-FI": "Sekkitulostin ja sekkien kirjoitus",
    "de-DE": "Scheckdrucker und Scheckverwaltung",
    "el-GR": "Εκτύπωση και συμπλήρωση επιταγών",
    "he-IL": "הדפסה וכתיבת המחאות",
    "hi-IN": "चेक प्रिंटर और चेक राइटर",
    "hu-HU": "Csekknyomtató és csekkíró",
    "id-ID": "Pencetak dan Penulis Cek",
    "it-IT": "Stampa e compilazione assegni",
    "ja-JP": "小切手印刷・作成",
    "ko-KR": "수표 인쇄 및 작성",
    "ms-MY": "Pencetak dan Penulis Cek",
    "nb-NO": "Sjekkutskrift og sjekkskriver",
    "fa-IR": "چاپ و نگارش چک",
    "pl-PL": "Drukowanie i wypisywanie czeków",
    "pt-BR": "Impressão e preenchimento de cheques",
    "ro-RO": "Imprimare și completare cecuri",
    "ru-RU": "Печать и заполнение чеков",
    "sk-SK": "Tlač a vypĺňanie šekov",
    "es-MX": "Impresión y llenado de cheques",
    "sv-SE": "Checkutskrift och checkskrivare",
    "ta-IN": "காசோலை அச்சிடுதல் மற்றும் எழுதுதல்",
    "th-TH": "พิมพ์และเขียนเช็ค",
    "tr-TR": "Çek yazdırma ve düzenleme",
    "uk-UA": "Друк і заповнення чеків",
    "ur-PK": "چیک پرنٹر اور چیک رائٹر",
    "vi-VN": "In và viết séc",
  }),
  packageDisplayName: "Check Printer & Check Writer",
  publisherDisplayName: "WorksBien Studios Inc.",
  packageIdentityNamePlaceholder: "WorksBienStudios.CheckPrinterCheckWriter",
  /** Existing purchasers keep this non-expiring entitlement. It is not the new-user offer. */
  lifetimeAddOn: Object.freeze({
    inAppOfferToken: "lifetime_unlock",
    storeId: PRODUCTION_PARTNER_CENTER_CONFIG.lifetimeAddOnStoreId,
    productKind: "DURABLE" as const,
    duration: "NEVER_EXPIRES" as const,
  }),
  chequeOutput: Object.freeze({
    inAppOfferToken: "cheque_output",
    productKind: "CONSUMABLE" as const,
    unitsPerPurchase: 1 as const,
    targetCatalogPrices: Object.freeze({
      US: Object.freeze({ currency: "USD" as const, minorUnits: 299 }),
    }),
  }),
});

export const FREE_LIVE_CHEQUE_LIMIT = 0 as const;
export const OFFLINE_LICENSE_GRACE_DAYS = 30 as const;
export const PRICE_DISCLOSURE_MAX_AGE_DAYS = 30 as const;

export type LaunchHostLocale = "en-US" | "en-CA" | "fr-CA";

export const LAUNCH_HOST_LOCALES = Object.freeze([
  "en-US",
  "en-CA",
  "fr-CA",
] as const satisfies readonly LaunchHostLocale[]);

export const DEFERRED_HOST_LOCALES = Object.freeze(["es-US"] as const);

const STORE_ID_PATTERN = /^[A-Z0-9]{12}$/i;

export interface StoreIdentityEnvironment {
  [name: string]: string | undefined;
  WORKSBIEN_PACKAGE_IDENTITY_NAME?: string;
  WORKSBIEN_PACKAGE_FAMILY_NAME?: string;
  WORKSBIEN_PUBLISHER_SUBJECT?: string;
  WORKSBIEN_APP_STORE_ID?: string;
  WORKSBIEN_LIFETIME_STORE_ID?: string;
  WORKSBIEN_STORE_ASSOCIATED?: string;
}

function present(value: string): boolean {
  return value.trim().length > 0;
}

/**
 * Partner Center is authoritative for package and Store IDs. The placeholder is
 * useful for project scaffolding but is deliberately rejected for production.
 */
export function validatePartnerCenterIdentity(
  identity: PartnerCenterIdentity,
): string[] {
  const failures: string[] = [];
  if (!present(identity.packageIdentityName)) failures.push("packageIdentityName");
  if (
    identity.packageIdentityName === STORE_PRODUCT.packageIdentityNamePlaceholder
  ) {
    failures.push("packageIdentityName.partnerCenterValueRequired");
  }
  if (!present(identity.packageFamilyName)) failures.push("packageFamilyName");
  if (!present(identity.publisherSubject)) failures.push("publisherSubject");
  if (!STORE_ID_PATTERN.test(identity.appStoreId)) failures.push("appStoreId");
  if (!STORE_ID_PATTERN.test(identity.lifetimeAddOnStoreId)) {
    failures.push("lifetimeAddOnStoreId");
  }
  if (identity.appStoreId === identity.lifetimeAddOnStoreId) {
    failures.push("lifetimeAddOnStoreId.mustDifferFromApp");
  }
  return failures;
}

/**
 * A Store-installed package always uses the immutable Partner Center identity
 * compiled into the release. Environment overrides remain available only for
 * unpackaged development and adapter testing.
 */
export function resolvePartnerCenterIdentity(
  windowsStore: boolean,
  environment: StoreIdentityEnvironment,
): PartnerCenterIdentity {
  if (windowsStore) return PRODUCTION_PARTNER_CENTER_CONFIG;
  return {
    packageIdentityName: environment.WORKSBIEN_PACKAGE_IDENTITY_NAME
      ?? STORE_PRODUCT.packageIdentityNamePlaceholder,
    packageFamilyName: environment.WORKSBIEN_PACKAGE_FAMILY_NAME
      ?? "not-store-associated",
    publisherSubject: environment.WORKSBIEN_PUBLISHER_SUBJECT
      ?? "not-store-associated",
    appStoreId: environment.WORKSBIEN_APP_STORE_ID ?? "000000000000",
    lifetimeAddOnStoreId: environment.WORKSBIEN_LIFETIME_STORE_ID
      ?? "000000000001",
  };
}

export function storeAssociationEnabled(
  windowsStore: boolean,
  identity: PartnerCenterIdentity,
  environment: StoreIdentityEnvironment,
): boolean {
  const requested = windowsStore || environment.WORKSBIEN_STORE_ASSOCIATED === "1";
  return requested && validatePartnerCenterIdentity(identity).length === 0;
}

