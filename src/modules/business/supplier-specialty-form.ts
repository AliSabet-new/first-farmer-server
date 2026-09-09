/**
 * Level-2 specialty upgrade form — blueprint for Stage-2 UI + Zod validation.
 *
 * Trust summary returns `specialtyForm` so the client can render steps without
 * hardcoding role fields. Field set follows the Stage-2 product UX doc.
 */
import { z } from "zod";

import { parseJsonArray } from "@/common";
import {
  EQUIPMENT_SUPPLIER_ROLES,
  INPUTS_SUPPLIER_ROLES,
  PRODUCT_SUPPLIER_ROLES,
  type BusinessKind,
} from "@/config/schema/enums";

export type SupplierRole =
  | (typeof PRODUCT_SUPPLIER_ROLES)[number]
  | (typeof INPUTS_SUPPLIER_ROLES)[number]
  | (typeof EQUIPMENT_SUPPLIER_ROLES)[number];

const EQUIPMENT_ROLE_SET = new Set<string>(EQUIPMENT_SUPPLIER_ROLES);
const INPUTS_ROLE_SET = new Set<string>(INPUTS_SUPPLIER_ROLES);

const ALLOWED_ROLES = new Set<string>([
  ...PRODUCT_SUPPLIER_ROLES,
  ...INPUTS_SUPPLIER_ROLES,
  ...EQUIPMENT_SUPPLIER_ROLES,
]);

/** PACKHOUSE is a legacy alias of SORTING — never expose the English code. */
const ROLE_ALIASES: Record<string, string> = {
  PACKHOUSE: "SORTING",
};

export const normalizeSupplierRole = (role: string): string => ROLE_ALIASES[role] ?? role;

export const parseSupplierRoles = (
  value: unknown,
  kind?: BusinessKind | "SERVICE",
): SupplierRole[] => {
  if (kind === "SERVICE") return [];

  const allowed =
    kind === "EQUIPMENT"
      ? EQUIPMENT_ROLE_SET
      : kind === "INPUTS"
        ? INPUTS_ROLE_SET
        : kind === "PRODUCT"
          ? new Set<string>(PRODUCT_SUPPLIER_ROLES)
          : ALLOWED_ROLES;

  const seen = new Set<string>();
  const roles: SupplierRole[] = [];
  for (const item of parseJsonArray<unknown>(value)) {
    if (typeof item !== "string") continue;
    const normalized = normalizeSupplierRole(item);
    if (!allowed.has(normalized) || seen.has(normalized)) continue;
    seen.add(normalized);
    roles.push(normalized as SupplierRole);
  }
  return roles;
};

export type SpecialtyFieldOption = { value: string; label: string };

export type SpecialtyFieldDef = {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "tags" | "select" | "multi_select";
  required?: boolean;
  helperText?: string;
  placeholder?: string;
  maxLength?: number;
  min?: number;
  max?: number;
  unit?: string;
  options?: SpecialtyFieldOption[];
};

export type SpecialtyStepKind =
  | "intro"
  | "shared"
  | "role"
  | "identity"
  | "media"
  | "documents"
  | "review";

export type SpecialtyStep = {
  id: string;
  kind: SpecialtyStepKind;
  title: string;
  description: string;
  /** Role key when kind === "role" */
  role?: SupplierRole;
  fields: SpecialtyFieldDef[];
  /** Upload hints for media/documents steps */
  uploads?: {
    gallery?: { maxCount: number; accept: string; label: string; helperText: string };
    logo?: { maxCount: number; accept: string; label: string; helperText: string };
    cover?: { maxCount: number; accept: string; label: string; helperText: string };
    video?: {
      label: string;
      helperText: string;
      channel: "general";
      initPath: string;
      fieldName: "videoPublicId";
    };
    documents?: {
      maxCount: number;
      accept: string;
      label: string;
      helperText: string;
      fieldName: "documents";
      kindsFieldName: "documentKinds";
      suggestedKinds: SpecialtyFieldOption[];
    };
  };
};

export const ROLE_SPECIALTY_LABELS: Record<string, string> = {
  FARMER: "کشاورز / تولیدکننده",
  TRADER: "تاجر",
  WHOLESALE: "عمده‌فروش",
  TRADING_COMPANY: "شرکت بازرگانی",
  DISTRIBUTOR: "تأمین‌کننده / توزیع‌کننده",
  BROKER: "واسط تجاری",
  EXPORTER: "صادرکننده",
  IMPORTER: "واردکننده",
  COLD_STORAGE: "سردخانه",
  SORTING: "سورتینگ و بسته‌بندی",
  PACKHOUSE: "سورتینگ و بسته‌بندی",
  MARKET_STALL: "میدان‌دار",
  PROCESSING_PLANT: "کارخانه فرآوری",
  LABORATORY: "آزمایشگاه",
  MANUFACTURER: "تولیدکننده",
  WHOLESALER: "عمده‌فروش",
  RETAILER: "خرده‌فروش",
  AGENT: "نماینده",
  COOPERATIVE: "تعاونی کشاورزی",
  INSTALLER: "نصب و راه‌اندازی",
  RENTAL_PROVIDER: "اجاره‌دهنده",
  MAINTENANCE: "تعمیر و نگهداری",
  OTHER: "سایر",
};

const YES_NO: SpecialtyFieldOption[] = [
  { value: "بله", label: "بله" },
  { value: "خیر", label: "خیر" },
];

const SEASON_OPTIONS: SpecialtyFieldOption[] = [
  { value: "بهار", label: "بهار" },
  { value: "تابستان", label: "تابستان" },
  { value: "پاییز", label: "پاییز" },
  { value: "زمستان", label: "زمستان" },
];

const COLD_TYPE_OPTIONS: SpecialtyFieldOption[] = [
  { value: "زیرصفر", label: "زیرصفر" },
  { value: "بالای صفر", label: "بالای صفر" },
  { value: "ترکیبی", label: "ترکیبی" },
];

const EQUIPMENT_ROLE_SPECIALTY_FIELDS: Record<string, SpecialtyFieldDef[]> = {
  MANUFACTURER: [
    { key: "equipmentLines", label: "خطوط / انواع تولید", type: "tags", placeholder: "لوله پلی‌اتیلن، پمپ، ادوات…" },
    { key: "ownBrands", label: "برندهای تولیدی", type: "tags", placeholder: "نام برندها" },
    { key: "factoryCapacity", label: "ظرفیت تولید", type: "text", maxLength: 200, placeholder: "مثلاً ۵۰۰ متر لوله در روز" },
    { key: "plantLocation", label: "محل کارخانه / کارگاه", type: "text", maxLength: 200, placeholder: "شهر یا استان" },
    { key: "certifications", label: "استانداردها و گواهی‌ها", type: "text", maxLength: 300, placeholder: "ISO، استاندارد ملی…" },
    { key: "activityYears", label: "سابقه تولید", type: "number", min: 0, max: 80, unit: "سال" },
  ],
  IMPORTER: [
    { key: "sourceCountries", label: "کشورهای مبدأ", type: "tags", placeholder: "چین، ترکیه، آلمان…" },
    { key: "importedEquipment", label: "تجهیزات وارداتی", type: "tags", placeholder: "تراکتور، پمپ، قطعات…" },
    { key: "brands", label: "برندهای وارداتی", type: "tags", placeholder: "برندها" },
    { key: "importCapacity", label: "ظرفیت واردات", type: "text", maxLength: 200, placeholder: "مثلاً ۲۰ کانتینر در سال" },
    { key: "supplyCoverage", label: "محدوده تأمین در ایران", type: "text", maxLength: 300, placeholder: "استان‌ها یا سراسر کشور" },
    { key: "activityYears", label: "سابقه واردات", type: "number", min: 0, max: 80, unit: "سال" },
  ],
  DISTRIBUTOR: [
    { key: "equipmentTypes", label: "انواع تجهیزات تحت توزیع", type: "tags", placeholder: "آبیاری، ادوات، گلخانه…" },
    { key: "authorizedBrands", label: "برندهای مجاز / نمایندگی", type: "tags", placeholder: "برندها" },
    { key: "distributionCoverage", label: "محدوده توزیع", type: "text", maxLength: 300, placeholder: "مناطق تحت پوشش" },
    { key: "dealerNetwork", label: "شبکه نمایندگی / فروش", type: "text", maxLength: 300, placeholder: "تعداد یا توضیح شبکه" },
    { key: "minOrder", label: "حداقل سفارش", type: "text", maxLength: 120, placeholder: "مثلاً ۱۰ عدد یا یک پالت" },
    { key: "activityYears", label: "سابقه توزیع", type: "number", min: 0, max: 80, unit: "سال" },
  ],
  WHOLESALER: [
    { key: "equipmentTypes", label: "انواع تجهیزات عمده", type: "tags", placeholder: "لوله، اتصالات، قطعات…" },
    { key: "brands", label: "برندهای موجود", type: "tags", placeholder: "برندها" },
    { key: "minSaleQty", label: "حداقل مقدار فروش عمده", type: "text", maxLength: 120, placeholder: "مثلاً ۵۰ متر یا ۱۰ دستگاه" },
    { key: "warehouseCapacity", label: "ظرفیت انبار", type: "text", maxLength: 200, placeholder: "مثلاً ۲۰۰۰ مترمربع" },
    { key: "creditSale", label: "امکان فروش اعتباری", type: "select", options: YES_NO },
    { key: "activityYears", label: "سابقه عمده‌فروشی", type: "number", min: 0, max: 80, unit: "سال" },
  ],
  RETAILER: [
    { key: "equipmentTypes", label: "تجهیزات فروشگاهی", type: "tags", placeholder: "ابزار دستی، قطعات، لوازم آبیاری…" },
    { key: "brands", label: "برندهای فروش", type: "tags", placeholder: "برندها" },
    { key: "storeCoverage", label: "محل فروش / شعبه", type: "text", maxLength: 300, placeholder: "آدرس یا شهر شعبه" },
    { key: "afterSalesSupport", label: "خدمات پس از فروش", type: "text", maxLength: 300, placeholder: "گارانتی، تعویض، مشاوره…" },
    { key: "workingHours", label: "ساعات کاری", type: "text", maxLength: 120, placeholder: "مثلاً ۸ تا ۱۸" },
    { key: "activityYears", label: "سابقه خرده‌فروشی", type: "number", min: 0, max: 80, unit: "سال" },
  ],
  AGENT: [
    { key: "representedBrands", label: "برندهای تحت نمایندگی", type: "tags", placeholder: "برندها" },
    { key: "agencyTerritory", label: "حوزه نمایندگی", type: "text", maxLength: 300, placeholder: "استان یا منطقه" },
    { key: "equipmentTypes", label: "تجهیزات تحت نمایندگی", type: "tags", placeholder: "انواع تجهیزات" },
    { key: "supportServices", label: "خدمات همراه نمایندگی", type: "text", maxLength: 300, placeholder: "نصب، آموزش، گارانتی…" },
    { key: "activityYears", label: "سابقه نمایندگی", type: "number", min: 0, max: 80, unit: "سال" },
  ],
  COOPERATIVE: [
    { key: "memberCount", label: "تعداد اعضا", type: "number", min: 0, max: 100000, unit: "نفر" },
    { key: "equipmentServices", label: "خدمات / تجهیزات تعاونی", type: "tags", placeholder: "اجاره ماشین، تأمین ادوات…" },
    { key: "coverageArea", label: "محدوده خدمت‌رسانی", type: "text", maxLength: 300, placeholder: "روستاها / شهرستان‌ها" },
    { key: "sharedFleetNotes", label: "توضیح ناوگان یا امکانات مشترک", type: "textarea", maxLength: 1500, placeholder: "ماشین‌آلات اشتراکی، انبار…" },
    { key: "activityYears", label: "سابقه تعاونی", type: "number", min: 0, max: 80, unit: "سال" },
  ],
  INSTALLER: [
    { key: "installationTypes", label: "انواع نصب و راه‌اندازی", type: "tags", placeholder: "آبیاری قطره‌ای، گلخانه، پمپ…" },
    { key: "brands", label: "برندهای تحت نصب", type: "tags", placeholder: "برندها" },
    { key: "installationCoverage", label: "محدوده اجرای پروژه", type: "text", maxLength: 300, placeholder: "استان‌ها یا سراسر کشور" },
    { key: "crewSize", label: "اندازه تیم اجرایی", type: "number", min: 0, max: 500, unit: "نفر" },
    { key: "projectCapacity", label: "ظرفیت پروژه‌ها", type: "text", maxLength: 200, placeholder: "مثلاً ۱۰ پروژه در ماه" },
    { key: "warrantyTerms", label: "شرایط گارانتی نصب", type: "text", maxLength: 300, placeholder: "مدت و شرایط" },
    { key: "activityYears", label: "سابقه نصب", type: "number", min: 0, max: 80, unit: "سال" },
  ],
  RENTAL_PROVIDER: [
    { key: "rentalEquipment", label: "تجهیزات قابل اجاره", type: "tags", placeholder: "تراکتور، سمپاش، کمباین…" },
    { key: "fleetSize", label: "تعداد دستگاه در ناوگان", type: "number", min: 0, max: 10000, unit: "دستگاه" },
    { key: "rentalCoverage", label: "محدوده اجاره", type: "text", maxLength: 300, placeholder: "شهرستان / استان" },
    { key: "operatorIncluded", label: "امکان اجاره با اپراتور", type: "select", options: YES_NO },
    { key: "rentalTerms", label: "شرایط و نرخ تقریبی", type: "text", maxLength: 300, placeholder: "روزانه / ساعتی / هکتاری" },
    { key: "activityYears", label: "سابقه اجاره", type: "number", min: 0, max: 80, unit: "سال" },
  ],
  MAINTENANCE: [
    { key: "repairSpecialties", label: "تخصص‌های تعمیر", type: "tags", placeholder: "موتور، هیدرولیک، برق، آبیاری…" },
    { key: "brandsServiced", label: "برندهای تحت سرویس", type: "tags", placeholder: "برندها" },
    { key: "serviceCoverage", label: "محدوده خدمات", type: "text", maxLength: 300, placeholder: "کارگاهی / سیار / استان‌ها" },
    { key: "workshopCapacity", label: "ظرفیت کارگاه", type: "text", maxLength: 200, placeholder: "مثلاً ۸ دستگاه همزمان" },
    { key: "mobileService", label: "خدمات سیار در مزرعه", type: "select", options: YES_NO },
    { key: "activityYears", label: "سابقه تعمیرات", type: "number", min: 0, max: 80, unit: "سال" },
  ],
  OTHER: [
    { key: "activityDescription", label: "شرح فعالیت تجهیزات", type: "textarea", maxLength: 2000, placeholder: "نوع فعالیت خود را توضیح دهید" },
    { key: "equipmentFocus", label: "حوزه تمرکز", type: "tags", placeholder: "آبیاری، ماشین‌آلات، قطعات…" },
    { key: "specialNotes", label: "توضیحات تکمیلی", type: "textarea", maxLength: 1500, placeholder: "نکات مهم برای خریداران" },
  ],
};

const SHARED_SPECIALTY_FIELDS_EQUIPMENT: SpecialtyFieldDef[] = [
  {
    key: "about",
    label: "معرفی کسب‌وکار",
    type: "textarea",
    maxLength: 3000,
    helperText: "اختیاری — در صورت خالی بودن از توضیحات پروفایل استفاده می‌شود.",
  },
  {
    key: "mainProducts",
    label: "تجهیزات و کالاهای اصلی",
    type: "tags",
    helperText: "اختیاری — مثلاً لوله پلی‌اتیلن، پمپ آبیاری، قطعات.",
  },
  {
    key: "yearsOfExperience",
    label: "سابقه فعالیت",
    type: "number",
    min: 0,
    max: 80,
    unit: "سال",
  },
  {
    key: "facilityNotes",
    label: "امکانات و زیرساخت",
    type: "textarea",
    maxLength: 2000,
    helperText: "انبار، کارگاه، ناوگان حمل، تیم نصب و سایر امکانات.",
  },
];

const DOCUMENT_KIND_OPTIONS_EQUIPMENT: SpecialtyFieldOption[] = [
  { value: "BUSINESS_LICENSE", label: "جواز کسب" },
  { value: "TRADE_LICENSE", label: "کارت بازرگانی" },
  { value: "OWNERSHIP_PROOF", label: "پروانه بهره‌برداری" },
  { value: "OTHER", label: "سایر مدارک" },
];

const INPUTS_ROLE_FIELDS: SpecialtyFieldDef[] = [
  { key: "productTypes", label: "انواع محصولات قابل عرضه", type: "tags", placeholder: "کود، بذر، سم…" },
  { key: "brands", label: "برندهای تحت فعالیت", type: "tags", placeholder: "برندها" },
  { key: "activityYears", label: "سابقه فعالیت در این حوزه", type: "number", min: 0, max: 80, unit: "سال" },
  { key: "supplyCoverage", label: "محدوده تأمین", type: "text", maxLength: 300, placeholder: "استان‌ها یا سراسر کشور" },
  { key: "approxCapacity", label: "ظرفیت تقریبی تأمین", type: "text", maxLength: 200, placeholder: "مثلاً ۵۰ تن در ماه" },
];

/** All specialty fields are optional — completing them boosts profile credibility. */
export const ROLE_SPECIALTY_FIELDS: Record<string, SpecialtyFieldDef[]> = {
  FARMER: [
    { key: "productionType", label: "نوع تولید", type: "text", maxLength: 200, placeholder: "مثلاً غلات، صیفی، گلخانه‌ای" },
    { key: "farmSizeHa", label: "سطح زیر کشت", type: "number", min: 0, max: 100000, unit: "هکتار" },
    { key: "productionCapacity", label: "ظرفیت تولید", type: "text", maxLength: 120, placeholder: "مثلاً ۲۰۰ تن در سال" },
    { key: "harvestSeasons", label: "فصل برداشت", type: "multi_select", options: SEASON_OPTIONS },
    { key: "contractProduction", label: "امکان تولید قراردادی", type: "select", options: YES_NO },
  ],
  TRADER: [
    { key: "minOrder", label: "حداقل مقدار سفارش", type: "text", maxLength: 120, placeholder: "مثلاً ۱ تن" },
    { key: "settlementMethod", label: "روش تسویه", type: "text", maxLength: 200, placeholder: "نقدی / چک / توافقی" },
    { key: "supplyCapacity", label: "ظرفیت تأمین", type: "text", maxLength: 120, placeholder: "مثلاً ۵۰ تن در ماه" },
    { key: "longTermContract", label: "امکان قرارداد بلندمدت", type: "select", options: YES_NO },
  ],
  WHOLESALE: [
    { key: "minSaleQty", label: "حداقل مقدار فروش", type: "text", maxLength: 120, placeholder: "مثلاً ۵ تن" },
    { key: "creditSale", label: "امکان فروش اعتباری", type: "select", options: YES_NO },
    { key: "cooperationTerms", label: "شرایط همکاری", type: "text", maxLength: 300, placeholder: "شرایط همکاری با خریداران" },
  ],
  TRADING_COMPANY: [
    { key: "companyRegistration", label: "شماره ثبت شرکت", type: "text", maxLength: 120, placeholder: "شماره ثبت" },
    { key: "commerceCard", label: "کارت بازرگانی", type: "text", maxLength: 200, placeholder: "شماره یا وضعیت کارت" },
    { key: "mainTradeLines", label: "خطوط اصلی بازرگانی", type: "text", maxLength: 300, placeholder: "مثلاً خشکبار، صیفی‌جات" },
  ],
  DISTRIBUTOR: [
    { key: "distributionCoverage", label: "محدوده توزیع", type: "text", maxLength: 300, placeholder: "مناطق تحت پوشش" },
    { key: "minOrder", label: "حداقل سفارش", type: "text", maxLength: 120, placeholder: "مثلاً ۱ تن" },
  ],
  BROKER: [
    { key: "brokerageArea", label: "حوزه واسطه‌گری", type: "text", maxLength: 300, placeholder: "محصولات و مناطق" },
    { key: "commissionTerms", label: "شرایط کارمزد", type: "text", maxLength: 200, placeholder: "درصد یا توافقی" },
    { key: "partnerNetwork", label: "شبکه طرف‌حساب‌ها", type: "text", maxLength: 300, placeholder: "توضیح کوتاه" },
  ],
  COLD_STORAGE: [
    { key: "coldCapacityTons", label: "ظرفیت نگهداری", type: "number", min: 0, max: 1_000_000, unit: "تن" },
    { key: "coldStorageType", label: "نوع سردخانه", type: "select", options: COLD_TYPE_OPTIONS },
    { key: "hallCount", label: "تعداد سالن", type: "number", min: 0, max: 500 },
    { key: "preCooling", label: "امکان پیش‌سرد", type: "select", options: YES_NO },
    { key: "loadingCapability", label: "امکان بارگیری", type: "select", options: YES_NO },
  ],
  SORTING: [
    { key: "sortingCapacity", label: "ظرفیت سورت", type: "text", maxLength: 120, placeholder: "مثلاً ۲۰ تن در روز" },
    { key: "sortingLines", label: "تعداد خطوط سورت", type: "number", min: 0, max: 100 },
    { key: "packagingServices", label: "خدمات بسته‌بندی", type: "text", maxLength: 300, placeholder: "انواع خدمات بسته‌بندی" },
    { key: "packagingType", label: "نوع بسته‌بندی", type: "text", maxLength: 200, placeholder: "کارتن، سبد، فله…" },
  ],
  MARKET_STALL: [
    { key: "marketName", label: "نام میدان", type: "text", maxLength: 200, placeholder: "مثلاً میدان میوه و تره‌بار" },
    { key: "stallNumber", label: "شماره غرفه", type: "text", maxLength: 80, placeholder: "مثلاً ۱۲" },
    { key: "workingHours", label: "ساعات فعالیت", type: "text", maxLength: 120, placeholder: "مثلاً ۵ تا ۱۴" },
  ],
  EXPORTER: [
    { key: "targetCountries", label: "کشورهای هدف", type: "tags", placeholder: "امارات، عراق، روسیه…" },
    { key: "exportCapacity", label: "ظرفیت صادرات", type: "text", maxLength: 120, placeholder: "مثلاً ۱۰۰ تن در ماه" },
    { key: "canContract", label: "امکان عقد قرارداد", type: "select", options: YES_NO },
    { key: "exportStandards", label: "استانداردهای صادراتی", type: "text", maxLength: 300, placeholder: "GlobalGAP و …" },
  ],
  IMPORTER: [
    { key: "sourceCountries", label: "کشورهای مبدأ", type: "tags", placeholder: "ترکیه، هند…" },
    { key: "importProducts", label: "محصولات وارداتی", type: "tags", placeholder: "میوه‌های استوایی…" },
    { key: "productTypes", label: "انواع محصولات قابل عرضه", type: "tags", placeholder: "کود، بذر، سم…" },
    { key: "brands", label: "برندهای تحت فعالیت", type: "tags", placeholder: "برندها" },
    { key: "supplyCoverage", label: "محدوده تأمین", type: "text", maxLength: 300, placeholder: "استان‌ها یا سراسر کشور" },
  ],
  PROCESSING_PLANT: [
    { key: "plantCapacity", label: "ظرفیت کارخانه", type: "text", maxLength: 120, placeholder: "مثلاً ۵۰ تن در روز" },
    { key: "productLines", label: "خطوط تولید", type: "text", maxLength: 300, placeholder: "محصولات فرآوری‌شده" },
    { key: "plantCertifications", label: "مجوزها و استانداردها", type: "text", maxLength: 300, placeholder: "مثلاً بهداشت، ISO" },
  ],
  LABORATORY: [
    { key: "labServices", label: "خدمات آزمایشگاه", type: "tags", placeholder: "آزمون‌ها و خدمات" },
    { key: "labAccreditation", label: "اعتبارنامه‌ها", type: "text", maxLength: 300, placeholder: "استانداردها و مجوزها" },
  ],
  MANUFACTURER: INPUTS_ROLE_FIELDS,
  WHOLESALER: INPUTS_ROLE_FIELDS,
  RETAILER: INPUTS_ROLE_FIELDS,
  AGENT: INPUTS_ROLE_FIELDS,
  COOPERATIVE: INPUTS_ROLE_FIELDS,
  INSTALLER: EQUIPMENT_ROLE_SPECIALTY_FIELDS.INSTALLER,
  RENTAL_PROVIDER: EQUIPMENT_ROLE_SPECIALTY_FIELDS.RENTAL_PROVIDER,
  MAINTENANCE: EQUIPMENT_ROLE_SPECIALTY_FIELDS.MAINTENANCE,
  OTHER: [
    { key: "activityDescription", label: "شرح فعالیت", type: "textarea", maxLength: 2000, placeholder: "نوع فعالیت خود را توضیح دهید" },
    { key: "specialNotes", label: "توضیحات تکمیلی", type: "textarea", maxLength: 1500, placeholder: "نکات مهم برای خریداران" },
  ],
};

/** Kept for backward-compatible prefill / public profile snippets. */
export const SHARED_SPECIALTY_FIELDS: SpecialtyFieldDef[] = [
  {
    key: "about",
    label: "معرفی کسب‌وکار",
    type: "textarea",
    maxLength: 3000,
    helperText: "اختیاری — در صورت خالی بودن از توضیحات پروفایل استفاده می‌شود.",
  },
  {
    key: "mainProducts",
    label: "محصولات اصلی",
    type: "tags",
    helperText: "اختیاری — در صورت خالی بودن از محصولات مرحله اول استفاده می‌شود.",
  },
  {
    key: "yearsOfExperience",
    label: "سابقه فعالیت",
    type: "number",
    min: 0,
    max: 80,
    unit: "سال",
  },
  {
    key: "facilityNotes",
    label: "امکانات و زیرساخت",
    type: "textarea",
    maxLength: 2000,
    helperText: "انبار، سردخانه، ناوگان حمل و سایر امکانات.",
  },
];

const DOCUMENT_KIND_OPTIONS: SpecialtyFieldOption[] = [
  { value: "BUSINESS_LICENSE", label: "جواز کسب" },
  { value: "TRADE_LICENSE", label: "کارت بازرگانی" },
  { value: "COLD_STORAGE_LICENSE", label: "مجوز سردخانه" },
  { value: "EXPORT_LICENSE", label: "مجوز صادرات" },
  { value: "HEALTH_CERT", label: "گواهی بهداشت" },
  { value: "OWNERSHIP_PROOF", label: "پروانه بهره‌برداری" },
  { value: "OTHER", label: "سایر مدارک" },
];

const tagsSchema = z.preprocess((value) => {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      /* fall through */
    }
    return trimmed
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return value ?? [];
}, z.array(z.string().trim().min(1).max(100)).max(20));

const optionalText = z
  .string()
  .trim()
  .max(2000)
  .optional()
  .or(z.literal(""))
  .transform((v) => (v ? v : undefined));
const optionalNumber = z.preprocess((value) => {
  if (value === "" || value == null) return undefined;
  return value;
}, z.coerce.number().optional());

const sharedSpecialtySchema = z.object({
  about: z.string().trim().max(3000).optional().default(""),
  mainProducts: tagsSchema.optional().default([]),
  facilityNotes: optionalText,
  yearsOfExperience: optionalNumber.pipe(z.number().int().nonnegative().max(80).optional()),
});

const inputsRoleSchema = z.object({
  productTypes: tagsSchema.optional(),
  brands: tagsSchema.optional(),
  activityYears: optionalNumber,
  supplyCoverage: optionalText,
  approxCapacity: optionalText,
});

const otherRoleSchema = z.object({
  activityDescription: optionalText,
  specialNotes: optionalText,
});

const equipmentRoleSchemas: Record<string, z.ZodTypeAny> = {
  MANUFACTURER: z.object({
    equipmentLines: tagsSchema.optional(),
    ownBrands: tagsSchema.optional(),
    factoryCapacity: optionalText,
    plantLocation: optionalText,
    certifications: optionalText,
    activityYears: optionalNumber,
  }),
  IMPORTER: z.object({
    sourceCountries: tagsSchema.optional(),
    importedEquipment: tagsSchema.optional(),
    brands: tagsSchema.optional(),
    importCapacity: optionalText,
    supplyCoverage: optionalText,
    activityYears: optionalNumber,
  }),
  DISTRIBUTOR: z.object({
    equipmentTypes: tagsSchema.optional(),
    authorizedBrands: tagsSchema.optional(),
    distributionCoverage: optionalText,
    dealerNetwork: optionalText,
    minOrder: optionalText,
    activityYears: optionalNumber,
  }),
  WHOLESALER: z.object({
    equipmentTypes: tagsSchema.optional(),
    brands: tagsSchema.optional(),
    minSaleQty: optionalText,
    warehouseCapacity: optionalText,
    creditSale: optionalText,
    activityYears: optionalNumber,
  }),
  RETAILER: z.object({
    equipmentTypes: tagsSchema.optional(),
    brands: tagsSchema.optional(),
    storeCoverage: optionalText,
    afterSalesSupport: optionalText,
    workingHours: optionalText,
    activityYears: optionalNumber,
  }),
  AGENT: z.object({
    representedBrands: tagsSchema.optional(),
    agencyTerritory: optionalText,
    equipmentTypes: tagsSchema.optional(),
    supportServices: optionalText,
    activityYears: optionalNumber,
  }),
  COOPERATIVE: z.object({
    memberCount: optionalNumber,
    equipmentServices: tagsSchema.optional(),
    coverageArea: optionalText,
    sharedFleetNotes: optionalText,
    activityYears: optionalNumber,
  }),
  INSTALLER: z.object({
    installationTypes: tagsSchema.optional(),
    brands: tagsSchema.optional(),
    installationCoverage: optionalText,
    crewSize: optionalNumber,
    projectCapacity: optionalText,
    warrantyTerms: optionalText,
    activityYears: optionalNumber,
  }),
  RENTAL_PROVIDER: z.object({
    rentalEquipment: tagsSchema.optional(),
    fleetSize: optionalNumber,
    rentalCoverage: optionalText,
    operatorIncluded: optionalText,
    rentalTerms: optionalText,
    activityYears: optionalNumber,
  }),
  MAINTENANCE: z.object({
    repairSpecialties: tagsSchema.optional(),
    brandsServiced: tagsSchema.optional(),
    serviceCoverage: optionalText,
    workshopCapacity: optionalText,
    mobileService: optionalText,
    activityYears: optionalNumber,
  }),
  OTHER: z.object({
    activityDescription: optionalText,
    equipmentFocus: tagsSchema.optional(),
    specialNotes: optionalText,
  }),
};

const roleSchemas: Record<string, z.ZodTypeAny> = {
  FARMER: z.object({
    productionType: optionalText,
    farmSizeHa: optionalNumber,
    productionCapacity: optionalText,
    harvestSeasons: tagsSchema.optional(),
    contractProduction: optionalText,
  }),
  TRADER: z.object({
    minOrder: optionalText,
    settlementMethod: optionalText,
    supplyCapacity: optionalText,
    longTermContract: optionalText,
  }),
  WHOLESALE: z.object({
    minSaleQty: optionalText,
    creditSale: optionalText,
    cooperationTerms: optionalText,
  }),
  TRADING_COMPANY: z.object({
    companyRegistration: optionalText,
    commerceCard: optionalText,
    mainTradeLines: optionalText,
  }),
  DISTRIBUTOR: z.object({
    distributionCoverage: optionalText,
    minOrder: optionalText,
  }),
  BROKER: z.object({
    brokerageArea: optionalText,
    commissionTerms: optionalText,
    partnerNetwork: optionalText,
  }),
  COLD_STORAGE: z.object({
    coldCapacityTons: optionalNumber,
    coldStorageType: optionalText,
    hallCount: optionalNumber,
    preCooling: optionalText,
    loadingCapability: optionalText,
  }),
  SORTING: z.object({
    sortingCapacity: optionalText,
    sortingLines: optionalNumber,
    packagingServices: optionalText,
    packagingType: optionalText,
  }),
  MARKET_STALL: z.object({
    marketName: optionalText,
    stallNumber: optionalText,
    workingHours: optionalText,
  }),
  EXPORTER: z.object({
    targetCountries: tagsSchema.optional(),
    exportCapacity: optionalText,
    canContract: optionalText,
    exportStandards: optionalText,
  }),
  IMPORTER: z.object({
    sourceCountries: tagsSchema.optional(),
    importProducts: tagsSchema.optional(),
    productTypes: tagsSchema.optional(),
    brands: tagsSchema.optional(),
    supplyCoverage: optionalText,
  }),
  PROCESSING_PLANT: z.object({
    plantCapacity: optionalText,
    productLines: optionalText,
    plantCertifications: optionalText,
  }),
  LABORATORY: z.object({
    labServices: tagsSchema.optional(),
    labAccreditation: optionalText,
  }),
  MANUFACTURER: inputsRoleSchema,
  WHOLESALER: inputsRoleSchema,
  RETAILER: inputsRoleSchema,
  AGENT: inputsRoleSchema,
  COOPERATIVE: inputsRoleSchema,
  INSTALLER: equipmentRoleSchemas.INSTALLER,
  RENTAL_PROVIDER: equipmentRoleSchemas.RENTAL_PROVIDER,
  MAINTENANCE: equipmentRoleSchemas.MAINTENANCE,
  OTHER: otherRoleSchema,
};

/** Resolve specialty fields for a role within a business kind (shared codes differ by stack). */
export function resolveRoleSpecialtyFields(
  role: string,
  kind?: BusinessKind,
): SpecialtyFieldDef[] {
  if (kind === "EQUIPMENT" && EQUIPMENT_ROLE_SET.has(role)) {
    return (
      EQUIPMENT_ROLE_SPECIALTY_FIELDS[role] ??
      EQUIPMENT_ROLE_SPECIALTY_FIELDS.OTHER
    );
  }
  if (kind === "INPUTS" && INPUTS_ROLE_SET.has(role)) {
    if (role === "OTHER") return ROLE_SPECIALTY_FIELDS.OTHER;
    if (role === "IMPORTER") return ROLE_SPECIALTY_FIELDS.IMPORTER;
    return INPUTS_ROLE_FIELDS;
  }
  return ROLE_SPECIALTY_FIELDS[role] ?? ROLE_SPECIALTY_FIELDS.OTHER;
}

function resolveRoleSchema(role: string, kind?: BusinessKind) {
  if (kind === "EQUIPMENT" && EQUIPMENT_ROLE_SET.has(role)) {
    return equipmentRoleSchemas[role] ?? equipmentRoleSchemas.OTHER;
  }
  if (kind === "INPUTS" && INPUTS_ROLE_SET.has(role)) {
    if (role === "OTHER") return otherRoleSchema;
    if (role === "IMPORTER") return roleSchemas.IMPORTER;
    return inputsRoleSchema;
  }
  return roleSchemas[role] ?? otherRoleSchema;
}

export const SpecialtyProfileSchema = z.object({
  shared: sharedSpecialtySchema.default({
    about: "",
    mainProducts: [],
    facilityNotes: undefined,
    yearsOfExperience: undefined,
  }),
  byRole: z.record(z.string(), z.record(z.string(), z.unknown())).default({}),
});
export type SpecialtyProfileSchemaType = z.infer<typeof SpecialtyProfileSchema>;

/** Legacy PACKHOUSE specialty rows fold into SORTING. */
function collapseLegacySpecialtyByRole(
  byRole: Record<string, Record<string, unknown>> | undefined,
): Record<string, Record<string, unknown>> {
  if (!byRole) return {};
  const out = { ...byRole };
  if (out.PACKHOUSE) {
    out.SORTING = { ...out.PACKHOUSE, ...out.SORTING };
    delete out.PACKHOUSE;
  }
  return out;
}

export const parseAndValidateSpecialtyProfile = (
  raw: unknown,
  supplierRoles: SupplierRole[],
  kind?: BusinessKind,
): SpecialtyProfileSchemaType => {
  const base = SpecialtyProfileSchema.safeParse(raw ?? {});
  if (!base.success) {
    const first = base.error.issues[0];
    const path = first?.path?.join(".") || "";
    throw new Error(path ? `${first?.message ?? "نامعتبر"} (${path})` : (first?.message ?? "اطلاعات تخصصی نامعتبر است"));
  }

  const roles = supplierRoles.length > 0 ? supplierRoles : (["OTHER"] as SupplierRole[]);
  const byRole: Record<string, Record<string, unknown>> = {};
  const collapsedByRole = collapseLegacySpecialtyByRole(base.data.byRole);

  for (const role of roles) {
    const roleData = collapsedByRole[role] ?? {};
    const schema = resolveRoleSchema(role, kind);
    const parsed = schema.safeParse(roleData);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      throw new Error(`«${ROLE_SPECIALTY_LABELS[role] ?? role}»: ${first?.message ?? "اطلاعات نامعتبر است"}`);
    }
    byRole[role] = parsed.data as Record<string, unknown>;
  }

  return { shared: base.data.shared, byRole };
};

const IMAGE_ACCEPT = "image/jpeg,image/png,image/jpg";
const DOC_ACCEPT = `${IMAGE_ACCEPT},application/pdf`;

export const buildSpecialtyFormBlueprint = (
  supplierRoles: unknown,
  kind?: BusinessKind | "SERVICE",
): {
  version: number;
  title: string;
  subtitle: string;
  roles: SupplierRole[];
  steps: SpecialtyStep[];
  submit: { method: string; pathHint: string; contentType: string };
} => {
  if (kind === "SERVICE") {
    throw new Error(
      "فرم تخصص تأمین‌کننده برای خدمات‌دهنده نیست. از specialty فرم SERVICE_PROVIDER استفاده کنید.",
    );
  }
  const roles = parseSupplierRoles(supplierRoles, kind);
  const effective = roles.length > 0 ? roles : (["OTHER"] as SupplierRole[]);
  const sharedFields =
    kind === "EQUIPMENT" ? SHARED_SPECIALTY_FIELDS_EQUIPMENT : SHARED_SPECIALTY_FIELDS;
  const documentKinds =
    kind === "EQUIPMENT" ? DOCUMENT_KIND_OPTIONS_EQUIPMENT : DOCUMENT_KIND_OPTIONS;
  const stackLabel =
    kind === "EQUIPMENT" ? "تجهیزات" : kind === "INPUTS" ? "نهاده" : "محصول";

  const steps: SpecialtyStep[] = [
    {
      id: "specialty",
      kind: "shared",
      title: "اطلاعات تخصصی کسب‌وکار",
      description:
        "اطلاعات این بخش بر اساس زمینه فعالیت انتخاب‌شده در مرحله اول به‌صورت هوشمند نمایش داده می‌شود و به خریداران کمک می‌کند تأمین‌کننده مناسب را سریع‌تر پیدا کنند.",
      fields: sharedFields,
    },
    ...effective.map(
      (role): SpecialtyStep => ({
        id: `role-${role}`,
        kind: "role",
        title: `اطلاعات تخصصی ${ROLE_SPECIALTY_LABELS[role] ?? role}`,
        description: `فقط فیلدهای مرتبط با «${ROLE_SPECIALTY_LABELS[role] ?? role}» در حوزه ${stackLabel} — تکمیل اختیاری است ولی اعتبار پروفایل را افزایش می‌دهد.`,
        role,
        fields: resolveRoleSpecialtyFields(role, kind),
      }),
    ),
    {
      id: "identity",
      kind: "identity",
      title: "احراز هویت",
      description:
        "اطلاعات این بخش فقط برای بررسی و احراز هویت توسط تیم اول کشاورز استفاده می‌شود و بدون اجازه شما در اختیار سایر کاربران قرار نخواهد گرفت.",
      fields: [
        {
          key: "nationalId",
          label: "کد ملی",
          type: "text",
          required: true,
          maxLength: 10,
          helperText: "کد ملی خود را مطابق با اطلاعات هویتی وارد کنید.",
          placeholder: "۱۰ رقم",
        },
        {
          key: "fatherName",
          label: "نام پدر",
          type: "text",
          required: true,
          maxLength: 80,
          helperText: "نام پدر خود را مطابق با مدارک هویتی وارد کنید.",
        },
        {
          key: "referralCode",
          label: "کد معرف (اختیاری)",
          type: "text",
          maxLength: 40,
          helperText:
            "اگر توسط شخص یا مجموعه‌ای به اول کشاورز معرفی شده‌اید، کد معرف را وارد کنید. در غیر این صورت این بخش را خالی بگذارید.",
        },
      ],
    },
    {
      id: "documents",
      kind: "documents",
      title: "مدارک و مستندات (اختیاری)",
      description:
        "در صورت تمایل، مدارک، مجوزها یا گواهی‌های مرتبط با فعالیت خود را بارگذاری کنید. این مدارک فقط برای بررسی ادمین هستند.",
      fields: [],
      uploads: {
        documents: {
          maxCount: 10,
          accept: DOC_ACCEPT,
          label: "بارگذاری مدارک",
          helperText: "مانند جواز کسب، کارت بازرگانی، پروانه بهره‌برداری، گواهی‌ها — فرمت‌های JPG، PNG و PDF.",
          fieldName: "documents",
          kindsFieldName: "documentKinds",
          suggestedKinds: documentKinds,
        },
      },
    },
    {
      id: "review",
      kind: "review",
      title: "بازبینی و ارسال",
      description: "پس از ارسال، درخواست برای بررسی نهایی به ادمین می‌رود و در صورت تأیید، نشان تأمین‌کننده تأییدشده اختصاص داده می‌شود.",
      fields: [],
    },
  ];

  return {
    version: 3,
    title: `تکمیل اطلاعات تأمین‌کننده ${stackLabel}`,
    subtitle: "مرحله دوم ثبت‌نام — اطلاعات تخصصی، احراز هویت و مدارک",
    roles: effective,
    steps,
    submit: {
      method: "POST",
      pathHint: "/api/v1/businesses/me/:id/specialty-verification",
      contentType: "multipart/form-data",
    },
  };
};

/** Build sensible defaults from an existing business / supplier extension. */
export const buildSpecialtyPrefill = (input: {
  description?: string | null;
  interestTags?: unknown;
  yearsOfExperience?: number | null;
  coverageNotes?: string | null;
  specialtyProfile?: unknown;
  supplierRoles?: unknown;
}) => {
  const existing =
    input.specialtyProfile && typeof input.specialtyProfile === "object"
      ? (input.specialtyProfile as SpecialtyProfileSchemaType)
      : null;

  if (existing?.byRole && Object.keys(existing.byRole).length > 0) {
    return {
      specialtyProfile: {
        shared: existing.shared ?? { about: "", mainProducts: [] },
        byRole: existing.byRole,
      },
      offeredServices: [],
    };
  }

  const roles = parseSupplierRoles(input.supplierRoles);
  const products = Array.isArray(input.interestTags)
    ? input.interestTags.filter((t): t is string => typeof t === "string")
    : [];

  const byRole: Record<string, Record<string, unknown>> = {};
  for (const role of roles) {
    byRole[role] = {};
  }

  return {
    specialtyProfile: {
      shared: {
        about: input.description?.trim() || "",
        mainProducts: products,
        yearsOfExperience: input.yearsOfExperience ?? undefined,
        facilityNotes: input.coverageNotes?.trim() || undefined,
      },
      byRole,
    },
    offeredServices: [],
  };
};
