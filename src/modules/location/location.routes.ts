import { Router } from "express";

import { validate } from "@/core";

import { locationControllerInstance } from "@modules/location/location.controller";
import { CityListQuerySchema, PlaceSearchQuerySchema } from "@modules/location/location.dto";

const router = Router();

router.get("/provinces", locationControllerInstance.listProvinces);
router.get("/places", validate({ query: PlaceSearchQuerySchema }), locationControllerInstance.searchPlaces);
router.get("/cities", validate({ query: CityListQuerySchema }), locationControllerInstance.listCities);

export { router as locationRoutes };
