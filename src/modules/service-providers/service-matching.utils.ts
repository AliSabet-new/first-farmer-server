import { parseStringArray } from "@/common";
import type { ServiceCategory } from "@/config/schema/enums";
import { haversineKm, parseCoord } from "@modules/service-providers/service-geo.utils";

export type ServiceProviderMatchProfile = {
  serviceProfileId: number;
  categories: ServiceCategory[];
  coverageProvinceIds: number[];
  coverageNationwide: boolean;
  defaultServiceRadiusKm: number | null;
  cityId: number | null;
  provinceId: number | null;
  latitude: number | null;
  longitude: number | null;
};

export function buildServiceMatchProfile(input: {
  serviceProfileId: number;
  categories?: unknown;
  coverageProvinceIds?: unknown;
  coverageNationwide?: boolean | null;
  defaultServiceRadiusKm?: number | null;
  cityId?: number | null;
  provinceId?: number | null;
  latitude?: string | number | null;
  longitude?: string | number | null;
}): ServiceProviderMatchProfile {
  return {
    serviceProfileId: input.serviceProfileId,
    categories: parseStringArray(input.categories) as ServiceCategory[],
    coverageProvinceIds: Array.isArray(input.coverageProvinceIds)
      ? input.coverageProvinceIds.map(Number).filter((n) => Number.isFinite(n))
      : parseStringArray(input.coverageProvinceIds)
          .map(Number)
          .filter((n) => Number.isFinite(n)),
    coverageNationwide: Boolean(input.coverageNationwide),
    defaultServiceRadiusKm: input.defaultServiceRadiusKm ?? null,
    cityId: input.cityId ?? null,
    provinceId: input.provinceId ?? null,
    latitude: parseCoord(input.latitude),
    longitude: parseCoord(input.longitude),
  };
}

export function providerMatchesOpenRequest(
  provider: ServiceProviderMatchProfile,
  request: {
    category: ServiceCategory;
    provinceId: number | null;
    cityId?: number | null;
    jobLatitude: number | null;
    jobLongitude: number | null;
    maxRadiusKm?: number;
  },
): boolean {
  if (!provider.categories.includes(request.category)) return false;
  if (provider.coverageNationwide) return true;
  if (request.provinceId != null && provider.coverageProvinceIds.includes(request.provinceId)) {
    return true;
  }
  if (
    request.cityId != null &&
    provider.cityId != null &&
    request.cityId === provider.cityId
  ) {
    return true;
  }
  const radius = request.maxRadiusKm ?? provider.defaultServiceRadiusKm ?? 80;
  if (
    request.jobLatitude != null &&
    request.jobLongitude != null &&
    provider.latitude != null &&
    provider.longitude != null
  ) {
    return (
      haversineKm(request.jobLatitude, request.jobLongitude, provider.latitude, provider.longitude) <=
      radius
    );
  }
  return false;
}
