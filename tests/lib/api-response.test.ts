import { describe, expect, it } from "vitest";
import { apiError, createRequestId, withRequestId } from "@/lib/api/response";

describe("api response helpers", () => {
  it("createRequestId returns non-empty id", () => {
    const requestId = createRequestId();
    expect(requestId.length).toBeGreaterThan(8);
    expect(requestId.includes("-")).toBe(true);
  });

  it("apiError builds structured error payload", async () => {
    const response = apiError(
      {
        code: "INVALID_ADDRESS",
        message: "Invalid address format.",
        hint: "Use checksummed address.",
      },
      400,
    );

    const payload = (await response.json()) as Record<string, string>;
    expect(response.status).toBe(400);
    expect(payload.code).toBe("INVALID_ADDRESS");
    expect(payload.message).toBe("Invalid address format.");
    expect(payload.hint).toBe("Use checksummed address.");
    expect(payload.requestId).toBeTruthy();
  });

  it("withRequestId attaches requestId to response body", async () => {
    const response = withRequestId("req-1", { ok: true, value: 1 });
    const payload = (await response.json()) as Record<string, unknown>;

    expect(payload.requestId).toBe("req-1");
    expect(payload.ok).toBe(true);
    expect(payload.value).toBe(1);
  });
});
