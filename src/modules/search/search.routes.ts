import { Router } from "express";

import { validate } from "@/core";

import { searchControllerInstance } from "@modules/search/search.controller";
import { SearchQuerySchema } from "@modules/search/search.dto";

const router = Router();

router.get("/suggestions", searchControllerInstance.getSuggestions);
router.get("/", validate({ query: SearchQuerySchema }), searchControllerInstance.search);

export { router as searchRoutes };
