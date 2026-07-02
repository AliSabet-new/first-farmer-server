import { ApiResponse, catchAsync } from "@/core";

import { locationServiceInstance, LocationService } from "@modules/location/location.service";

import type { CityListQuerySchemaType, PlaceSearchQuerySchemaType } from "@modules/location/location.dto";

export class LocationController {
  constructor(private readonly locationService: LocationService) {}

  listProvinces = catchAsync(async (_req, res) => {
    const data = await this.locationService.listProvinces();
    res.status(200).json(ApiResponse.success(data, "فهرست استان‌ها"));
  });

  listCities = catchAsync(async (req, res) => {
    const query = req.validatedQuery as CityListQuerySchemaType;
    const data = await this.locationService.listCities(query);
    res.status(200).json(ApiResponse.success(data, "فهرست شهرها"));
  });

  searchPlaces = catchAsync(async (req, res) => {
    const query = req.validatedQuery as PlaceSearchQuerySchemaType;
    const data = await this.locationService.searchPlaces(query);
    res.status(200).json(ApiResponse.success(data, "فهرست مکان‌ها"));
  });
}

export const locationControllerInstance = new LocationController(locationServiceInstance);
