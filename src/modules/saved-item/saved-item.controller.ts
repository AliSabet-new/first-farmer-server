import { ApiResponse, catchAsync } from "@/core";

import { savedItemServiceInstance, SavedItemService } from "@modules/saved-item/saved-item.service";
import type {
  SaveEntityBodySchemaType,
  SavedItemCheckQuerySchemaType,
  SavedItemMineQuerySchemaType,
} from "@modules/saved-item/saved-item.dto";

export class SavedItemController {
  constructor(private readonly service: SavedItemService) {}

  check = catchAsync(async (req, res) => {
    const query = req.validatedQuery as SavedItemCheckQuerySchemaType;
    const data = await this.service.check(req.userId!, query);
    res.json(ApiResponse.success(data));
  });

  listMine = catchAsync(async (req, res) => {
    const query = req.validatedQuery as SavedItemMineQuerySchemaType;
    const result = await this.service.listMine(req.userId!, query);
    res.json(ApiResponse.success(result));
  });

  save = catchAsync<SaveEntityBodySchemaType>(async (req, res) => {
    const data = await this.service.save(req.userId!, req.body);
    res.status(201).json(ApiResponse.success(data, "ذخیره شد"));
  });

  unsave = catchAsync<SaveEntityBodySchemaType>(async (req, res) => {
    const data = await this.service.unsave(req.userId!, req.body);
    res.json(ApiResponse.success(data, "از ذخیره‌ها حذف شد"));
  });
}

export const savedItemControllerInstance = new SavedItemController(savedItemServiceInstance);
