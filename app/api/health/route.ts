export async function GET() {
  return Response.json({
    ok: true,
    service: "web3-contract-dashboard",
  });
}
