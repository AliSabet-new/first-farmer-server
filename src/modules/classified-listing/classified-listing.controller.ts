import { FileHelpers, fileHelpers, IMAGE_SIZES } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import {
  classifiedListingServiceInstance,
  ClassifiedListingService,
} from "@modules/classified-listing/classified-listing.service";

import type {
  ClassifiedFeedQuerySchemaType,
  ClassifiedMineQuerySchemaType,
  CreateClassifiedListingSchemaType,
  UpdateClassifiedListingSchemaType,
} from "@modules/classified-listing/classified-listing.dto";
import type { CreateClassifiedReviewSchemaType } from "@modules/classified-listing/classified-listing-review.dto";
import type { ListingRecentQuerySchemaType, ListingVisibilitySchemaType } from "@modules/listing/listing-feed.dto";

export class ClassifiedListingController {
  constructor(
    private readonly service: ClassifiedListingService,
    private readonly files: FileHelpers,
  ) {}

  listFeed = catchAsync(async (req, res) => {
    const query = req.validatedQuery as ClassifiedFeedQuerySchemaType;
    const result = await this.service.listFeed(query);
    res.json(ApiResponse.success(result, "فهرست آگهی‌ها"));
  });

  listRecentForLanding = catchAsync(async (req, res) => {
    const query = req.validatedQuery as ListingRecentQuerySchemaType;
    const data = await this.service.listRecentForLanding(query.limit);
    res.json(ApiResponse.success(data));
  });

  listSpecialSales = catchAsync(async (req, res) => {
    const query = req.validatedQuery as ListingRecentQuerySchemaType;
    const data = await this.service.listSpecialSalesForLanding(query.limit);
    res.json(ApiResponse.success({ items: data }));
  });

  getPublic = catchAsync(async (req, res) => {
    const data = await this.service.getPublic(Number(req.params.id));
    res.json(ApiResponse.success(data, "آگهی یافت شد"));
  });

  listSimilar = catchAsync(async (req, res) => {
    const data = await this.service.listSimilarPublic(Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  listReviews = catchAsync(async (req, res) => {
    const data = await this.service.listPublicReviews(Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  createReview = catchAsync<CreateClassifiedReviewSchemaType>(async (req, res) => {
    const data = await this.service.createPublicReview(req.userId!, Number(req.params.id), req.body);
    res.status(201).json(ApiResponse.success(data, "نظر شما ثبت شد و پس از تأیید نمایش داده می‌شود"));
  });

  listMine = catchAsync(async (req, res) => {
    const query = req.validatedQuery as ClassifiedMineQuerySchemaType;
    const result = await this.service.listMine(req.userId!, query);
    res.json(ApiResponse.success(result));
  });

  getMine = catchAsync(async (req, res) => {
    const data = await this.service.getMine(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<CreateClassifiedListingSchemaType>(async (req, res) => {
    const media = this.files.getFilesByField(req, "media").map((f) => f.path);
    const data = await this.service.create(req.userId!, req.body, media);
    res.status(201).json(ApiResponse.success(data, "آگهی با موفقیت ثبت شد"));
  });

  update = catchAsync<UpdateClassifiedListingSchemaType>(async (req, res) => {
    const mediaFiles = this.files.getFilesByField(req, "media");
    const media = mediaFiles.length > 0 ? mediaFiles.map((f) => f.path) : undefined;
    const data = await this.service.update(req.userId!, Number(req.params.id), req.body, media);
    res.json(ApiResponse.success(data, "آگهی به‌روزرسانی شد"));
  });

  setVisibility = catchAsync<ListingVisibilitySchemaType>(async (req, res) => {
    const data = await this.service.setVisibility(req.userId!, Number(req.params.id), req.body.status);
    res.json(ApiResponse.success(data, req.body.status === "ACTIVE" ? "آگهی فعال شد" : "آگهی غیرفعال شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "آگهی حذف شد"));
  });

  renew = catchAsync(async (req, res) => {
    const data = await this.service.renew(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "آگهی تمدید شد"));
  });

  archive = catchAsync(async (req, res) => {
    const data = await this.service.archive(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "آگهی آرشیو شد"));
  });

  unarchive = catchAsync(async (req, res) => {
    const data = await this.service.unarchive(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "آگهی از آرشیو خارج شد"));
  });
}

export const classifiedListingControllerInstance = new ClassifiedListingController(classifiedListingServiceInstance, fileHelpers);

export const classifiedListingMediaUpload = uploadMiddleware.multiple(
  "media",
  10,
  {
    destination: "./public/classified-listings",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  { format: "webp", quality: 82, resize: IMAGE_SIZES.LARGE },
);
