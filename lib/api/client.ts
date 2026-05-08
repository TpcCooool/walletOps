import axios from "axios";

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
    console.error("Internal API Error:", error?.response?.data || error.message);
    return Promise.reject(error?.response?.data || error);
  }
);
