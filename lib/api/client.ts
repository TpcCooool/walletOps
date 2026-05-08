import axios from "axios";

type ApiErrorPayload = {
  error?: string;
  message?: string;
};

function normalizeApiError(error: unknown) {
  if (axios.isAxiosError<ApiErrorPayload>(error)) {
    const payload = error.response?.data;
    const message =
      payload?.error ||
      payload?.message ||
      error.message ||
      "Internal API request failed";

    return {
      message,
      status: error.response?.status,
      payload,
    };
  }

  return {
    message: error instanceof Error ? error.message : "Internal API request failed",
  };
}

/**
 * Client-side API Client for our internal Next.js API routes
 */
export const internalApi = axios.create({
  baseURL: "/api",
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

internalApi.interceptors.response.use(
  (response) => response.data,
  (error) => {
    return Promise.reject(normalizeApiError(error));
  }
);
