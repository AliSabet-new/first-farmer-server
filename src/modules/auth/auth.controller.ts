import { catchAsync, ApiResponse } from "@/core";
import { DOMAIN, JWT_ACCESS_EXPIRES_IN_MS, JWT_REFRESH_EXPIRES_IN_MS, REFRESH_COOKIE_PATH } from "@/common";

import { authServiceInstance, AuthService } from "@modules/auth/auth.service";

import type { LogoutSchemaType, OtpLoginSchemaType, VerifyOtpSchemaType } from "@modules/auth/auth.dto";

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private getBaseCookieOptions() {
    const isProduction = process.env.NODE_ENV === "production";
    return {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? ("none" as const) : ("lax" as const),
      ...(isProduction ? { domain: DOMAIN } : {}),
    };
  }

  otpLogin = catchAsync<OtpLoginSchemaType>(async (req, res) => {
    const { phone, intent, ip, meta, userAgent } = req.body;

    const token = await this.authService.otpLogin({ phone, intent, ip, meta, userAgent });

    res.status(200).json(ApiResponse.success({ token }, "کد ورود برای شما ارسال شد"));
  });

  otpVerfiy = catchAsync<VerifyOtpSchemaType>(async (req, res) => {
    const { accessToken, refreshToken, intent, meta } = await this.authService.otpVerify(req.body);

    const baseCookieOptions = this.getBaseCookieOptions();

    res
      .cookie("x-auth-access", accessToken, {
        ...baseCookieOptions,
        maxAge: JWT_ACCESS_EXPIRES_IN_MS,
      })
      .cookie("x-auth-refresh", refreshToken, {
        ...baseCookieOptions,
        maxAge: JWT_REFRESH_EXPIRES_IN_MS,
        path: REFRESH_COOKIE_PATH,
      })
      .status(200)
      .json(ApiResponse.success({ intent, meta }, "ورود با موفقیت انجام شد"));
  });

  logout = catchAsync<LogoutSchemaType>(async (req, res) => {
    await this.authService.logout({
      userId: req.userId!,
      refreshToken: req.cookies["x-auth-refresh"],
      ip: req.body.ip,
      userAgent: req.body.userAgent,
    });

    const clearCookieOptions = {
      ...this.getBaseCookieOptions(),
      maxAge: 0,
      expires: new Date(0),
    };

    res
      .cookie("x-auth-refresh", "", {
        ...clearCookieOptions,
        path: REFRESH_COOKIE_PATH,
      })
      .cookie("x-auth-access", "", {
        ...clearCookieOptions,
        path: "/",
      });

    res.status(200).json(ApiResponse.success(null, "خروج با موفقیت انجام شد"));
  });

  refresh = catchAsync(async (req, res) => {
    const refreshToken = req.cookies["x-auth-refresh"];
    const { accessToken } = await this.authService.refreshAccessToken(refreshToken);

    res
      .cookie("x-auth-access", accessToken, {
        ...this.getBaseCookieOptions(),
        maxAge: JWT_ACCESS_EXPIRES_IN_MS,
      })
      .status(200)
      .json(ApiResponse.success({ accessToken }, "توکن دسترسی با موفقیت بروزرسانی شد"));
  });
}

export const authController = new AuthController(authServiceInstance);
