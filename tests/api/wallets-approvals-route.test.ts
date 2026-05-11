import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/wallets/[address]/approvals/route";

describe("GET /api/wallets/[address]/approvals", () => {
  it("returns 400 for invalid address", async () => {
    const response = await GET(new Request("http://localhost/api"), {
      params: Promise.resolve({ address: "invalid" }),
    });
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload.code).toBe("INVALID_ADDRESS");
    expect(payload.message).toBe("Invalid address format.");
  });
});
