import { NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { apiError, createRequestId } from "@/lib/api/response";

type WatchlistRow = {
  address: string;
  label: string;
  added_at: string;
};

function mapWatchlistRow(row: WatchlistRow) {
  return {
    address: row.address,
    label: row.label,
    addedAt: Date.parse(row.added_at),
  };
}

export async function GET() {
  const requestId = createRequestId();

  if (!hasSupabaseEnv()) {
    return apiError(
      {
        code: "SUPABASE_NOT_CONFIGURED",
        message: "Supabase environment is not configured.",
        requestId,
      },
      503,
    );
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return apiError(
      {
        code: "UNAUTHORIZED",
        message: "Authentication required.",
        requestId,
      },
      401,
    );
  }

  const { data, error } = await supabase
    .from("wallet_watchlist")
    .select("address, label, added_at")
    .eq("user_id", user.id)
    .order("added_at", { ascending: false });

  if (error) {
    return apiError(
      {
        code: "WATCHLIST_FETCH_FAILED",
        message: error.message,
        requestId,
      },
      500,
    );
  }

  return NextResponse.json({
    requestId,
    wallets: ((data || []) as WatchlistRow[]).map(mapWatchlistRow),
  });
}

export async function POST(request: Request) {
  const requestId = createRequestId();

  if (!hasSupabaseEnv()) {
    return apiError(
      {
        code: "SUPABASE_NOT_CONFIGURED",
        message: "Supabase environment is not configured.",
        requestId,
      },
      503,
    );
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return apiError(
      {
        code: "UNAUTHORIZED",
        message: "Authentication required.",
        requestId,
      },
      401,
    );
  }

  const body = (await request.json()) as { address?: string; label?: string };
  const addressInput = body.address?.trim() || "";
  const labelInput = body.label?.trim() || "Watch Wallet";

  if (!isAddress(addressInput)) {
    return apiError(
      {
        code: "INVALID_ADDRESS",
        message: "Invalid address format.",
        requestId,
      },
      400,
    );
  }

  if (!labelInput) {
    return apiError(
      {
        code: "INVALID_LABEL",
        message: "Label cannot be empty.",
        requestId,
      },
      400,
    );
  }

  const address = getAddress(addressInput);
  const { data, error } = await supabase
    .from("wallet_watchlist")
    .insert({
      user_id: user.id,
      address,
      label: labelInput,
    })
    .select("address, label, added_at")
    .single();

  if (error) {
    if (error.code === "23505") {
      return apiError(
        {
          code: "DUPLICATE_WALLET",
          message: "Wallet is already in your watchlist.",
          requestId,
        },
        409,
      );
    }

    return apiError(
      {
        code: "WATCHLIST_CREATE_FAILED",
        message: error.message,
        requestId,
      },
      500,
    );
  }

  return NextResponse.json(
    {
      requestId,
      wallet: mapWatchlistRow(data as WatchlistRow),
    },
    { status: 201 },
  );
}
