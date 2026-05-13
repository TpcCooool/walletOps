import { NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";
import { hasLocalAdminSession } from "@/lib/auth/local-admin";
import {
  deleteLocalWatchlistWallet,
  updateLocalWatchlistWallet,
} from "@/lib/auth/local-watchlist";
import { hasSupabaseEnv, isEmailAllowed } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { apiError, createRequestId } from "@/lib/api/response";

type RouteContext = {
  params: Promise<{ address: string }>;
};

async function getAuthenticatedUser(requestId: string) {
  if (!hasSupabaseEnv()) {
    return {
      errorResponse: apiError(
        {
          code: "SUPABASE_NOT_CONFIGURED",
          message: "Supabase environment is not configured.",
          requestId,
        },
        503,
      ),
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      errorResponse: apiError(
        {
          code: "UNAUTHORIZED",
          message: "Authentication required.",
          requestId,
        },
        401,
      ),
    };
  }

  if (!user.email || !isEmailAllowed(user.email)) {
    await supabase.auth.signOut();
    return {
      errorResponse: apiError(
        {
          code: "EMAIL_NOT_ALLOWED",
          message: "This email is not allowed to access the watchlist.",
          requestId,
        },
        403,
      ),
    };
  }

  return { supabase, user };
}

export async function DELETE(_request: Request, context: RouteContext) {
  const requestId = createRequestId();
  const { address } = await context.params;
  if (!isAddress(address)) {
    return apiError(
      {
        code: "INVALID_ADDRESS",
        message: "Invalid address format.",
        requestId,
      },
      400,
    );
  }

  const normalizedAddress = getAddress(address);

  if (hasLocalAdminSession(_request)) {
    deleteLocalWatchlistWallet(normalizedAddress);
    return NextResponse.json({
      requestId,
      ok: true,
    });
  }

  const auth = await getAuthenticatedUser(requestId);
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const { error } = await auth.supabase
    .from("wallet_watchlist")
    .delete()
    .eq("user_id", auth.user.id)
    .eq("address", normalizedAddress);

  if (error) {
    return apiError(
      {
        code: "WATCHLIST_DELETE_FAILED",
        message: error.message,
        requestId,
      },
      500,
    );
  }

  return NextResponse.json({
    requestId,
    ok: true,
  });
}

export async function PATCH(request: Request, context: RouteContext) {
  const requestId = createRequestId();
  const { address } = await context.params;
  if (!isAddress(address)) {
    return apiError(
      {
        code: "INVALID_ADDRESS",
        message: "Invalid address format.",
        requestId,
      },
      400,
    );
  }

  const body = (await request.json()) as { label?: string };
  const label = body.label?.trim() || "";
  if (!label) {
    return apiError(
      {
        code: "INVALID_LABEL",
        message: "Label cannot be empty.",
        requestId,
      },
      400,
    );
  }

  const normalizedAddress = getAddress(address);

  if (hasLocalAdminSession(request)) {
    const wallet = updateLocalWatchlistWallet(normalizedAddress, label);
    if (!wallet) {
      return apiError(
        {
          code: "WATCHLIST_UPDATE_FAILED",
          message: "Wallet was not found in the local watchlist.",
          requestId,
        },
        404,
      );
    }

    return NextResponse.json({
      requestId,
      wallet,
    });
  }

  const auth = await getAuthenticatedUser(requestId);
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const { data, error } = await auth.supabase
    .from("wallet_watchlist")
    .update({ label })
    .eq("user_id", auth.user.id)
    .eq("address", normalizedAddress)
    .select("address, label, added_at")
    .single();

  if (error) {
    return apiError(
      {
        code: "WATCHLIST_UPDATE_FAILED",
        message: error.message,
        requestId,
      },
      500,
    );
  }

  return NextResponse.json({
    requestId,
    wallet: {
      address: data.address,
      label: data.label,
      addedAt: Date.parse(data.added_at),
    },
  });
}
