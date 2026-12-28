import { FileHelpers, fileHelpers } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import { businessServiceInstance, BusinessService } from "@modules/business/business.service";
import { businessCoworkerServiceInstance } from "@modules/business/business-coworker.service";
import { serviceProfileServiceInstance } from "@modules/service-providers/service-profile.service";
import { supplierListingServiceInstance } from "@modules/supply/supplier-listing.service";
import { supplyContractServiceInstance } from "@modules/supply/supply-contract.service";
import type { LockCollateralBodyType } from "@modules/supply/supply-contract.dto";
import { supplierTrustServiceInstance, SupplierTrustService } from "@modules/business/supplier-trust.service";
import type {
  CreateFeaturedTrustRequestSchemaType,
  CreateSpecialtyTrustVerificationSchemaType,
} from "@modules/business/supplier-trust.dto";
import type { BusinessKind } from "@/config/schema/enums";
import type {
  AdminApplicationListQuerySchemaType,
  AdminBusinessByPhoneQuerySchemaType,
  AdminBusinessListQuerySchemaType,
  AdminClaimOwnerPhoneSchemaType,
  AdminProvisionBusinessSchemaType,
  AdminProvisionPlatformBusinessSchemaType,
  AdminReviewApplicationSchemaType,
  AdminVerifyOwnerClaimSchemaType,
  AdminRevokeBusinessKindSchemaType,
  AdminSetListingModeSchemaType,
  AdminUpdatePlatformBusinessSchemaType,
  AdminSoftDeleteBusinessSchemaType,
  AdminSuspendBusinessSchemaType,
  BusinessHubQuerySchemaType,
  BusinessMineQuerySchemaType,
  CreateBusinessApplicationSchemaType,
  PatchBusinessChildSchemaType,
  PatchServiceProfileSchemaType,
  PatchMyBusinessSchemaType,
  PublicSupplierQuerySchemaType,
  PublicSupplierSuggestQuerySchemaType,
  SubmitBusinessApplicationSchemaType,
  UpdateBusinessApplicationSchemaType,
} from "@modules/business/business.dto";

export class BusinessController {
  constructor(
    private readonly service: BusinessService,
    private readonly trustService: SupplierTrustService,
    private readonly files: FileHelpers,
  ) {}

  createApplication = catchAsync<CreateBusinessApplicationSchemaType>(async (req, res) => {
    const data = await this.service.createApplication(req.userId!, req.body);
    res.status(201).json(ApiResponse.success(data, "پیش‌نویس درخواست ثبت شد"));
  });

  updateApplication = catchAsync<UpdateBusinessApplicationSchemaType>(async (req, res) => {
    const data = await this.service.updateApplication(req.userId!, Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "درخواست به‌روزرسانی شد"));
  });

  submitApplication = catchAsync<SubmitBusinessApplicationSchemaType>(async (req, res) => {
    const data = await this.service.submitApplication(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "درخواست برای بررسی ارسال شد"));
  });

  listMineApplications = catchAsync(async (req, res) => {
    const query = req.validatedQuery as BusinessMineQuerySchemaType;
    const data = await this.service.listMine(req.userId!, query);
    res.json(ApiResponse.success(data));
  });

  getApplication = catchAsync(async (req, res) => {
    const data = await this.service.getApplication(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  deleteRejectedApplication = catchAsync(async (req, res) => {
    const data = await this.service.deleteRejectedApplication(
      req.userId!,
      Number(req.params.id),
    );
    res.json(ApiResponse.success(data, "درخواست ردشده حذف شد"));
  });

  getMine = catchAsync(async (req, res) => {
    const query = req.validatedQuery as BusinessHubQuerySchemaType;
    const data = await this.service.getMine(req.userId!, query.businessId);
    res.json(ApiResponse.success(data));
  });

  patchMine = catchAsync<PatchMyBusinessSchemaType>(async (req, res) => {
    const data = await this.service.patchMine(req.userId!, req.body);
    res.json(ApiResponse.success(data, "کسب‌وکار به‌روزرسانی شد"));
  });

  patchProductChild = catchAsync<PatchBusinessChildSchemaType>(async (req, res) => {
    const data = await this.service.patchChild(req.userId!, "PRODUCT", req.body);
    res.json(ApiResponse.success(data));
  });

  patchInputsChild = catchAsync<PatchBusinessChildSchemaType>(async (req, res) => {
    const data = await this.service.patchChild(req.userId!, "INPUTS", req.body);
    res.json(ApiResponse.success(data));
  });

  patchEquipmentChild = catchAsync<PatchBusinessChildSchemaType>(async (req, res) => {
    const data = await this.service.patchChild(req.userId!, "EQUIPMENT", req.body);
    res.json(ApiResponse.success(data));
  });

  patchServiceChild = catchAsync<PatchServiceProfileSchemaType>(async (req, res) => {
    const data = await serviceProfileServiceInstance.patchMine(req.userId!, req.body);
    res.json(ApiResponse.success(data));
  });

  getTrustSummary = catchAsync(async (req, res) => {
    const query = req.query as { kind?: BusinessKind };
    const data = await this.trustService.getMineSummary(req.userId!, Number(req.params.id), query.kind);
    res.json(ApiResponse.success(data));
  });

  getTrustVerification = catchAsync(async (req, res) => {
    const data = await this.trustService.getMineForBusiness(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  createSpecialtyVerification = catchAsync(async (req, res) => {
    const docs = [...this.files.getFilesByField(req, "documents"), ...this.files.getFilesByField(req, "specialtyDocuments")];
    const raw = req.body as Record<string, unknown>;
    const documentKinds =
      typeof raw.documentKinds === "string"
        ? (JSON.parse(raw.documentKinds) as string[])
        : ((raw.documentKinds as string[]) ?? undefined);

    const query = req.query as { kind?: BusinessKind };
    const data = await this.trustService.createSpecialty(
      req.userId!,
      Number(req.params.id),
      {
        specialtyProfile:
          typeof raw.specialtyProfile === "string"
            ? (JSON.parse(raw.specialtyProfile) as Record<string, unknown>)
            : ((raw.specialtyProfile as Record<string, unknown>) ?? undefined),
        nationalId: String(raw.nationalId ?? ""),
        fatherName:
          typeof raw.fatherName === "string" && raw.fatherName.trim()
            ? raw.fatherName.trim()
            : undefined,
        referralCode: typeof raw.referralCode === "string" && raw.referralCode.trim() ? raw.referralCode.trim() : undefined,
        documentKinds,
        note: typeof raw.note === "string" ? raw.note : undefined,
      } satisfies CreateSpecialtyTrustVerificationSchemaType,
      docs,
      query.kind,
    );
    res.status(201).json(ApiResponse.success(data, "درخواست تأیید مدارک ثبت شد"));
  });

  createFeaturedRequest = catchAsync(async (req, res) => {
    const data = await this.trustService.createFeaturedRequest(
      req.userId!,
      Number(req.params.id),
      req.body as CreateFeaturedTrustRequestSchemaType,
    );
    res.status(201).json(ApiResponse.success(data, "درخواست ارزیابی منتخب ثبت شد"));
  });

  lockProductCollateral = catchAsync<LockCollateralBodyType>(async (req, res) => {
    const data = await supplyContractServiceInstance.lockCollateral(req.userId!, "PRODUCT", req.body.amount);
    res.json(ApiResponse.success(data, "وثیقه قفل شد"));
  });

  suggestSuppliers = catchAsync(async (req, res) => {
    const query = req.validatedQuery as PublicSupplierSuggestQuerySchemaType;
    const data = await supplierListingServiceInstance.suggestForFeed("PRODUCT", query.q, {
      listings: query.limit ?? 4,
      suppliers: 3,
    });
    res.json(ApiResponse.success(data, "پیشنهاد جستجوی تأمین‌کنندگان محصول"));
  });

  suggestInputs = catchAsync(async (req, res) => {
    const query = req.validatedQuery as PublicSupplierSuggestQuerySchemaType;
    const data = await supplierListingServiceInstance.suggestForFeed("INPUTS", query.q, {
      listings: query.limit ?? 4,
      suppliers: 3,
    });
    res.json(ApiResponse.success(data, "پیشنهاد جستجوی تأمین‌کنندگان نهاده"));
  });

  suggestEquipment = catchAsync(async (req, res) => {
    const query = req.validatedQuery as PublicSupplierSuggestQuerySchemaType;
    const data = await supplierListingServiceInstance.suggestForFeed("EQUIPMENT", query.q, {
      listings: query.limit ?? 4,
      suppliers: 3,
    });
    res.json(ApiResponse.success(data, "پیشنهاد جستجوی تأمین‌کنندگان تجهیزات"));
  });

  listSuppliers = catchAsync(async (req, res) => {
    const query = req.validatedQuery as PublicSupplierQuerySchemaType;
    const data = await this.service.listPublic("PRODUCT", query);
    const { previews, counts, matchedTitles } =
      await supplierListingServiceInstance.listPublicPreviews(
        "PRODUCT",
        data.data.map((row) => row.id),
        3,
        { search: query.search },
      );
    res.json(
      ApiResponse.success(
        {
          ...data,
          data: data.data.map((row) => ({
            ...row,
            products: previews.get(row.id) ?? [],
            productsCount: counts.get(row.id) ?? 0,
            matchedListingTitles: matchedTitles.get(row.id) ?? [],
          })),
        },
        "فهرست تامین‌کنندگان محصول",
      ),
    );
  });

  listInputs = catchAsync(async (req, res) => {
    const query = req.validatedQuery as PublicSupplierQuerySchemaType;
    const data = await this.service.listPublic("INPUTS", query);
    const { previews, counts, matchedTitles } =
      await supplierListingServiceInstance.listPublicPreviews(
        "INPUTS",
        data.data.map((row) => row.id),
        3,
        { search: query.search },
      );
    res.json(
      ApiResponse.success(
        {
          ...data,
          data: data.data.map((row) => ({
            ...row,
            products: previews.get(row.id) ?? [],
            productsCount: counts.get(row.id) ?? 0,
            matchedListingTitles: matchedTitles.get(row.id) ?? [],
          })),
        },
        "فهرست تامین‌کنندگان نهاده",
      ),
    );
  });

  getSupplier = catchAsync(async (req, res) => {
    const data = await this.service.getPublicBySlug("PRODUCT", String(req.params.slug));
    const [listings, coworkers] = await Promise.all([
      supplierListingServiceInstance.listPublic("PRODUCT", data.id),
      businessCoworkerServiceInstance.listPublic(data.id),
    ]);
    res.json(ApiResponse.success({ ...data, listings, coworkers }));
  });

  listEquipment = catchAsync(async (req, res) => {
    const query = req.validatedQuery as PublicSupplierQuerySchemaType;
    const data = await this.service.listPublic("EQUIPMENT", query);
    const { previews, counts, matchedTitles } =
      await supplierListingServiceInstance.listPublicPreviews(
        "EQUIPMENT",
        data.data.map((row) => row.id),
        3,
        { search: query.search },
      );
    res.json(
      ApiResponse.success(
        {
          ...data,
          data: data.data.map((row) => ({
            ...row,
            products: previews.get(row.id) ?? [],
            productsCount: counts.get(row.id) ?? 0,
            matchedListingTitles: matchedTitles.get(row.id) ?? [],
          })),
        },
        "فهرست تأمین‌کنندگان تجهیزات",
      ),
    );
  });

  getEquipmentBusiness = catchAsync(async (req, res) => {
    const data = await this.service.getPublicBySlug("EQUIPMENT", String(req.params.slug));
    const listings = await supplierListingServiceInstance.listPublic("EQUIPMENT", data.id);
    res.json(ApiResponse.success({ ...data, listings }));
  });

  getInputsBusiness = catchAsync(async (req, res) => {
    const data = await this.service.getPublicBySlug("INPUTS", String(req.params.slug));
    const listings = await supplierListingServiceInstance.listPublic("INPUTS", data.id);
    res.json(ApiResponse.success({ ...data, listings }));
  });

  adminList = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminApplicationListQuerySchemaType;
    const data = await this.service.adminListApplications(query);
    res.json(ApiResponse.success(data));
  });

  adminLookupByPhone = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminBusinessByPhoneQuerySchemaType;
    const data = await this.service.adminLookupByPhone(query);
    res.json(ApiResponse.success(data));
  });

  adminProvision = catchAsync<AdminProvisionBusinessSchemaType>(async (req, res) => {
    const data = await this.service.adminProvisionByPhone(req.userId!, req.body);
    res.status(201).json(ApiResponse.success(data, "تأمین‌کننده تأیید و فعال شد"));
  });

  adminProvisionPlatform = catchAsync<AdminProvisionPlatformBusinessSchemaType>(async (req, res) => {
    const data = await this.service.adminProvisionPlatform(req.userId!, req.body);
    res.status(201).json(ApiResponse.success(data, "تأمین‌کننده تحت مدیریت پلتفرم فعال شد"));
  });

  adminGet = catchAsync(async (req, res) => {
    const data = await this.service.adminGetApplication(Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  adminCheckShahkar = catchAsync(async (req, res) => {
    const data = await this.service.adminCheckApplicationShahkar(Number(req.params.id));
    res.json(ApiResponse.success(data, data.message));
  });

  adminUpdate = catchAsync<UpdateBusinessApplicationSchemaType>(async (req, res) => {
    const data = await this.service.adminUpdateApplication(Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "درخواست به‌روزرسانی شد"));
  });

  adminReview = catchAsync<AdminReviewApplicationSchemaType>(async (req, res) => {
    const data = await this.service.adminReviewApplication(req.userId!, Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "بررسی انجام شد"));
  });

  adminSuspend = catchAsync<AdminSuspendBusinessSchemaType>(async (req, res) => {
    const data = await this.service.suspendBusiness(req.userId!, Number(req.params.id), req.body);
    res.json(ApiResponse.success(data));
  });

  adminRevokeKind = catchAsync<AdminRevokeBusinessKindSchemaType>(async (req, res) => {
    const data = await this.service.revokeBusinessKind(req.userId!, Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "تأیید این نوع فعالیت لغو شد"));
  });

  adminSoftDelete = catchAsync<AdminSoftDeleteBusinessSchemaType>(async (req, res) => {
    const data = await this.service.softDeleteBusiness(req.userId!, Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "تأمین‌کننده حذف شد؛ متقاضی می‌تواند دوباره درخواست بدهد"));
  });

  adminListBusinesses = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminBusinessListQuerySchemaType;
    const data = await this.service.adminListBusinesses(query);
    res.json(ApiResponse.success(data));
  });

  adminGetBusiness = catchAsync(async (req, res) => {
    const data = await this.service.adminGetBusiness(Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  adminSendOwnerClaim = catchAsync<AdminClaimOwnerPhoneSchemaType>(async (req, res) => {
    const data = await this.service.sendOwnerClaim(req.userId!, Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "کد در گفتگوی پشتیبانی ارسال شد"));
  });

  adminVerifyOwnerClaim = catchAsync<AdminVerifyOwnerClaimSchemaType>(async (req, res) => {
    const data = await this.service.verifyOwnerClaim(req.userId!, Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "شماره به این تأمین‌کننده وصل شد"));
  });

  adminUpdatePlatform = catchAsync<AdminUpdatePlatformBusinessSchemaType>(async (req, res) => {
    const data = await this.service.adminUpdatePlatform(req.userId!, Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "اطلاعات تأمین‌کننده ذخیره شد"));
  });

  adminSetListingMode = catchAsync<AdminSetListingModeSchemaType>(async (req, res) => {
    const data = await this.service.setListingMode(Number(req.params.id), req.body);
    res.json(
      ApiResponse.success(
        data,
        data.listingMode === "BUY_LINK"
          ? "این تأمین‌کننده با لینک خرید منتشر می‌شود"
          : "این تأمین‌کننده به استعلام برگشت",
      ),
    );
  });
}

export const businessControllerInstance = new BusinessController(
  businessServiceInstance,
  supplierTrustServiceInstance,
  fileHelpers,
);

const imagePdfMime = ["image/jpeg", "image/png", "image/gif", "image/webp", "application/pdf"] as const;

/** Green badge document uploads. */
export const supplierTrustUpload = uploadMiddleware.fields(
  [
    { name: "documents", maxCount: 10 },
    { name: "specialtyDocuments", maxCount: 10 },
  ],
  {
    destination: "./public/uploads/supplier-trust",
    maxFileSize: 12 * 1024 * 1024,
    allowedExtensions: [...uploadMiddleware.getExtensionPreset("images"), ".pdf"],
    allowedMimeTypes: [...imagePdfMime],
  },
);
