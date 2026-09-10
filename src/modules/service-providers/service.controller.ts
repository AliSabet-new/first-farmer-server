import { FileHelpers, fileHelpers, IMAGE_SIZES } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import { serviceDirectoryServiceInstance } from "@modules/service-providers/service-directory.service";
import { serviceOfferingServiceInstance } from "@modules/service-providers/service-offering.service";
import { servicePresenceServiceInstance } from "@modules/service-providers/service-presence.service";
import { serviceRequestServiceInstance } from "@modules/service-providers/service-request.service";
import type {
  AdminReviewServiceRequestSchemaType,
  AdminServiceRequestQuerySchemaType,
  ConfirmRescheduleSchemaType,
  CreateAvailabilitySlotSchemaType,
  CreateEquipmentOutageSchemaType,
  CreateServiceOfferingSchemaType,
  CreateServiceQuoteSchemaType,
  CreateServiceRequestSchemaType,
  ListAvailabilitySlotsQuerySchemaType,
  PatchPresenceSharingSchemaType,
  PatchServiceRequestStatusSchemaType,
  PublicServiceOfferingQuerySchemaType,
  PublicServiceProviderQuerySchemaType,
  PublicAvailabilityQuerySchemaType,
  RescheduleWindowSchemaType,
  ServiceMarkersQuerySchemaType,
  ServiceOfferingMineQuerySchemaType,
  ServiceRequestMineQuerySchemaType,
  UpdateAvailabilitySlotSchemaType,
  UpdateServiceOfferingSchemaType,
  UpdateServiceQuoteSchemaType,
  UpsertServicePresenceSchemaType,
} from "@modules/service-providers/service.dto";
import { serviceCalendarServiceInstance } from "@modules/service-providers/service-calendar.service";
import { serviceReviewServiceInstance } from "@modules/service-providers/service-review.service";
import type { CreateServiceProfileReviewSchemaType } from "@modules/service-providers/service-review.dto";

export class ServiceProvidersController {
  constructor(private readonly files: FileHelpers) {}

  /* ─── Directory / hub ──────────────────────────────────────────────────── */

  listCategories = catchAsync(async (_req, res) => {
    res.json(ApiResponse.success(serviceDirectoryServiceInstance.listCategories()));
  });

  getCategory = catchAsync(async (req, res) => {
    const data = serviceDirectoryServiceInstance.getCategory(String(req.params.category));
    res.json(ApiResponse.success(data));
  });

  listProviders = catchAsync(async (req, res) => {
    const query = req.validatedQuery as PublicServiceProviderQuerySchemaType;
    const data = await serviceDirectoryServiceInstance.listProviders(query);
    res.json(ApiResponse.success(data));
  });

  getProvider = catchAsync(async (req, res) => {
    const data = await serviceDirectoryServiceInstance.getProviderBySlug(String(req.params.slug));
    res.json(ApiResponse.success(data));
  });

  listProviderReviews = catchAsync(async (req, res) => {
    const data = await serviceReviewServiceInstance.listPublicBySlug(String(req.params.slug));
    res.json(ApiResponse.success(data));
  });

  createProviderReview = catchAsync<CreateServiceProfileReviewSchemaType>(async (req, res) => {
    const data = await serviceReviewServiceInstance.createBySlug(
      req.userId!,
      String(req.params.slug),
      req.body,
    );
    res
      .status(201)
      .json(ApiResponse.success(data, "نظر شما ثبت شد و پس از تأیید نمایش داده می‌شود"));
  });

  /**
   * Phase 1: public calendar is disabled — farmers never see provider occupancy.
   * Returns empty windows so old clients cannot scrape FREE/BOOKED/outages.
   * Phase 3 may restore paid-reserve availability.
   */
  listPublicAvailability = catchAsync(async (req, res) => {
    const query = req.validatedQuery as PublicAvailabilityQuerySchemaType;
    res.json(
      ApiResponse.success({
        serviceProfileId: query.serviceProfileId,
        data: [],
        outages: [],
        activeOutage: null,
      }),
    );
  });

  /* ─── Public offerings / markers ───────────────────────────────────────── */

  listOfferingsByCategory = catchAsync(async (req, res) => {
    const query = req.validatedQuery as PublicServiceOfferingQuerySchemaType;
    const data = await serviceOfferingServiceInstance.listPublicByCategory(String(req.params.category), query);
    res.json(ApiResponse.success(data));
  });

  getOfferingPublic = catchAsync(async (req, res) => {
    const data = await serviceOfferingServiceInstance.getPublic(Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  listMarkers = catchAsync(async (req, res) => {
    const query = req.validatedQuery as ServiceMarkersQuerySchemaType;
    const data = await servicePresenceServiceInstance.listMarkers(String(req.params.category), query);
    res.json(ApiResponse.success(data));
  });

  /* ─── Me / offerings ───────────────────────────────────────────────────── */

  listMineOfferings = catchAsync(async (req, res) => {
    const query = req.validatedQuery as ServiceOfferingMineQuerySchemaType;
    const data = await serviceOfferingServiceInstance.listMine(req.userId!, query);
    res.json(ApiResponse.success(data));
  });

  getMineOffering = catchAsync(async (req, res) => {
    const data = await serviceOfferingServiceInstance.getMine(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  createOffering = catchAsync<CreateServiceOfferingSchemaType>(async (req, res) => {
    const media = this.files.getFilesByField(req, "media").map((f) => f.path);
    const data = await serviceOfferingServiceInstance.create(req.userId!, req.body, media);
    res.status(201).json(ApiResponse.success(data, "خدمت ثبت شد"));
  });

  updateOffering = catchAsync<UpdateServiceOfferingSchemaType>(async (req, res) => {
    const mediaFiles = this.files.getFilesByField(req, "media");
    const media = mediaFiles.length > 0 ? mediaFiles.map((f) => f.path) : undefined;
    const data = await serviceOfferingServiceInstance.update(req.userId!, Number(req.params.id), req.body, media);
    res.json(ApiResponse.success(data, "خدمت به‌روزرسانی شد"));
  });

  removeOffering = catchAsync(async (req, res) => {
    const data = await serviceOfferingServiceInstance.remove(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "خدمت حذف شد"));
  });

  /* ─── Presence ─────────────────────────────────────────────────────────── */

  upsertPresence = catchAsync<UpsertServicePresenceSchemaType>(async (req, res) => {
    const data = await servicePresenceServiceInstance.upsert(req.userId!, req.body);
    res.json(ApiResponse.success(data, "موقعیت به‌روز شد"));
  });

  setPresenceOffline = catchAsync(async (req, res) => {
    const data = await servicePresenceServiceInstance.setOffline(req.userId!);
    res.json(ApiResponse.success(data));
  });

  patchPresenceSharing = catchAsync<PatchPresenceSharingSchemaType>(async (req, res) => {
    const data = await servicePresenceServiceInstance.setSharing(
      req.userId!,
      Boolean(req.body.presenceSharingEnabled),
    );
    res.json(ApiResponse.success(data, "تنظیم اشتراک موقعیت ذخیره شد"));
  });

  /* ─── Calendar / outages ───────────────────────────────────────────────── */

  listAvailabilitySlots = catchAsync(async (req, res) => {
    const query = req.validatedQuery as ListAvailabilitySlotsQuerySchemaType;
    const data = await serviceCalendarServiceInstance.listMine(req.userId!, query);
    res.json(ApiResponse.success(data));
  });

  createAvailabilitySlot = catchAsync<CreateAvailabilitySlotSchemaType>(async (req, res) => {
    const data = await serviceCalendarServiceInstance.createFreeSlot(req.userId!, req.body);
    res.status(201).json(ApiResponse.success(data, "اسلات ثبت شد"));
  });

  updateAvailabilitySlot = catchAsync<UpdateAvailabilitySlotSchemaType>(async (req, res) => {
    const data = await serviceCalendarServiceInstance.updateSlot(
      req.userId!,
      Number(req.params.id),
      req.body,
    );
    res.json(ApiResponse.success(data, "اسلات به‌روزرسانی شد"));
  });

  removeAvailabilitySlot = catchAsync(async (req, res) => {
    const data = await serviceCalendarServiceInstance.removeSlot(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "اسلات حذف شد"));
  });

  listOutages = catchAsync(async (req, res) => {
    const data = await serviceCalendarServiceInstance.listOutagesMine(req.userId!);
    res.json(ApiResponse.success(data));
  });

  declareOutage = catchAsync<CreateEquipmentOutageSchemaType>(async (req, res) => {
    const data = await serviceCalendarServiceInstance.declareOutage(req.userId!, req.body);
    res.status(201).json(ApiResponse.success(data, "عدم دسترسی ثبت شد"));
  });

  resolveOutage = catchAsync(async (req, res) => {
    const data = await serviceCalendarServiceInstance.resolveOutage(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "اعلام خرابی بسته شد"));
  });

  proposeReschedule = catchAsync<RescheduleWindowSchemaType>(async (req, res) => {
    const data = await serviceCalendarServiceInstance.proposeReschedule(
      req.userId!,
      Number(req.params.id),
      req.body.proposedWindowFrom,
      req.body.proposedWindowTo,
    );
    res.json(ApiResponse.success(data, "زمان جایگزین پیشنهاد شد"));
  });

  confirmReschedule = catchAsync<ConfirmRescheduleSchemaType>(async (req, res) => {
    const data = await serviceCalendarServiceInstance.confirmReschedule(
      req.userId!,
      Number(req.params.id),
      req.body.proposedWindowFrom,
      req.body.proposedWindowTo,
    );
    res.json(ApiResponse.success(data, "زمان جدید تأیید شد"));
  });

  /* ─── Requests / quotes ────────────────────────────────────────────────── */

  createRequest = catchAsync<CreateServiceRequestSchemaType>(async (req, res) => {
    const media = this.files.getFilesByField(req, "media").map((f) => f.path);
    const data = await serviceRequestServiceInstance.create(req.userId!, req.body, media);
    res.status(201).json(ApiResponse.success(data, "درخواست خدمات ثبت شد"));
  });

  listMineRequests = catchAsync(async (req, res) => {
    const query = req.validatedQuery as ServiceRequestMineQuerySchemaType;
    const data = await serviceRequestServiceInstance.listMine(req.userId!, query);
    res.json(ApiResponse.success(data));
  });

  getMineRequest = catchAsync(async (req, res) => {
    const data = await serviceRequestServiceInstance.getByIdForUser(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  createQuote = catchAsync<CreateServiceQuoteSchemaType>(async (req, res) => {
    const media = this.files.getFilesByField(req, "media").map((f) => f.path);
    const data = await serviceRequestServiceInstance.createQuote(
      req.userId!,
      Number(req.params.id),
      req.body,
      media,
    );
    res.status(201).json(ApiResponse.success(data, "پیشنهاد ثبت شد"));
  });

  updateQuote = catchAsync<UpdateServiceQuoteSchemaType>(async (req, res) => {
    const data = await serviceRequestServiceInstance.updateQuote(
      req.userId!,
      Number(req.params.quoteId),
      req.body,
    );
    res.json(ApiResponse.success(data, "پیشنهاد به‌روزرسانی شد"));
  });

  withdrawQuote = catchAsync(async (req, res) => {
    const data = await serviceRequestServiceInstance.withdrawQuote(req.userId!, Number(req.params.quoteId));
    res.json(ApiResponse.success(data, "پیشنهاد لغو شد"));
  });

  acceptQuote = catchAsync(async (req, res) => {
    const data = await serviceRequestServiceInstance.acceptQuote(
      req.userId!,
      Number(req.params.id),
      Number(req.params.quoteId),
    );
    res.json(ApiResponse.success(data, "پیشنهاد پذیرفته شد"));
  });

  rejectQuote = catchAsync(async (req, res) => {
    const data = await serviceRequestServiceInstance.rejectQuote(
      req.userId!,
      Number(req.params.id),
      Number(req.params.quoteId),
    );
    res.json(ApiResponse.success(data, "پیشنهاد رد شد"));
  });

  patchRequestStatus = catchAsync<PatchServiceRequestStatusSchemaType>(async (req, res) => {
    const data = await serviceRequestServiceInstance.patchStatus(req.userId!, Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "وضعیت کار به‌روز شد"));
  });

  /* ─── Admin ────────────────────────────────────────────────────────────── */

  adminListRequests = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminServiceRequestQuerySchemaType;
    const data = await serviceRequestServiceInstance.adminList(query);
    res.json(ApiResponse.success(data));
  });

  adminReviewRequest = catchAsync<AdminReviewServiceRequestSchemaType>(async (req, res) => {
    const data = await serviceRequestServiceInstance.adminReview(Number(req.params.id), req.body);
    res.json(ApiResponse.success(data));
  });
}

export const serviceProvidersControllerInstance = new ServiceProvidersController(fileHelpers);

export const serviceOfferingMediaUpload = uploadMiddleware.multiple(
  "media",
  10,
  {
    destination: "./public/service-offerings",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  { format: "webp", quality: 82, resize: IMAGE_SIZES.LARGE },
);

export const serviceRequestMediaUpload = uploadMiddleware.multiple(
  "media",
  8,
  {
    destination: "./public/service-requests",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  { format: "webp", quality: 82, resize: IMAGE_SIZES.LARGE },
);
