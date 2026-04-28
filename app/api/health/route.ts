import { corsJson, corsPreflight } from "@/lib/api/cors";

export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}

export async function GET(request: Request) {
  return corsJson(request, {
    ok: true,
    service: "web3-contract-dashboard",
  });
}
