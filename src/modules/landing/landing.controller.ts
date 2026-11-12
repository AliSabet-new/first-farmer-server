import { ApiResponse, catchAsync } from "@/core";

import { landingServiceInstance, LandingService } from "@modules/landing/landing.service";
import type { LandingMapMarkersQueryType, LandingQuerySchemaType } from "@modules/landing/landing.dto";

export class LandingController {
  constructor(private readonly service: LandingService) {}

  getHome = catchAsync(async (req, res) => {
    const query = req.validatedQuery as LandingQuerySchemaType;
    const data = await this.service.getHome(query);
    res.json(ApiResponse.success(data));
  });

  getBootstrap = catchAsync(async (_req, res) => {
    const data = await this.service.getBootstrap();
    res.json(ApiResponse.success(data));
  });

  getBelowFold = catchAsync(async (req, res) => {
    const query = (req.validatedQuery ?? {}) as Partial<LandingQuerySchemaType>;
    const data = await this.service.getBelowFold(query);
    res.json(ApiResponse.success(data));
  });

  getCounts = catchAsync(async (_req, res) => {
    const data = await this.service.getCounts();
    res.json(ApiResponse.success(data));
  });

  getBanners = catchAsync(async (_req, res) => {
    const data = await this.service.getBanners();
    res.json(ApiResponse.success({ items: data }));
  });

  getPopups = catchAsync(async (_req, res) => {
    const data = await this.service.getPopups();
    res.json(ApiResponse.success({ items: data }));
  });

  getPromoBanners = catchAsync(async (_req, res) => {
    const data = await this.service.getPromoBanners();
    res.json(ApiResponse.success({ items: data }));
  });

  getAbout = catchAsync(async (_req, res) => {
    const data = await this.service.getAbout();
    res.json(ApiResponse.success({ item: data }));
  });

  getMarketPrices = catchAsync(async (_req, res) => {
    const data = await this.service.getMarketPrices();
    res.json(ApiResponse.success(data));
  });

  getOwnerProducts = catchAsync(async (req, res) => {
    const query = (req.validatedQuery ?? {}) as Partial<LandingQuerySchemaType>;
    const data = await this.service.getOwnerProducts(query.ownerProductLimit ?? 8);
    res.json(ApiResponse.success(data));
  });

  getAds = catchAsync(async (req, res) => {
    const query = (req.validatedQuery ?? {}) as Partial<LandingQuerySchemaType>;
    const data = await this.service.getAds(query.classifiedLimit ?? 8);
    res.json(ApiResponse.success(data));
  });

  getMapPromo = catchAsync(async (_req, res) => {
    const data = await this.service.getMapPromo();
    res.json(ApiResponse.success({ item: data }));
  });

  getMapMarkers = catchAsync(async (req, res) => {
    const query = req.validatedQuery as LandingMapMarkersQueryType;
    const data = await this.service.getMapMarkers(query);
    res.json(ApiResponse.success(data));
  });

  getServices = catchAsync(async (_req, res) => {
    const data = await this.service.getServices();
    res.json(ApiResponse.success(data));
  });

  getNewestSuppliers = catchAsync(async (_req, res) => {
    const data = await this.service.getNewestSuppliers();
    res.json(ApiResponse.success(data));
  });

  getStories = catchAsync(async (_req, res) => {
    const data = await this.service.getStories();
    res.json(ApiResponse.success(data));
  });

  getMedia = catchAsync(async (_req, res) => {
    const data = await this.service.getMedia();
    res.json(ApiResponse.success(data));
  });

  getNews = catchAsync(async (req, res) => {
    const query = (req.validatedQuery ?? {}) as Partial<LandingQuerySchemaType>;
    const data = await this.service.getNews(query.articleLimit ?? 8);
    res.json(ApiResponse.success(data));
  });

  getEvents = catchAsync(async (req, res) => {
    const query = (req.validatedQuery ?? {}) as Partial<LandingQuerySchemaType>;
    const data = await this.service.getEvents(query.eventLimit ?? 4);
    res.json(ApiResponse.success(data));
  });

  getSpecialSales = catchAsync(async (req, res) => {
    const query = (req.validatedQuery ?? {}) as Partial<LandingQuerySchemaType>;
    const data = await this.service.getSpecialSales(query.specialSaleLimit ?? 12);
    res.json(ApiResponse.success(data));
  });

  getHotSearches = catchAsync(async (req, res) => {
    const query = (req.validatedQuery ?? {}) as Partial<LandingQuerySchemaType>;
    const data = await this.service.getHotSearches(query.hotSearchLimit ?? 6);
    res.json(ApiResponse.success(data));
  });
}

export const landingControllerInstance = new LandingController(landingServiceInstance);
