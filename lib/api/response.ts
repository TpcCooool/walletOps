import { NextResponse } from "next/server";

export type ApiErrorBody = {
  code: string;
  message: string;
  hint?: string;
  requestId: string;
};

export function createRequestId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function apiError(
  body: Omit<ApiErrorBody, "requestId"> & { requestId?: string },
  status = 400,
) {
  const payload: ApiErrorBody = {
    requestId: body.requestId ?? createRequestId(),
    code: body.code,
    message: body.message,
    hint: body.hint,
  };

  return NextResponse.json(payload, { status });
}

export function withRequestId<T extends Record<string, unknown>>(
  requestId: string,
  body: T,
) {
  return NextResponse.json({
    requestId,
    ...body,
  });
}
