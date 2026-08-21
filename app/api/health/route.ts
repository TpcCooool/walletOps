/**
 * health route — 健康检查 API
 * health route — health check API endpoint

 * 这个路由只用于提供服务是否正常的简单状态返回，是整个应用的基础监控接口。
 * This route provides a simple status response to indicate if the service is healthy.
 * 主要用于：
 * Primarily used for:
 *  1. 探针 / 监控系统检测（ping 检查）
 *     Probe / monitoring system detection (ping check)
 *  2. 应用启动后快速验证可用性
 *     Quick availability verification after app startup
 *  3. 生产环境中的基础健康检查
 *     Basic health check in production environments
 *
 * 响应格式固定为 JSON，包含 `ok` 状态和 `service` 字段。
 * Response format is fixed as JSON, containing `ok` status and `service` field.
 *
 * 部署时可以配合 Cloudflare Worker / Vercel / Railway 等部署平台使用。
 * Can be used with Cloudflare Worker / Vercel / Railway etc. deployment platforms.
 */

import { corsJson, corsPreflight } from "@/lib/api/cors";

/**
 * OPTIONS 请求处理 — 预检请求（CORS 预检）
 * OPTIONS request handler — CORS preflight request
 *
 * 处理所有跨域 OPTIONS 请求，允许 GET/POST 等方法通过。
 * Handles all cross-origin OPTIONS requests, allowing GET/POST etc. methods.
 */
export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}

/**
 * GET 请求处理 — 返回健康状态
 * GET request handler — return health status
 *
 * 返回固定 JSON 格式：
 * Returns fixed JSON format:
 * {
 *   ok: true,
 *   service: "web3-contract-dashboard"
 * }
 * 这个接口不接受任何参数，始终返回成功状态。
 * This interface accepts no parameters and always returns success status.
 */
export async function GET(request: Request) {
  return corsJson(request, {
    ok: true,
    service: "web3-contract-dashboard",
  });
}
