/**
 * 前端 API 客户端模块 — 内部 API 请求与错误规范化
 * Frontend API Client Module — Internal API requests and error normalization
 *
 * 这个模块封装了前端与 Next.js 自身 API 路由 (/api/*) 的通信逻辑，
 * 提供统一的 axios 实例和错误格式化方法，确保前端对错误信息的处理方式一致。
 * This module encapsulates the communication logic between the frontend and
 * Next.js own API routes (/api/*), providing a unified axios instance and
 * error formatting methods to ensure consistent error handling on the frontend.
 *
 * 主要功能：
 * Main features:
 *  1. 提供内部专用的 axios 客户端实例（baseURL 固定为 /api）
 *     Provides a dedicated internal axios client instance (baseURL fixed to /api)
 *  2. 统一拦截并规范化后端返回的错误结构
 *     Uniformly intercepts and normalizes error structures returned by the backend
 *  3. 自动剥离 axios 响应包装层，直接返回 response.data
 *     Automatically strips the axios response wrapper and returns response.data directly
 *  4. 适用于所有前端组件的内部 API 调用场景
 *     Suitable for all internal API call scenarios in frontend components
 */

import axios from "axios";

/**
 * API 错误负载类型定义 — 接口返回的结构化错误信息
 * API Error Payload Type Definition — Structured error info returned by the endpoint
 *
 * 用于标准化后端 API 返回的错误对象结构，前端可根据不同字段做差异化展示。
 * Used to standardize the structure of error objects returned by the backend API,
 * the frontend can display differently based on different fields.
 */
type ApiErrorPayload = {
  code?: string;      // 错误码，例如 'UNAUTHORIZED' / Error code, e.g. 'UNAUTHORIZED'
  error?: string;     // 简短的错误类型描述 / Short error type description
  hint?: string;      // 给用户的补充提示信息 / Supplementary hint for the user
  message?: string;   // 详细的错误描述信息 / Detailed error description
  requestId?: string; // 请求追踪ID，用于排查线上问题 / Request trace ID for troubleshooting production issues
};

/**
 * 规范化 API 错误信息 — 将任意异常转换为统一结构
 * Normalize API Error — Convert any exception into a unified structure
 *
 * 将 axios 原生的错误对象或未知异常，统一转换成结构化的错误对象，
 * 提取后端返回的具体错误信息（如 message、hint、requestId），方便前端统一展示。
 * Converts native axios error objects or unknown exceptions into a structured
 * error object, extracting specific error info from the backend (such as message,
 * hint, requestId) for unified frontend display.
 *
 * @param error 捕获到的异常对象（可能是 AxiosError 或普通 Error）
 *              Caught exception object (may be AxiosError or regular Error)
 * @returns 标准化后的错误对象 { message, status?, payload? }
 *          Normalized error object { message, status?, payload? }
 */
function normalizeApiError(error: unknown) {
  // 如果是 Axios 抛出的请求错误
  if (axios.isAxiosError<ApiErrorPayload>(error)) {
    const payload = error.response?.data;

    // 按优先级提取基础错误信息：后端明确的message > 后端简单的error > axios自身的message > 默认提示
    const baseMessage =
      payload?.message ||
      payload?.error ||
      error.message ||
      "Internal API request failed";

    // 收集补充信息：如果有提示信息(hint)或请求ID(requestId)，则拼接到一起
    const details = [
      payload?.hint,
      payload?.requestId ? `Request ID: ${payload.requestId}` : undefined,
    ].filter(Boolean); // filter(Boolean) 会过滤掉数组中的 undefined 和 null

    // 如果有补充信息，则拼接到基础信息后面
    const message =
      details.length > 0 ? `${baseMessage} ${details.join(" ")}` : baseMessage;

    return {
      message,                      // 最终呈现给用户的错误文案 / Final error text shown to the user
      status: error.response?.status, // HTTP 状态码，如 401, 500 / HTTP status code, e.g. 401, 500
      payload,                      // 后端返回的原始错误数据，供特殊逻辑判断使用
                                    // Raw error data from backend, used for special logic
    };
  }

  // 如果不是网络请求错误（比如代码执行出错），则直接提取 Error 的 message
  return {
    message: error instanceof Error ? error.message : "Internal API request failed",
  };
}

/**
 * 前端内部 API 客户端实例 — 专用于请求 Next.js /api/* 路由
 * Frontend Internal API Client Instance — For requesting Next.js /api/* routes exclusively
 *
 * 所有的内部 API 请求都应该使用此实例，确保统一的基础路径、超时时间和错误处理。
 * 该实例会自动剥离 axios 的响应包装，成功时直接返回 response.data，
 * 失败时抛出 normalizeApiError 处理后的标准化错误对象。
 * All internal API requests should use this instance to ensure a unified base
 * path, timeout, and error handling. This instance automatically strips the
 * axios response wrapper: on success it returns response.data directly, and
 * on failure it throws a standardized error object processed by normalizeApiError.
 */
export const internalApi = axios.create({
  baseURL: "/api",      // 所有请求自动加上 /api 前缀 / All requests auto-prefixed with /api
  timeout: 60000,       // 请求超时 60 秒（Web3 节点请求可能较慢）
                        // Request timeout 60 seconds (Web3 node requests may be slow)
  headers: {
    "Content-Type": "application/json",
  },
});

/**
 * 响应拦截器配置 — 统一处理 internalApi 的成功与失败响应
 * Response Interceptor Configuration — Handle success and failure responses for internalApi uniformly
 *
 * 成功时剥离 axios 包装层，直接返回核心数据（response.data）；
 * 失败时使用 normalizeApiError 格式化错误后再次抛出。
 * On success, strips the axios wrapper and returns the core data (response.data);
 * on failure, formats the error with normalizeApiError before re-throwing.
 */
internalApi.interceptors.response.use(
  // 请求成功时：直接剥离 axios 的包装层，返回核心数据 (response.data)
  (response) => response.data,

  // 请求失败时：拦截错误，使用 normalizeApiError 格式化后再次抛出
  (error) => {
    return Promise.reject(normalizeApiError(error));
  }
);
