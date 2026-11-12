import type { Request } from "express";

import { FileHelpers, fileHelpers, IMAGE_SIZES, createError, Errors } from "@/common";
import { ApiResponse, catchAsync } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { ADMIN_ASSIGN_ROLES, DEFAULT_AVATAR } from "@modules/admin/users/admin-user.constants";
import { AdminUserService, adminUserService } from "@modules/admin/users/admin-user.service";

import type {
  AdjustUserWalletBodyType,
  CreateUserBodyType,
  FindUsersQueryType,
  SetUserWalletCreditLimitBodyType,
  SetUserWalletLockBodyType,
  UpdateUserBodyType,
} from "@modules/admin/users/admin-user.dto";

export class AdminUserController {
  constructor(
    private readonly service: AdminUserService,
    private readonly files: FileHelpers,
  ) {}

  find = catchAsync(async (req, res) => {
    const query = req.validatedQuery as FindUsersQueryType;
    const result = await this.service.find(query);
    res.json(ApiResponse.success(result));
  });

  findOne = catchAsync(async (req, res) => {
    const data = await this.service.findOne(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<CreateUserBodyType>(async (req, res) => {
    const { clearAvatar, ...data } = req.body;
    this.guardPrivilegedRole(req.role, data.role);
    if (data.permissionIds != null && req.role !== "SUPER_ADMIN") {
      throw createError(Errors.Forbidden);
    }
    const avatar = this.resolveAvatar(req, clearAvatar);
    const user = await this.service.create(data, avatar, req.userId!);
    res.status(201).json(ApiResponse.success(user, "کاربر با موفقیت ایجاد شد"));
  });

  update = catchAsync<UpdateUserBodyType>(async (req, res) => {
    const { clearAvatar, ...data } = req.body;
    this.guardPrivilegedRole(req.role, data.role);
    if (data.permissionIds != null && req.role !== "SUPER_ADMIN") {
      throw createError(Errors.Forbidden);
    }
    const avatar = this.resolveAvatar(req, clearAvatar);
    const user = await this.service.update(AdminUtils.parseId(req), data, avatar, req.userId!);
    res.json(ApiResponse.success(user, "کاربر با موفقیت به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data, "کاربر حذف شد"));
  });

  adjustWallet = catchAsync<AdjustUserWalletBodyType>(async (req, res) => {
    const data = await this.service.adjustWallet(AdminUtils.parseId(req), req.body);
    const message = req.body.direction === "credit" ? "کیف پول با موفقیت شارژ شد" : "مبلغ از کیف پول برداشت شد";
    res.json(ApiResponse.success(data, message));
  });

  setWalletCreditLimit = catchAsync<SetUserWalletCreditLimitBodyType>(async (req, res) => {
    const data = await this.service.setWalletCreditLimit(AdminUtils.parseId(req), req.body);
    res.json(ApiResponse.success(data, "سقف اعتبار کیف پول به‌روزرسانی شد"));
  });

  setWalletLock = catchAsync<SetUserWalletLockBodyType>(async (req, res) => {
    const data = await this.service.setWalletLock(AdminUtils.parseId(req), req.body);
    const message = req.body.locked ? "کیف پول قفل شد" : "قفل کیف پول باز شد";
    res.json(ApiResponse.success(data, message));
  });

  createSupportOtp = catchAsync(async (req, res) => {
    const data = await this.service.createSupportOtp(
      req.userId!,
      AdminUtils.parseId(req),
      req.role,
    );
    res.status(201).json(
      ApiResponse.success(
        data,
        "کد ورود پشتیبانی ساخته شد (پیامک ارسال نشد). با شماره کاربر وارد شوید و این کد را بزنید.",
      ),
    );
  });

  private guardPrivilegedRole(actorRole: string | undefined, targetRole: string | undefined) {
    // Only SUPER_ADMIN may grant admin-panel roles (ADMIN, STAFF, SUPER_ADMIN).
    if (targetRole && ADMIN_ASSIGN_ROLES.includes(targetRole) && actorRole !== "SUPER_ADMIN") {
      throw createError(Errors.Forbidden);
    }
  }

  private resolveAvatar(req: Request, clearAvatar?: boolean) {
    const avatarPath = this.files.getFileByField(req, "avatar")?.path;
    if (avatarPath) return avatarPath;
    if (clearAvatar) return DEFAULT_AVATAR;
    return undefined;
  }
}

export const adminUserController = new AdminUserController(adminUserService, fileHelpers);
