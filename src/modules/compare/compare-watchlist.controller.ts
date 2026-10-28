import { ApiResponse, catchAsync } from "@/core";

import {
  compareWatchlistServiceInstance,
  CompareWatchlistService,
} from "@modules/compare/compare-watchlist.service";
import type {
  CompareWatchlistAddSchemaType,
  CompareWatchlistPatchSchemaType,
} from "@modules/compare/compare-watchlist.dto";

export class CompareWatchlistController {
  constructor(private readonly service: CompareWatchlistService) {}

  list = catchAsync(async (req, res) => {
    const data = await this.service.list(req.userId!);
    res.json(ApiResponse.success(data));
  });

  add = catchAsync(async (req, res) => {
    const body = req.body as CompareWatchlistAddSchemaType;
    const data = await this.service.add(req.userId!, body);
    res.json(ApiResponse.success(data));
  });

  remove = catchAsync(async (req, res) => {
    const trackedItemId = Number(req.params.trackedItemId);
    const data = await this.service.remove(req.userId!, trackedItemId);
    res.json(ApiResponse.success(data));
  });

  patchNotify = catchAsync(async (req, res) => {
    const trackedItemId = Number(req.params.trackedItemId);
    const body = req.body as CompareWatchlistPatchSchemaType;
    const data = await this.service.patchNotify(req.userId!, trackedItemId, body);
    res.json(ApiResponse.success(data));
  });
}

export const compareWatchlistControllerInstance = new CompareWatchlistController(
  compareWatchlistServiceInstance,
);
