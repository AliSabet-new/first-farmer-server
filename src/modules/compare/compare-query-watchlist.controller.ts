import { ApiResponse, catchAsync } from "@/core";

import {
  compareQueryWatchlistServiceInstance,
  CompareQueryWatchlistService,
} from "@modules/compare/compare-query-watchlist.service";
import type {
  CompareQueryWatchlistAddSchemaType,
  CompareQueryWatchlistPatchSchemaType,
} from "@modules/compare/compare-query-watchlist.dto";

export class CompareQueryWatchlistController {
  constructor(private readonly service: CompareQueryWatchlistService) {}

  list = catchAsync(async (req, res) => {
    const data = await this.service.list(req.userId!);
    res.json(ApiResponse.success(data));
  });

  add = catchAsync(async (req, res) => {
    const body = req.body as CompareQueryWatchlistAddSchemaType;
    const data = await this.service.add(req.userId!, body);
    res.json(ApiResponse.success(data));
  });

  remove = catchAsync(async (req, res) => {
    const id = Number(req.params.id);
    const data = await this.service.remove(req.userId!, id);
    res.json(ApiResponse.success(data));
  });

  patchNotify = catchAsync(async (req, res) => {
    const id = Number(req.params.id);
    const body = req.body as CompareQueryWatchlistPatchSchemaType;
    const data = await this.service.patchNotify(req.userId!, id, body);
    res.json(ApiResponse.success(data));
  });
}

export const compareQueryWatchlistControllerInstance = new CompareQueryWatchlistController(
  compareQueryWatchlistServiceInstance,
);
