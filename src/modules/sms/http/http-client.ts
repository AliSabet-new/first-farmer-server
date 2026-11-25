import axios from "axios";

import { FARAZ_SMS_BASE_URL, FARAZ_SMS_API_KEY } from "@/common/constants";

class HttpClient {
  private BASE_URL: string;
  private API_KEY: string;

  constructor() {
    this.BASE_URL = FARAZ_SMS_BASE_URL.replace(/\/$/, "");
    this.API_KEY = FARAZ_SMS_API_KEY;
  }

  public smsApi = () => {
    return axios.create({
      // Full endpoint URL (no trailing slash). Callers must post "" not "/".
      baseURL: this.BASE_URL,
      timeout: 20_000,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        apikey: this.API_KEY,
      },
    });
  };
}

export const httpClientInstance = new HttpClient();
export { HttpClient };
