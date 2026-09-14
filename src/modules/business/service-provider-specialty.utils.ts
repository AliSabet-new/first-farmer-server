import { parseStringArray } from "@/common";
import { SERVICE_CATEGORIES, type ServiceCategory } from "@/config/schema/enums";
import { getServiceCategoryConfig } from "@/config/schema/service-category.registry";

/**
 * Specialty upgrade blueprint for SERVICE PROVIDERS (not goods suppliers).
 * No supplier roles / listings / inquiries — categories + licenses only.
 */
export function buildServiceProviderSpecialtyForm(categoriesRaw: unknown) {
  const categories = parseStringArray(categoriesRaw).filter((c): c is ServiceCategory =>
    (SERVICE_CATEGORIES as readonly string[]).includes(c),
  );
  const effective = categories.length > 0 ? categories : (["OTHER"] as ServiceCategory[]);

  return {
    version: 1,
    domain: "SERVICE_PROVIDER" as const,
    title: "احراز تخصص خدمات‌دهنده",
    subtitle:
      "این فرم برای ارائه‌دهندگان خدمات کشاورزی است — نه تأمین‌کنندگان کالا. فهرست محصول یا استعلام قیمت اینجا وجود ندارد.",
    categories: effective,
    categoryMeta: effective.map((id) => getServiceCategoryConfig(id)),
    steps: [
      {
        id: "provider",
        kind: "shared" as const,
        title: "اطلاعات خدمات‌دهنده",
        description: "تخصص، مجوزها و پوشش خدمات خود را تکمیل کنید.",
        fields: [
          {
            key: "about",
            label: "معرفی خدمات",
            type: "textarea" as const,
            required: true,
            maxLength: 2000,
            helperText: "نوع کارهایی که انجام می‌دهید (مثلاً سم‌پاشی هوایی، برداشت با کمباین).",
          },
          {
            key: "licensesNotes",
            label: "مجوزها و گواهی‌ها",
            type: "textarea" as const,
            required: false,
            maxLength: 2000,
          },
          {
            key: "insuranceNotes",
            label: "بیمه مسئولیت / ماشین",
            type: "textarea" as const,
            required: false,
            maxLength: 2000,
          },
          {
            key: "equipmentNotes",
            label: "توضیح ناوگان / تجهیزات عملیاتی",
            type: "textarea" as const,
            required: false,
            maxLength: 2000,
            helperText: "مثلاً مدل پهپاد، عرض هد کمباین — این فروش کالا نیست، ظرفیت عملیاتی است.",
          },
          {
            key: "interestTags",
            label: "برچسب‌ها",
            type: "tags" as const,
            required: false,
          },
        ],
      },
      {
        id: "identity",
        kind: "identity" as const,
        title: "احراز هویت",
        description: "کد ملی و مدارک هویتی برای ارتقای اعتماد.",
        fields: [
          { key: "nationalId", label: "کد ملی", type: "text" as const, required: true, maxLength: 10 },
          { key: "fatherName", label: "نام پدر", type: "text" as const, required: true, maxLength: 80 },
        ],
      },
      {
        id: "documents",
        kind: "documents" as const,
        title: "مدارک (اختیاری)",
        description: "در صورت تمایل، مدارک مرتبط با فعالیت خدماتی را بارگذاری کنید.",
        fields: [],
        documentKinds: [
          { value: "NATIONAL_ID", label: "کارت ملی" },
          { value: "LICENSE", label: "مجوز فعالیت / بهره‌برداری" },
          { value: "INSURANCE", label: "بیمه‌نامه" },
          { value: "OTHER", label: "سایر" },
        ],
      },
    ],
    submit: {
      method: "POST",
      pathHint: "/me/business/:id/specialty-verification?kind=SERVICE",
      contentType: "multipart/form-data",
    },
  };
}

export function buildServiceProviderSpecialtyPrefill(input: {
  description?: string | null;
  interestTags?: unknown;
  yearsOfExperience?: number | null;
  coverageNotes?: string | null;
  specialtyProfile?: unknown;
  categories?: unknown;
}) {
  const profile =
    input.specialtyProfile && typeof input.specialtyProfile === "object"
      ? (input.specialtyProfile as Record<string, unknown>)
      : {};
  return {
    domain: "SERVICE_PROVIDER" as const,
    categories: parseStringArray(input.categories),
    shared: {
      about: typeof profile.about === "string" ? profile.about : input.description ?? "",
      licensesNotes: typeof profile.licensesNotes === "string" ? profile.licensesNotes : "",
      insuranceNotes: typeof profile.insuranceNotes === "string" ? profile.insuranceNotes : "",
      equipmentNotes: typeof profile.equipmentNotes === "string" ? profile.equipmentNotes : "",
      interestTags: Array.isArray(profile.interestTags)
        ? profile.interestTags
        : parseStringArray(input.interestTags),
      yearsOfExperience: input.yearsOfExperience ?? null,
      coverageNotes: input.coverageNotes ?? null,
    },
  };
}

export function parseServiceProviderSpecialtyProfile(raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("پروفایل تخصصی خدمات نامعتبر است.");
  }
  const data = raw as Record<string, unknown>;
  const about = typeof data.about === "string" ? data.about.trim() : "";
  if (about.length < 10) {
    throw new Error("معرفی خدمات باید حداقل ۱۰ کاراکتر باشد.");
  }
  return {
    domain: "SERVICE_PROVIDER" as const,
    about,
    licensesNotes: typeof data.licensesNotes === "string" ? data.licensesNotes.trim() : "",
    insuranceNotes: typeof data.insuranceNotes === "string" ? data.insuranceNotes.trim() : "",
    equipmentNotes: typeof data.equipmentNotes === "string" ? data.equipmentNotes.trim() : "",
    interestTags: Array.isArray(data.interestTags)
      ? data.interestTags.map(String).filter(Boolean).slice(0, 30)
      : [],
  };
}
