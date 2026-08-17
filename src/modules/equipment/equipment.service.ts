import { and, asc, desc, eq, exists, inArray, isNull, like, or, sql } from "drizzle-orm";

import {
  businessEquipmentOfferings,
  businessProfiles,
  cities,
  equipmentServiceOrders,
  equipmentServiceQuotes,
  equipmentServiceRequests,
  equipmentTypes,
  provinces,
} from "@/config";
import { ErrorDefinitions, parseJsonArray, patchPayload, toDecimalString } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import type { UploadedFileDetails } from "@/common/types/express";
import { toPublicStoragePath, withDocumentUrls } from "@/common/utils/public-storage-path.utils";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { businessServiceInstance } from "@modules/business";
import { enrichListingPromotion, promotionPinOrder } from "@modules/listing-promotion/listing-promotion.utils";
import { locationServiceInstance } from "@modules/location";
import { notificationServiceInstance } from "@modules/notification/notification.service";

import {
  haversineDistanceKm,
  haversineSqlExpression,
  roundDistanceKm,
} from "@modules/equipment/equipment.distance";
import type {
  CreateEquipmentOfferingSchemaType,
  CreateEquipmentQuoteSchemaType,
  CreateEquipmentRequestSchemaType,
  EquipmentFeedQuerySchemaType,
  EquipmentMarkersQuerySchemaType,
  UpdateEquipmentOfferingSchemaType,
} from "@modules/equipment/equipment.dto";

type ImageEntry = {
  path: string;
  originalName?: string;
  mimeType?: string;
  size?: number;
};

export class EquipmentService {
  constructor(private readonly db: DBService) {}

  async listFeed(query: EquipmentFeedQuerySchemaType) {
    const { page, limit } = query;
    const offset = page * limit;
    const origin = this.resolveOrigin(query.latitude, query.longitude);
    const distanceExpr = origin
      ? sql.raw(haversineSqlExpression(origin.lat, origin.lng, "business_equipment_offerings.latitude", "business_equipment_offerings.longitude"))
      : null;

    const where = and(
      eq(businessEquipmentOfferings.status, "ACTIVE"),
      isNull(businessEquipmentOfferings.deletedAt),
      eq(businessProfiles.status, "ACTIVE"),
      isNull(businessProfiles.deletedAt),
      query.availableOnly ? eq(businessEquipmentOfferings.isAvailable, true) : undefined,
      query.equipmentKind ? eq(businessEquipmentOfferings.equipmentKind, query.equipmentKind) : undefined,
      query.provinceId ? eq(businessEquipmentOfferings.provinceId, query.provinceId) : undefined,
      query.cityId ? eq(businessEquipmentOfferings.cityId, query.cityId) : undefined,
      query.businessId ? eq(businessEquipmentOfferings.businessId, query.businessId) : undefined,
      query.mode
        ? sql`JSON_CONTAINS(COALESCE(${businessEquipmentOfferings.modes}, JSON_ARRAY()), ${`"${query.mode}"`})`
        : undefined,
      query.search
        ? or(
            like(businessEquipmentOfferings.title, `%${query.search}%`),
            like(businessEquipmentOfferings.brand, `%${query.search}%`),
            like(businessEquipmentOfferings.model, `%${query.search}%`),
            like(businessProfiles.name, `%${query.search}%`),
          )
        : undefined,
      origin && distanceExpr
        ? sql`${distanceExpr} <= ${query.radiusKm ?? 50}`
        : undefined,
    );

    const selectFields = {
      offering: businessEquipmentOfferings,
      businessName: businessProfiles.name,
      businessSlug: businessProfiles.slug,
      businessPhone: businessProfiles.contactPhone,
      cityName: cities.name,
      provinceName: provinces.name,
      ...(distanceExpr ? { distanceKm: distanceExpr.as("distance_km") } : {}),
    };

    const [rows, countRows] = await Promise.all([
      this.db.instance
        .select(selectFields)
        .from(businessEquipmentOfferings)
        .innerJoin(businessProfiles, eq(businessEquipmentOfferings.businessId, businessProfiles.id))
        .leftJoin(cities, eq(businessEquipmentOfferings.cityId, cities.id))
        .leftJoin(provinces, eq(businessEquipmentOfferings.provinceId, provinces.id))
        .where(where)
        .orderBy(
          promotionPinOrder(businessEquipmentOfferings),
          distanceExpr
            ? asc(sql`distance_km`)
            : desc(sql`COALESCE(${businessEquipmentOfferings.publishedAt}, ${businessEquipmentOfferings.createdAt})`),
          desc(businessEquipmentOfferings.id),
        )
        .limit(limit)
        .offset(offset),
      this.db.instance
        .select({ total: sql<number>`count(*)` })
        .from(businessEquipmentOfferings)
        .innerJoin(businessProfiles, eq(businessEquipmentOfferings.businessId, businessProfiles.id))
        .where(where),
    ]);

    const total = Number(countRows[0]?.total ?? 0);

    return {
      data: rows.map((row) =>
        this.mapOfferingPublic(row.offering, {
          businessName: row.businessName,
          businessSlug: row.businessSlug,
          businessPhone: row.businessPhone,
          cityName: row.cityName,
          provinceName: row.provinceName,
          distanceKm:
            "distanceKm" in row && row.distanceKm != null
              ? roundDistanceKm(Number(row.distanceKm))
              : origin
                ? roundDistanceKm(
                    haversineDistanceKm(
                      origin.lat,
                      origin.lng,
                      Number(row.offering.latitude),
                      Number(row.offering.longitude),
                    ),
                  )
                : null,
        }),
      ),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async listMarkers(query: EquipmentMarkersQuerySchemaType) {
    const origin = this.resolveOrigin(query.latitude, query.longitude);
    const distanceExpr = origin
      ? sql.raw(
          haversineSqlExpression(
            origin.lat,
            origin.lng,
            "business_equipment_offerings.latitude",
            "business_equipment_offerings.longitude",
          ),
        )
      : null;

    const where = and(
      eq(businessEquipmentOfferings.status, "ACTIVE"),
      isNull(businessEquipmentOfferings.deletedAt),
      eq(businessProfiles.status, "ACTIVE"),
      isNull(businessProfiles.deletedAt),
      query.equipmentKind ? eq(businessEquipmentOfferings.equipmentKind, query.equipmentKind) : undefined,
      query.mode
        ? sql`JSON_CONTAINS(COALESCE(${businessEquipmentOfferings.modes}, JSON_ARRAY()), ${`"${query.mode}"`})`
        : undefined,
    );

    const rows = await this.db.instance
      .select({
        id: businessEquipmentOfferings.id,
        businessId: businessEquipmentOfferings.businessId,
        equipmentKind: businessEquipmentOfferings.equipmentKind,
        title: businessEquipmentOfferings.title,
        modes: businessEquipmentOfferings.modes,
        latitude: businessEquipmentOfferings.latitude,
        longitude: businessEquipmentOfferings.longitude,
        priceRate: businessEquipmentOfferings.priceRate,
        pricingBasis: businessEquipmentOfferings.pricingBasis,
        includesOperator: businessEquipmentOfferings.includesOperator,
        isAvailable: businessEquipmentOfferings.isAvailable,
        brand: businessEquipmentOfferings.brand,
        model: businessEquipmentOfferings.model,
        images: businessEquipmentOfferings.images,
        businessName: businessProfiles.name,
        businessSlug: businessProfiles.slug,
        ...(distanceExpr ? { distanceKm: distanceExpr.as("distance_km") } : {}),
      })
      .from(businessEquipmentOfferings)
      .innerJoin(businessProfiles, eq(businessEquipmentOfferings.businessId, businessProfiles.id))
      .where(where)
      .orderBy(
        promotionPinOrder(businessEquipmentOfferings),
        distanceExpr ? asc(sql`distance_km`) : desc(businessEquipmentOfferings.createdAt),
      )
      .limit(query.limit);

    return rows.map((row) => {
      const images = withDocumentUrls((row.images as ImageEntry[]) ?? []);
      const distanceKm =
        "distanceKm" in row && row.distanceKm != null
          ? roundDistanceKm(Number(row.distanceKm))
          : origin
            ? roundDistanceKm(
                haversineDistanceKm(origin.lat, origin.lng, Number(row.latitude), Number(row.longitude)),
              )
            : null;

      return {
        id: row.id,
        businessId: row.businessId,
        equipmentKind: row.equipmentKind,
        title: row.title,
        modes: row.modes,
        latitude: Number(row.latitude),
        longitude: Number(row.longitude),
        priceRate: row.priceRate,
        pricingBasis: row.pricingBasis,
        includesOperator: row.includesOperator,
        isAvailable: row.isAvailable,
        brand: row.brand,
        model: row.model,
        coverImage: images[0]?.url ?? null,
        businessName: row.businessName,
        businessSlug: row.businessSlug,
        distanceKm,
      };
    });
  }

  async getPublic(id: number, latitude?: number, longitude?: number) {
    const [row] = await this.db.instance
      .select({
        offering: businessEquipmentOfferings,
        businessName: businessProfiles.name,
        businessSlug: businessProfiles.slug,
        businessPhone: businessProfiles.contactPhone,
        businessDescription: businessProfiles.description,
        cityName: cities.name,
        provinceName: provinces.name,
      })
      .from(businessEquipmentOfferings)
      .innerJoin(businessProfiles, eq(businessEquipmentOfferings.businessId, businessProfiles.id))
      .leftJoin(cities, eq(businessEquipmentOfferings.cityId, cities.id))
      .leftJoin(provinces, eq(businessEquipmentOfferings.provinceId, provinces.id))
      .where(
        and(
          eq(businessEquipmentOfferings.id, id),
          eq(businessEquipmentOfferings.status, "ACTIVE"),
          isNull(businessEquipmentOfferings.deletedAt),
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
        ),
      )
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const origin = this.resolveOrigin(latitude, longitude);
    const distanceKm = origin
      ? roundDistanceKm(
          haversineDistanceKm(
            origin.lat,
            origin.lng,
            Number(row.offering.latitude),
            Number(row.offering.longitude),
          ),
        )
      : null;

    return this.mapOfferingPublic(row.offering, {
      businessName: row.businessName,
      businessSlug: row.businessSlug,
      businessPhone: row.businessPhone,
      businessDescription: row.businessDescription,
      cityName: row.cityName,
      provinceName: row.provinceName,
      distanceKm,
    });
  }

  async listMine(userId: number, businessId?: number) {
    const business = await businessServiceInstance.getActiveEquipmentBusinessForOwner(userId, businessId);
    if (!business) throw new AppError("کسب‌وکار فعال پهپاد / کمباین یافت نشد.", 403);

    const rows = await this.db.instance
      .select({
        offering: businessEquipmentOfferings,
        cityName: cities.name,
        provinceName: provinces.name,
      })
      .from(businessEquipmentOfferings)
      .leftJoin(cities, eq(businessEquipmentOfferings.cityId, cities.id))
      .leftJoin(provinces, eq(businessEquipmentOfferings.provinceId, provinces.id))
      .where(and(eq(businessEquipmentOfferings.businessId, business.id), isNull(businessEquipmentOfferings.deletedAt)))
      .orderBy(desc(businessEquipmentOfferings.createdAt));

    return rows.map((row) =>
      this.mapOfferingPublic(row.offering, {
        businessName: business.name,
        businessSlug: business.slug,
        cityName: row.cityName,
        provinceName: row.provinceName,
        distanceKm: null,
      }),
    );
  }

  async listByBusiness(businessId: number) {
    const rows = await this.db.instance
      .select({
        offering: businessEquipmentOfferings,
        businessName: businessProfiles.name,
        businessSlug: businessProfiles.slug,
        cityName: cities.name,
        provinceName: provinces.name,
      })
      .from(businessEquipmentOfferings)
      .innerJoin(businessProfiles, eq(businessEquipmentOfferings.businessId, businessProfiles.id))
      .leftJoin(cities, eq(businessEquipmentOfferings.cityId, cities.id))
      .leftJoin(provinces, eq(businessEquipmentOfferings.provinceId, provinces.id))
      .where(
        and(
          eq(businessEquipmentOfferings.businessId, businessId),
          eq(businessEquipmentOfferings.status, "ACTIVE"),
          isNull(businessEquipmentOfferings.deletedAt),
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
        ),
      )
      .orderBy(desc(businessEquipmentOfferings.createdAt));

    return rows.map((row) =>
      this.mapOfferingPublic(row.offering, {
        businessName: row.businessName,
        businessSlug: row.businessSlug,
        cityName: row.cityName,
        provinceName: row.provinceName,
        distanceKm: null,
      }),
    );
  }

  async create(userId: number, data: CreateEquipmentOfferingSchemaType, files: UploadedFileDetails[]) {
    const business = await businessServiceInstance.getActiveEquipmentBusinessForOwner(
      userId,
      data.businessId,
      data.equipmentKind,
    );
    if (!business) throw new AppError("کسب‌وکار فعال پهپاد / کمباین یافت نشد.", 403);

    const capabilities = parseJsonArray<"DRONE" | "COMBINE">(business.equipmentCapabilities);
    const allowedByKind = business.kind === data.equipmentKind;
    const allowedByCaps = capabilities.includes(data.equipmentKind);
    if (!allowedByKind && !allowedByCaps) {
      throw new AppError("این کسب‌وکار مجوز ثبت این نوع ماشین را ندارد.", 403);
    }

    const city = await locationServiceInstance.resolveCityInProvince(
      this.db.instance,
      data.cityId,
      data.provinceId,
    );
    if (!city) throw new AppError("استان و شهر انتخاب‌شده معتبر نیست.", 400);

    const images = this.mapImages(files);
    if (!images.length) throw new AppError("حداقل یک تصویر ماشین الزامی است.", 400);

    const [inserted] = await this.db.instance
      .insert(businessEquipmentOfferings)
      .values({
        businessId: business.id,
        equipmentKind: data.equipmentKind,
        title: data.title,
        description: data.description ?? null,
        modes: data.modes,
        latitude: toDecimalString(data.latitude)!,
        longitude: toDecimalString(data.longitude)!,
        provinceId: data.provinceId,
        cityId: data.cityId,
        serviceRadiusKm: toDecimalString(data.serviceRadiusKm) ?? null,
        pricingBasis: data.pricingBasis,
        priceRate: toDecimalString(data.priceRate)!,
        includesOperator: data.includesOperator,
        isAvailable: data.isAvailable,
        status: "ACTIVE",
        brand: data.brand ?? null,
        model: data.model ?? null,
        manufactureYear: data.manufactureYear ?? null,
        droneFlightHours: data.equipmentKind === "DRONE" ? (data.droneFlightHours ?? null) : null,
        payloadKg: data.equipmentKind === "DRONE" ? (data.payloadKg ?? null) : null,
        tankCapacityL: data.equipmentKind === "DRONE" ? (toDecimalString(data.tankCapacityL) ?? null) : null,
        coverageHectaresPerHour:
          data.equipmentKind === "DRONE" ? (toDecimalString(data.coverageHectaresPerHour) ?? null) : null,
        operationTypes: data.equipmentKind === "DRONE" ? data.operationTypes : [],
        certificationNotes: data.certificationNotes ?? null,
        operatingHours: data.equipmentKind === "COMBINE" ? (data.operatingHours ?? null) : null,
        horsepower: data.equipmentKind === "COMBINE" ? (data.horsepower ?? null) : null,
        headerWidthM: data.equipmentKind === "COMBINE" ? (toDecimalString(data.headerWidthM) ?? null) : null,
        supportedCrops: data.equipmentKind === "COMBINE" ? data.supportedCrops : [],
        grainCapacityKg: data.equipmentKind === "COMBINE" ? (data.grainCapacityKg ?? null) : null,
        images,
      })
      .$returningId();

    return this.findOwned(inserted.id, business.id);
  }

  async update(
    userId: number,
    id: number,
    data: UpdateEquipmentOfferingSchemaType,
    files: UploadedFileDetails[],
  ) {
    const owned = await this.findOwnedRow(userId, id);
    const kind = data.equipmentKind ?? owned.equipmentKind;

    if (data.provinceId != null || data.cityId != null) {
      const provinceId = data.provinceId ?? owned.provinceId;
      const cityId = data.cityId ?? owned.cityId;
      if (provinceId == null || cityId == null) {
        throw new AppError("استان و شهر الزامی است.", 400);
      }
      const city = await locationServiceInstance.resolveCityInProvince(this.db.instance, cityId, provinceId);
      if (!city) throw new AppError("استان و شهر انتخاب‌شده معتبر نیست.", 400);
    }

    const newImages = this.mapImages(files);
    let images = owned.images as ImageEntry[];
    if (data.retainedImages !== undefined || newImages.length) {
      const retainedPaths = new Set(data.retainedImages ?? []);
      const retained = ((owned.images as ImageEntry[]) ?? []).filter((img) => retainedPaths.has(img.path));
      images = [...retained, ...newImages].slice(0, 10);
      if (!images.length) throw new AppError("حداقل یک تصویر ماشین الزامی است.", 400);
    }

    const isDrone = kind === "DRONE";

    const payload = patchPayload({
      equipmentKind: data.equipmentKind,
      title: data.title,
      description: data.description,
      modes: data.modes,
      provinceId: data.provinceId,
      cityId: data.cityId,
      pricingBasis: data.pricingBasis,
      includesOperator: data.includesOperator,
      isAvailable: data.isAvailable,
      status: data.status,
      brand: data.brand,
      model: data.model,
      manufactureYear: data.manufactureYear,
      certificationNotes: data.certificationNotes,
      latitude: data.latitude !== undefined ? String(data.latitude) : undefined,
      longitude: data.longitude !== undefined ? String(data.longitude) : undefined,
      serviceRadiusKm: toDecimalString(data.serviceRadiusKm),
      priceRate: data.priceRate !== undefined ? String(data.priceRate) : undefined,
      droneFlightHours: isDrone ? data.droneFlightHours : null,
      payloadKg: isDrone ? data.payloadKg : null,
      tankCapacityL: isDrone ? toDecimalString(data.tankCapacityL) : null,
      coverageHectaresPerHour: isDrone ? toDecimalString(data.coverageHectaresPerHour) : null,
      operationTypes: isDrone ? data.operationTypes : [],
      operatingHours: isDrone ? null : data.operatingHours,
      horsepower: isDrone ? null : data.horsepower,
      headerWidthM: isDrone ? null : toDecimalString(data.headerWidthM),
      supportedCrops: isDrone ? [] : data.supportedCrops,
      grainCapacityKg: isDrone ? null : data.grainCapacityKg,
      images: data.retainedImages !== undefined || newImages.length ? images : undefined,
    });

    if (Object.keys(payload).length > 0) {
      await this.db.instance
        .update(businessEquipmentOfferings)
        .set(payload)
        .where(eq(businessEquipmentOfferings.id, id));
    }

    return this.findOwned(id, owned.businessId);
  }

  async remove(userId: number, id: number) {
    const owned = await this.findOwnedRow(userId, id);
    await this.db.instance
      .update(businessEquipmentOfferings)
      .set({ deletedAt: new Date(), status: "INACTIVE", isAvailable: false })
      .where(eq(businessEquipmentOfferings.id, id));
    return { id: owned.id, deleted: true };
  }

  async createRequest(userId: number, data: CreateEquipmentRequestSchemaType) {
    const city = await locationServiceInstance.resolveCityInProvince(
      this.db.instance,
      data.cityId,
      data.provinceId,
    );
    if (!city) throw new AppError("استان و شهر انتخاب‌شده معتبر نیست.", 400);

    let targetBusinessId = data.targetBusinessId ?? null;
    let targetOfferingId = data.targetOfferingId ?? null;

    if (targetOfferingId) {
      const offering = await this.getActiveOfferingRow(targetOfferingId);
      targetBusinessId = offering.businessId;
      if (offering.equipmentKind !== data.equipmentKind) {
        throw new AppError("نوع ماشین با پیشنهاد انتخاب‌شده هم‌خوانی ندارد.", 400);
      }
    }

    if (data.visibility === "DIRECT") {
      if (!targetBusinessId) throw new AppError("برای درخواست مستقیم، ارائه‌دهنده الزامی است.", 400);
      await this.assertActiveEquipmentProvider(targetBusinessId, data.equipmentKind);
      await this.assertNotOwnBusiness(userId, targetBusinessId);
    }

    const equipmentTypeId = await this.resolveEquipmentTypeId(data.equipmentKind);

    const [inserted] = await this.db.instance
      .insert(equipmentServiceRequests)
      .values({
        userId,
        equipmentTypeId,
        equipmentKind: data.equipmentKind,
        visibility: data.visibility,
        mode: data.mode,
        targetBusinessId: data.visibility === "DIRECT" ? targetBusinessId : null,
        targetOfferingId: data.visibility === "DIRECT" ? targetOfferingId : null,
        provinceId: data.provinceId,
        cityId: data.cityId,
        title: data.title,
        description: data.description,
        latitude: toDecimalString(data.latitude)!,
        longitude: toDecimalString(data.longitude)!,
        radiusKm: toDecimalString(data.radiusKm) ?? null,
        acreageHectares: toDecimalString(data.acreageHectares) ?? null,
        crop: data.crop ?? null,
        operationType: data.operationType ?? null,
        rentalDays: data.rentalDays ?? null,
        requiresOperator: data.requiresOperator,
        neededFrom: data.neededFrom ?? null,
        neededTo: data.neededTo ?? null,
        status: "OPEN",
      })
      .$returningId();

    const request = await this.findRequestById(inserted.id);
    void this.notifyProvidersOfRequest(request, userId);
    return request;
  }

  async listMyRequests(userId: number) {
    const rows = await this.db.instance
      .select()
      .from(equipmentServiceRequests)
      .where(and(eq(equipmentServiceRequests.userId, userId), isNull(equipmentServiceRequests.deletedAt)))
      .orderBy(desc(equipmentServiceRequests.createdAt));

    return Promise.all(rows.map((row) => this.hydrateRequest(row)));
  }

  async listIncomingRequests(userId: number) {
    const businesses = await businessServiceInstance.listActiveEquipmentBusinessesForOwner(userId);
    if (!businesses.length) return [];

    const businessIds = businesses.map((b) => b.id);
    const offerings = await this.db.instance
      .select({
        id: businessEquipmentOfferings.id,
        businessId: businessEquipmentOfferings.businessId,
        equipmentKind: businessEquipmentOfferings.equipmentKind,
        latitude: businessEquipmentOfferings.latitude,
        longitude: businessEquipmentOfferings.longitude,
        serviceRadiusKm: businessEquipmentOfferings.serviceRadiusKm,
      })
      .from(businessEquipmentOfferings)
      .where(
        and(
          inArray(businessEquipmentOfferings.businessId, businessIds),
          eq(businessEquipmentOfferings.status, "ACTIVE"),
          isNull(businessEquipmentOfferings.deletedAt),
        ),
      );

    const openRequests = await this.db.instance
      .select()
      .from(equipmentServiceRequests)
      .where(
        and(
          eq(equipmentServiceRequests.status, "OPEN"),
          isNull(equipmentServiceRequests.deletedAt),
          or(
            and(
              eq(equipmentServiceRequests.visibility, "DIRECT"),
              inArray(equipmentServiceRequests.targetBusinessId, businessIds),
            ),
            eq(equipmentServiceRequests.visibility, "OPEN_BID"),
          ),
        ),
      )
      .orderBy(desc(equipmentServiceRequests.createdAt));

    const kindSet = new Set<"DRONE" | "COMBINE">([
      ...offerings.map((o) => o.equipmentKind),
      ...businesses
        .map((b) => b.kind)
        .filter((k): k is "DRONE" | "COMBINE" => k === "DRONE" || k === "COMBINE"),
    ]);
    const eligible = openRequests.filter((request) => {
      if (request.visibility === "DIRECT") {
        return Boolean(request.targetBusinessId && businessIds.includes(request.targetBusinessId));
      }
      if (!kindSet.has(request.equipmentKind)) return false;
      if (request.userId === userId) return false;
      if (request.latitude == null || request.longitude == null) return true;

      const reqLat = Number(request.latitude);
      const reqLng = Number(request.longitude);
      const radius = request.radiusKm != null ? Number(request.radiusKm) : 50;

      return offerings.some((offering) => {
        if (offering.equipmentKind !== request.equipmentKind) return false;
        const distance = haversineDistanceKm(
          reqLat,
          reqLng,
          Number(offering.latitude),
          Number(offering.longitude),
        );
        const offeringRadius =
          offering.serviceRadiusKm != null ? Number(offering.serviceRadiusKm) : radius;
        return distance <= Math.max(radius, offeringRadius);
      });
    });

    return Promise.all(eligible.map((row) => this.hydrateRequest(row)));
  }

  async getRequest(userId: number, id: number) {
    const request = await this.findRequestById(id);
    const isOwner = request.userId === userId;
    const isProvider = await this.canProviderSeeRequest(userId, request);
    if (!isOwner && !isProvider) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return request;
  }

  async cancelRequest(userId: number, id: number) {
    const request = await this.findRequestRow(id);
    if (request.userId !== userId) throw new AppError("دسترسی غیرمجاز.", 403);
    if (request.status !== "OPEN" && request.status !== "QUOTED") {
      throw new AppError("این درخواست قابل لغو نیست.", 400);
    }

    await this.db.instance
      .update(equipmentServiceRequests)
      .set({ status: "CANCELLED" })
      .where(eq(equipmentServiceRequests.id, id));

    return this.findRequestById(id);
  }

  async createQuote(userId: number, requestId: number, data: CreateEquipmentQuoteSchemaType) {
    const request = await this.findRequestRow(requestId);
    if (request.status !== "OPEN" && request.status !== "QUOTED") {
      throw new AppError("امکان ثبت پیشنهاد برای این درخواست وجود ندارد.", 400);
    }
    if (request.userId === userId) throw new AppError("نمی‌توانید به درخواست خودتان پیشنهاد بدهید.", 400);

    const business = await businessServiceInstance.getActiveEquipmentBusinessForOwner(
      userId,
      data.businessId,
      request.equipmentKind,
    );
    if (!business) throw new AppError("کسب‌وکار فعال پهپاد / کمباین یافت نشد.", 403);

    if (request.visibility === "DIRECT" && request.targetBusinessId !== business.id) {
      throw new AppError("این درخواست برای کسب‌وکار دیگری ارسال شده است.", 403);
    }

    let offeringId = data.offeringId ?? request.targetOfferingId ?? null;
    if (offeringId) {
      const offering = await this.getActiveOfferingRow(offeringId);
      if (offering.businessId !== business.id) {
        throw new AppError("ماشین انتخاب‌شده متعلق به کسب‌وکار شما نیست.", 403);
      }
      if (offering.equipmentKind !== request.equipmentKind) {
        throw new AppError("نوع ماشین با درخواست هم‌خوانی ندارد.", 400);
      }
    }

    const [existing] = await this.db.instance
      .select({ id: equipmentServiceQuotes.id })
      .from(equipmentServiceQuotes)
      .where(
        and(
          eq(equipmentServiceQuotes.requestId, requestId),
          eq(equipmentServiceQuotes.providerUserId, userId),
          eq(equipmentServiceQuotes.status, "PENDING"),
          isNull(equipmentServiceQuotes.deletedAt),
        ),
      )
      .limit(1);

    if (existing) throw new AppError("شما قبلاً برای این درخواست پیشنهاد داده‌اید.", 409);

    const [inserted] = await this.db.instance
      .insert(equipmentServiceQuotes)
      .values({
        requestId,
        providerUserId: userId,
        businessId: business.id,
        offeringId,
        quotedPrice: toDecimalString(data.quotedPrice)!,
        message: data.message ?? null,
        status: "PENDING",
      })
      .$returningId();

    if (request.status === "OPEN") {
      await this.db.instance
        .update(equipmentServiceRequests)
        .set({ status: "QUOTED" })
        .where(eq(equipmentServiceRequests.id, requestId));
    }

    void notificationServiceInstance.createForUser(request.userId, {
      type: "EQUIPMENT_QUOTE",
      title: "پیشنهاد جدید برای درخواست ماشین",
      message: `برای «${request.title}» پیشنهاد قیمت ثبت شد.`,
      actionUrl: `/equipment/requests/${requestId}`,
      metadata: { requestId, quoteId: inserted.id },
    });

    return this.findQuoteById(inserted.id);
  }

  async acceptQuote(userId: number, quoteId: number) {
    const quote = await this.findQuoteRow(quoteId);
    const request = await this.findRequestRow(quote.requestId);
    if (request.userId !== userId) throw new AppError("دسترسی غیرمجاز.", 403);
    if (quote.status !== "PENDING") throw new AppError("این پیشنهاد قابل پذیرش نیست.", 400);
    if (request.status !== "OPEN" && request.status !== "QUOTED") {
      throw new AppError("این درخواست دیگر باز نیست.", 400);
    }
    if (!quote.businessId) throw new AppError("پیشنهاد بدون کسب‌وکار معتبر نیست.", 400);

    const result = await this.db.instance.transaction(async (tx) => {
      await tx
        .update(equipmentServiceQuotes)
        .set({ status: "ACCEPTED" })
        .where(eq(equipmentServiceQuotes.id, quoteId));
      await tx
        .update(equipmentServiceQuotes)
        .set({ status: "REJECTED" })
        .where(
          and(
            eq(equipmentServiceQuotes.requestId, request.id),
            sql`${equipmentServiceQuotes.id} <> ${quoteId}`,
            eq(equipmentServiceQuotes.status, "PENDING"),
          ),
        );
      await tx
        .update(equipmentServiceRequests)
        .set({ status: "ACCEPTED" })
        .where(eq(equipmentServiceRequests.id, request.id));

      const [insertedOrder] = await tx
        .insert(equipmentServiceOrders)
        .values({
          requestId: request.id,
          quoteId,
          businessId: quote.businessId!,
          requesterUserId: userId,
          providerUserId: quote.providerUserId,
          agreedPrice: quote.quotedPrice,
          status: "PENDING",
        })
        .$returningId();

      return { orderId: insertedOrder.id };
    });

    void notificationServiceInstance.createForUser(quote.providerUserId, {
      type: "EQUIPMENT_QUOTE",
      title: "پیشنهاد شما پذیرفته شد",
      message: `پیشنهاد شما برای «${request.title}» پذیرفته شد.`,
      actionUrl: `/equipment/orders`,
      metadata: { requestId: request.id, quoteId, orderId: result.orderId },
    });

    return {
      orderId: result.orderId,
      requestId: request.id,
      quoteId,
      request: await this.findRequestById(request.id),
    };
  }

  async listMyOrders(userId: number) {
    const rows = await this.db.instance
      .select({
        order: equipmentServiceOrders,
        requestTitle: equipmentServiceRequests.title,
        equipmentKind: equipmentServiceRequests.equipmentKind,
        businessName: businessProfiles.name,
        businessSlug: businessProfiles.slug,
        businessContactPhone: businessProfiles.contactPhone,
      })
      .from(equipmentServiceOrders)
      .innerJoin(equipmentServiceRequests, eq(equipmentServiceOrders.requestId, equipmentServiceRequests.id))
      .innerJoin(businessProfiles, eq(equipmentServiceOrders.businessId, businessProfiles.id))
      .where(
        and(
          isNull(equipmentServiceOrders.deletedAt),
          or(
            eq(equipmentServiceOrders.requesterUserId, userId),
            eq(equipmentServiceOrders.providerUserId, userId),
          ),
        ),
      )
      .orderBy(desc(equipmentServiceOrders.createdAt));

    return rows.map((row) => ({
      ...row.order,
      agreedPrice: row.order.agreedPrice,
      requestTitle: row.requestTitle,
      equipmentKind: row.equipmentKind,
      business: {
        id: row.order.businessId,
        name: row.businessName,
        slug: row.businessSlug,
        contactPhone: row.businessContactPhone,
      },
      role: row.order.requesterUserId === userId ? ("BUYER" as const) : ("PROVIDER" as const),
    }));
  }

  async updateOrderStatus(
    userId: number,
    orderId: number,
    status: "CONFIRMED" | "COMPLETED" | "CANCELLED",
  ) {
    const order = await this.findOrderAccessibleByUser(userId, orderId);
    const isBuyer = order.requesterUserId === userId;

    if (order.status === "COMPLETED" || order.status === "CANCELLED") {
      throw new AppError("این سفارش قابل تغییر وضعیت نیست.", 400);
    }

    if (status === "CONFIRMED") {
      if (isBuyer) throw new AppError("فقط ارائه‌دهنده می‌تواند سفارش را تأیید کند.", 403);
      if (order.status !== "PENDING") throw new AppError("فقط سفارش‌های در انتظار قابل تأیید هستند.", 400);
    }

    if (status === "COMPLETED") {
      if (order.status !== "CONFIRMED" && order.status !== "PENDING") {
        throw new AppError("سفارش در وضعیت مناسب تکمیل نیست.", 400);
      }
    }

    await this.db.instance
      .update(equipmentServiceOrders)
      .set({ status })
      .where(eq(equipmentServiceOrders.id, orderId));

    if (status === "COMPLETED") {
      await this.db.instance
        .update(equipmentServiceRequests)
        .set({ status: "COMPLETED" })
        .where(eq(equipmentServiceRequests.id, order.requestId));
    }

    if (status === "CANCELLED") {
      await this.db.instance
        .update(equipmentServiceRequests)
        .set({ status: "CANCELLED" })
        .where(eq(equipmentServiceRequests.id, order.requestId));
    }

    const notifyUserId = isBuyer ? order.providerUserId : order.requesterUserId;
    const labels = {
      CONFIRMED: "تأیید شد",
      COMPLETED: "تکمیل شد",
      CANCELLED: "لغو شد",
    } as const;
    void notificationServiceInstance.createForUser(notifyUserId, {
      type: "EQUIPMENT_QUOTE",
      title: "به‌روزرسانی سفارش ماشین",
      message: `وضعیت سفارش #${orderId} به «${labels[status]}» تغییر کرد.`,
      actionUrl: `/equipment/orders`,
      metadata: { orderId, status },
    });

    return this.getOrder(userId, orderId);
  }

  async getOrder(userId: number, orderId: number) {
    const order = await this.findOrderAccessibleByUser(userId, orderId);
    const [request] = await this.db.instance
      .select()
      .from(equipmentServiceRequests)
      .where(eq(equipmentServiceRequests.id, order.requestId))
      .limit(1);
    const [business] = await this.db.instance
      .select({
        id: businessProfiles.id,
        name: businessProfiles.name,
        slug: businessProfiles.slug,
        contactPhone: businessProfiles.contactPhone,
      })
      .from(businessProfiles)
      .where(eq(businessProfiles.id, order.businessId))
      .limit(1);

    return {
      ...order,
      requestTitle: request?.title ?? null,
      equipmentKind: request?.equipmentKind ?? null,
      request,
      business: business ?? null,
      role: order.requesterUserId === userId ? ("BUYER" as const) : ("PROVIDER" as const),
    };
  }

  private async findOrderAccessibleByUser(userId: number, orderId: number) {
    const [order] = await this.db.instance
      .select()
      .from(equipmentServiceOrders)
      .where(and(eq(equipmentServiceOrders.id, orderId), isNull(equipmentServiceOrders.deletedAt)))
      .limit(1);

    if (!order) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    if (order.requesterUserId === userId || order.providerUserId === userId) return order;
    throw new AppError("دسترسی غیرمجاز.", 403);
  }

  async rejectQuote(userId: number, quoteId: number) {
    const quote = await this.findQuoteRow(quoteId);
    const request = await this.findRequestRow(quote.requestId);
    if (request.userId !== userId) throw new AppError("دسترسی غیرمجاز.", 403);
    if (quote.status !== "PENDING") throw new AppError("این پیشنهاد قابل رد نیست.", 400);

    await this.db.instance
      .update(equipmentServiceQuotes)
      .set({ status: "REJECTED" })
      .where(eq(equipmentServiceQuotes.id, quoteId));

    return this.findQuoteById(quoteId);
  }

  async withdrawQuote(userId: number, quoteId: number) {
    const quote = await this.findQuoteRow(quoteId);
    if (quote.providerUserId !== userId) throw new AppError("دسترسی غیرمجاز.", 403);
    if (quote.status !== "PENDING") throw new AppError("این پیشنهاد قابل انصراف نیست.", 400);

    await this.db.instance
      .update(equipmentServiceQuotes)
      .set({ status: "WITHDRAWN" })
      .where(eq(equipmentServiceQuotes.id, quoteId));

    return this.findQuoteById(quoteId);
  }

  private async findOwned(id: number, businessId: number) {
    const [row] = await this.db.instance
      .select({
        offering: businessEquipmentOfferings,
        cityName: cities.name,
        provinceName: provinces.name,
        businessName: businessProfiles.name,
        businessSlug: businessProfiles.slug,
      })
      .from(businessEquipmentOfferings)
      .innerJoin(businessProfiles, eq(businessEquipmentOfferings.businessId, businessProfiles.id))
      .leftJoin(cities, eq(businessEquipmentOfferings.cityId, cities.id))
      .leftJoin(provinces, eq(businessEquipmentOfferings.provinceId, provinces.id))
      .where(
        and(
          eq(businessEquipmentOfferings.id, id),
          eq(businessEquipmentOfferings.businessId, businessId),
          isNull(businessEquipmentOfferings.deletedAt),
        ),
      )
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return this.mapOfferingPublic(row.offering, {
      businessName: row.businessName,
      businessSlug: row.businessSlug,
      cityName: row.cityName,
      provinceName: row.provinceName,
      distanceKm: null,
    });
  }

  private async findOwnedRow(userId: number, id: number) {
    const [row] = await this.db.instance
      .select({ offering: businessEquipmentOfferings, ownerUserId: businessProfiles.ownerUserId })
      .from(businessEquipmentOfferings)
      .innerJoin(businessProfiles, eq(businessEquipmentOfferings.businessId, businessProfiles.id))
      .where(and(eq(businessEquipmentOfferings.id, id), isNull(businessEquipmentOfferings.deletedAt)))
      .limit(1);

    if (!row || row.ownerUserId !== userId) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row.offering;
  }

  private async getActiveOfferingRow(id: number) {
    const [row] = await this.db.instance
      .select()
      .from(businessEquipmentOfferings)
      .where(
        and(
          eq(businessEquipmentOfferings.id, id),
          eq(businessEquipmentOfferings.status, "ACTIVE"),
          isNull(businessEquipmentOfferings.deletedAt),
        ),
      )
      .limit(1);

    if (!row) throw new AppError("پیشنهاد ماشین یافت نشد.", 404);
    return row;
  }

  private async findRequestRow(id: number) {
    const [row] = await this.db.instance
      .select()
      .from(equipmentServiceRequests)
      .where(and(eq(equipmentServiceRequests.id, id), isNull(equipmentServiceRequests.deletedAt)))
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private async findRequestById(id: number) {
    return this.hydrateRequest(await this.findRequestRow(id));
  }

  private async hydrateRequest(row: typeof equipmentServiceRequests.$inferSelect) {
    const quotes = await this.db.instance
      .select({
        quote: equipmentServiceQuotes,
        businessName: businessProfiles.name,
        businessSlug: businessProfiles.slug,
      })
      .from(equipmentServiceQuotes)
      .leftJoin(businessProfiles, eq(equipmentServiceQuotes.businessId, businessProfiles.id))
      .where(and(eq(equipmentServiceQuotes.requestId, row.id), isNull(equipmentServiceQuotes.deletedAt)))
      .orderBy(desc(equipmentServiceQuotes.createdAt));

    const location =
      row.cityId != null
        ? await locationServiceInstance.resolveCity(this.db.instance, row.cityId)
        : null;

    return {
      ...row,
      latitude: row.latitude != null ? Number(row.latitude) : null,
      longitude: row.longitude != null ? Number(row.longitude) : null,
      radiusKm: row.radiusKm != null ? Number(row.radiusKm) : null,
      acreageHectares: row.acreageHectares != null ? Number(row.acreageHectares) : null,
      cityName: location?.cityName ?? null,
      provinceName: location?.provinceName ?? null,
      quotes: quotes.map((item) => ({
        ...item.quote,
        quotedPrice: item.quote.quotedPrice,
        businessName: item.businessName,
        businessSlug: item.businessSlug,
      })),
    };
  }

  private async findQuoteRow(id: number) {
    const [row] = await this.db.instance
      .select()
      .from(equipmentServiceQuotes)
      .where(and(eq(equipmentServiceQuotes.id, id), isNull(equipmentServiceQuotes.deletedAt)))
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private async findQuoteById(id: number) {
    return this.findQuoteRow(id);
  }

  private async canProviderSeeRequest(
    userId: number,
    request: Awaited<ReturnType<EquipmentService["hydrateRequest"]>>,
  ) {
    if (request.visibility === "DIRECT") {
      if (!request.targetBusinessId) return false;
      const business = await businessServiceInstance.getActiveEquipmentBusinessForOwner(
        userId,
        request.targetBusinessId,
        request.equipmentKind,
      );
      return Boolean(business);
    }

    const incoming = await this.listIncomingRequests(userId);
    return incoming.some((item) => item.id === request.id);
  }

  private async notifyProvidersOfRequest(
    request: Awaited<ReturnType<EquipmentService["hydrateRequest"]>>,
    requesterUserId: number,
  ) {
    const title =
      request.visibility === "DIRECT"
        ? "درخواست مستقیم ماشین"
        : request.equipmentKind === "DRONE"
          ? "درخواست جدید پهپاد"
          : "درخواست جدید کمباین";
    const message = `برای «${request.title}» درخواست ثبت شد. می‌توانید پیشنهاد بدهید.`;
    const actionUrl = `/equipment/requests/${request.id}`;
    const metadata = { requestId: request.id, visibility: request.visibility, equipmentKind: request.equipmentKind };

    if (request.visibility === "DIRECT" && request.targetBusinessId) {
      const [business] = await this.db.instance
        .select({ ownerUserId: businessProfiles.ownerUserId })
        .from(businessProfiles)
        .where(eq(businessProfiles.id, request.targetBusinessId))
        .limit(1);

      if (business && business.ownerUserId !== requesterUserId) {
        void notificationServiceInstance.createForUser(business.ownerUserId, {
          type: "EQUIPMENT_REQUEST",
          title,
          message,
          actionUrl,
          metadata,
        });
      }
      return;
    }

    const ownerIds = await businessServiceInstance.listActiveEquipmentOwnerUserIds(
      request.equipmentKind,
      requesterUserId,
    );
    await Promise.all(
      ownerIds.map((ownerId) =>
        notificationServiceInstance.createForUser(ownerId, {
          type: "EQUIPMENT_REQUEST",
          title,
          message,
          actionUrl,
          metadata,
        }),
      ),
    );
  }

  private async assertActiveEquipmentProvider(businessId: number, equipmentKind: "DRONE" | "COMBINE") {
    const [row] = await this.db.instance
      .select({ id: businessProfiles.id })
      .from(businessProfiles)
      .where(
        and(
          eq(businessProfiles.id, businessId),
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          or(
            eq(businessProfiles.kind, equipmentKind),
            sql`JSON_CONTAINS(COALESCE(${businessProfiles.equipmentCapabilities}, JSON_ARRAY()), ${`"${equipmentKind}"`})`,
            exists(
              this.db.instance
                .select({ one: sql`1` })
                .from(businessEquipmentOfferings)
                .where(
                  and(
                    eq(businessEquipmentOfferings.businessId, businessProfiles.id),
                    eq(businessEquipmentOfferings.equipmentKind, equipmentKind),
                    eq(businessEquipmentOfferings.status, "ACTIVE"),
                    isNull(businessEquipmentOfferings.deletedAt),
                  ),
                ),
            ),
          ),
        ),
      )
      .limit(1);
    if (!row) throw new AppError("ارائه‌دهنده ماشین یافت نشد.", 404);
  }

  private async assertNotOwnBusiness(userId: number, businessId: number) {
    const [row] = await this.db.instance
      .select({ ownerUserId: businessProfiles.ownerUserId })
      .from(businessProfiles)
      .where(eq(businessProfiles.id, businessId))
      .limit(1);
    if (row?.ownerUserId === userId) {
      throw new AppError("نمی‌توانید برای کسب‌وکار خودتان درخواست ثبت کنید.", 400);
    }
  }

  private async resolveEquipmentTypeId(kind: "DRONE" | "COMBINE") {
    const slug = kind === "DRONE" ? "drone" : "combine";
    const [row] = await this.db.instance
      .select({ id: equipmentTypes.id })
      .from(equipmentTypes)
      .where(and(eq(equipmentTypes.slug, slug), eq(equipmentTypes.isActive, true)))
      .limit(1);
    return row?.id ?? null;
  }

  private mapImages(files: UploadedFileDetails[]): ImageEntry[] {
    return files.map((file) => ({
      path: file.path,
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
    }));
  }

  private resolveOrigin(latitude?: number, longitude?: number) {
    if (latitude == null || longitude == null) return null;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
    return { lat: latitude, lng: longitude };
  }

  private mapOfferingPublic(
    offering: typeof businessEquipmentOfferings.$inferSelect,
    extras: {
      businessName?: string | null;
      businessSlug?: string | null;
      businessPhone?: string | null;
      businessDescription?: string | null;
      cityName?: string | null;
      provinceName?: string | null;
      distanceKm?: number | null;
    },
  ) {
    const images = withDocumentUrls((offering.images as ImageEntry[]) ?? []);
    return enrichListingPromotion({
      id: offering.id,
      businessId: offering.businessId,
      equipmentKind: offering.equipmentKind,
      title: offering.title,
      description: offering.description,
      modes: offering.modes,
      latitude: Number(offering.latitude),
      longitude: Number(offering.longitude),
      provinceId: offering.provinceId,
      cityId: offering.cityId,
      cityName: extras.cityName ?? null,
      provinceName: extras.provinceName ?? null,
      serviceRadiusKm: offering.serviceRadiusKm != null ? Number(offering.serviceRadiusKm) : null,
      pricingBasis: offering.pricingBasis,
      priceRate: offering.priceRate,
      includesOperator: offering.includesOperator,
      isAvailable: offering.isAvailable,
      status: offering.status,
      brand: offering.brand,
      model: offering.model,
      manufactureYear: offering.manufactureYear,
      droneFlightHours: offering.droneFlightHours,
      payloadKg: offering.payloadKg,
      tankCapacityL: offering.tankCapacityL != null ? Number(offering.tankCapacityL) : null,
      coverageHectaresPerHour:
        offering.coverageHectaresPerHour != null ? Number(offering.coverageHectaresPerHour) : null,
      operationTypes: offering.operationTypes ?? [],
      certificationNotes: offering.certificationNotes,
      operatingHours: offering.operatingHours,
      horsepower: offering.horsepower,
      headerWidthM: offering.headerWidthM != null ? Number(offering.headerWidthM) : null,
      supportedCrops: offering.supportedCrops ?? [],
      grainCapacityKg: offering.grainCapacityKg,
      images,
      coverImage: images[0]?.url ?? toPublicStoragePath(images[0]?.path) ?? null,
      businessName: extras.businessName ?? null,
      businessSlug: extras.businessSlug ?? null,
      businessPhone: extras.businessPhone ?? null,
      businessDescription: extras.businessDescription ?? null,
      distanceKm: extras.distanceKm ?? null,
      promotionTier: offering.promotionTier,
      promotionUntil: offering.promotionUntil,
      promotionDiscountPercent: offering.promotionDiscountPercent,
      publishedAt: offering.publishedAt,
      createdAt: offering.createdAt,
      updatedAt: offering.updatedAt,
    });
  }
}

export const equipmentServiceInstance = new EquipmentService(dbServiceInstance);
