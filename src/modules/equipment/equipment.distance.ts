/** Earth radius in kilometers for Haversine distance. */
const EARTH_RADIUS_KM = 6371;

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** SQL fragment expression for Haversine distance (km) against named lat/lng columns. */
export function haversineSqlExpression(lat: number, lng: number, latColumn: string, lngColumn: string) {
  return `(${EARTH_RADIUS_KM} * acos(
    LEAST(1, GREATEST(-1,
      cos(radians(${lat})) * cos(radians(${latColumn})) * cos(radians(${lngColumn}) - radians(${lng}))
      + sin(radians(${lat})) * sin(radians(${latColumn}))
    ))
  ))`;
}

export function roundDistanceKm(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
