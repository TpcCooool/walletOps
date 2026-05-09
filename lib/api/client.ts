import axios from "axios";

type ApiErrorPayload = {
  code?: string;
  error?: string;
  hint?: string;
  message?: string;
  requestId?: string;
};

function normalizeApiError(error: unknown) {
  if (axios.isAxiosError<ApiErrorPayload>(error)) {
    const payload = error.response?.data;
    const baseMessage =
      payload?.message ||
      payload?.error ||
      error.message ||
      "Internal API request failed";
    const details = [
      payload?.hint,
      payload?.requestId ? `Request ID: ${payload.requestId}` : undefined,
    ].filter(Boolean);
    const message =
      details.length > 0 ? `${baseMessage} ${details.join(" ")}` : baseMessage;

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
