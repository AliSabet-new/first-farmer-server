import { catchAsync, ApiResponse } from "@/core";
import { FileHelpers, fileHelpers } from "@/common";

import { userServiceInstance, UserService } from "@modules/user/user.service";

import type { UserProfileQuerySchemaType, UserUpdateSchemaType } from "@modules/user/user.dto";

export class UserController {
  constructor(
    private readonly userService: UserService,
    private readonly files: FileHelpers,
  ) {}

  profile = catchAsync<unknown, unknown, UserProfileQuerySchemaType>(async (req, res) => {
    const { type = "full" } = (req.validatedQuery as UserProfileQuerySchemaType | undefined) ?? {
      type: "full",
    };
    const profileDetail = await this.userService.profile(req.userId!, type);
    res.status(200).json(ApiResponse.success(profileDetail, "اطلاعات با موفقیت یافت شد"));
  });

  update = catchAsync<UserUpdateSchemaType>(async (req, res) => {
    const { firstName, lastName, email, responseStatus, smsNotificationsEnabled } = req.body;
    const avatar = this.files.getFileByField(req, "avatar")?.path;

    const updatedUser = await this.userService.update({
      userId: req.userId!,
      data: { firstName, lastName, email, avatar, responseStatus, smsNotificationsEnabled },
    });

    res.status(200).json(ApiResponse.success(updatedUser, "اطلاعات با موفقیت به‌روز شد"));
  });
}

export const userControllerInstance = new UserController(userServiceInstance, fileHelpers);
