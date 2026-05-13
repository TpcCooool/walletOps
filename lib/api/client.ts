import axios from "axios";

/**
 * 接口返回的错误负载类型定义
 * 用于标准化后端返回的错误信息结构
 */
type ApiErrorPayload = {
  code?: string;      // 错误码，例如 'UNAUTHORIZED'
  error?: string;     // 简短的错误类型描述
  hint?: string;      // 给用户的补充提示信息
  message?: string;   // 详细的错误描述信息
  requestId?: string; // 请求追踪ID，用于排查线上问题
};

/**
 * 规范化 API 错误信息
 * 将 axios 原生的错误对象或未知错误，统一转换成结构化的错误对象
 * 提取后端返回的具体错误信息，方便前端统一展示
 * 
 * @param error 捕获到的异常对象
 * @returns 标准化后的错误对象 { message, status?, payload? }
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
      message,                      // 最终呈现给用户的错误文案
      status: error.response?.status, // HTTP 状态码，如 401, 500
      payload,                      // 后端返回的原始错误数据，供特殊逻辑判断使用
    };
  }

  // 如果不是网络请求错误（比如代码执行出错），则直接提取 Error 的 message
  return {
    message: error instanceof Error ? error.message : "Internal API request failed",
  };
}

/**
 * 前端使用的内部 API 客户端实例
 * 专门用于请求 Next.js 自身的 API 路由 (/api/*)
 */
export const internalApi = axios.create({
  baseURL: "/api",      // 所有的请求都会自动加上 /api 前缀
  timeout: 60000,       // 请求超时时间设为 60 秒（Web3 节点请求有时会比较慢）
  headers: {
    "Content-Type": "application/json",
  },
});

/**
 * 响应拦截器
 * 统一处理所有 internalApi 的响应结果
 */
internalApi.interceptors.response.use(
  // 请求成功时：直接剥离 axios 的包装层，返回核心数据 (response.data)
  (response) => response.data,
  
  // 请求失败时：拦截错误，使用 normalizeApiError 格式化后再次抛出
  (error) => {
    return Promise.reject(normalizeApiError(error));
  }
);

