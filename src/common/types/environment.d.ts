declare global {
  namespace NodeJS {
    interface ProcessEnv {
      PORT?: string;
      CLIENT_URL?: string;
      DATABASE_URL: string;
      JWT_REFRESH_TOKEN_SECRET?: string;
      JWT_REFRESH_TOKEN_EXPIRES_IN?: string;
      JWT_ACCESS_TOKEN_SECRET?: string;
      JWT_ACCESS_TOKEN_EXPIRES_IN?: string;
      JWT_REFRESH_TOKEN_SECRET?: string;
      JWT_REFRESH_TOKEN_EXPIRES_IN?: string;
      JWT_OTP_SECRET?: string;
      JWT_OTP_EXPIRES_IN?: string;
      JWT_ALGORITHM?: string;
      JWT_SECRET?: string;
      NODE_ENV?: "development" | "production" | "test";
      FARAZ_SMS_OTP_PATTERN_ID?: string;
      FARAZ_SMS_PROP_PATTERN_ID?: string;
      FARAZ_SMS_ADV_PATTERN_ID?: string;
      FARAZ_SMS_SCHEDULE_PRODUCT?: string;
      FARAZ_SMS_SCHEDULE_ADVERTISE?: string;
      FARAZ_SMS_BULK_ADV_PATTERN_ID?: string;
      FARAZ_SMS_BULK_PRODUCT_PATTERN_ID?: string;
      FARAZ_SMS_BULK_INPUTS_EQUIPMENT_PATTERN_ID?: string;
      FARAZ_SMS_BULK_PRODUCT_SUPPLIER_PATTERN_ID?: string;
      FARAZ_SMS_BULK_NUMBER?: string;
      FARAZ_SMS_API_KEY?: string;
      FARAZ_SMS_NUMBER1?: string;
      FARAZ_SMS_NUMBER2?: string;
      FARAZ_SMS_BASE_URL?: string;
      FARAZ_SMS_SUPPLY_REQUEST_PATTERN_ID?: string;
      FARAZ_SMS_SERVICE_REQUEST_PATTERN_ID?: string;
      /** Must be the string "true" before request-alert SMS is sent. */
      REQUEST_ALERT_SMS_ENABLED?: string;
      REQUEST_ALERT_SMS_FREE_QUOTA?: string;
      REQUEST_ALERT_SMS_PACK_20_TOMAN?: string;
      REQUEST_ALERT_SMS_PACK_50_TOMAN?: string;
      REQUEST_ALERT_SMS_PACK_100_TOMAN?: string;
      WEB_PUSH_VAPID_PUBLIC_KEY?: string;
      WEB_PUSH_VAPID_PRIVATE_KEY?: string;
      WEB_PUSH_VAPID_SUBJECT?: string;
      DATABASE_HOST?: string;
      DATABASE_PORT?: string;
      DATABASE_USERNAME?: string;
      DATABASE_PASSWORD?: string;
      DATABASE_NAME?: string;
      RATE_LIMIT_WINDOW_MS?: string;
      RATE_LIMIT_MAX?: string;
      RATE_LIMIT_MESSAGE?: string;
      DOMAIN: string;
      DEFAULT_CITY_ID?: string;
      ARVAN_VOD_API_KEY?: string;
      ARVAN_VOD_GENERAL_CHANNEL_ID?: string;
      ARVAN_VOD_ADVERTISEMENT_CHANNEL_ID?: string;
      ARVAN_VOD_PRODUCTS_CHANNEL_ID?: string;
      /** @deprecated Use ARVAN_VOD_GENERAL_CHANNEL_ID */
      ARVAN_VOD_CHANNEL_ID?: string;
      ARVAN_VOD_BASE_URL?: string;
      SEP_TERMINAL_ID?: string;
      SEP_TOKEN_URL?: string;
      SEP_VERIFY_URL?: string;
      SEP_SEND_TOKEN_URL?: string;
      SEP_CALLBACK_URL?: string;
      SEP_AMOUNT_MULTIPLIER?: string;
      PAYMENT_PROXY_SECRET?: string;
      ZOHAL_API_KEY?: string;
      ZOHAL_BASE_URL?: string;
    }
  }
}

export {};
