import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { requireCashAdmin } from "@/lib/cash-access";
import { loadCashState } from "@/lib/cash-service";

export async function GET() {
  try {
    await requireCashAdmin();
    const state = await loadCashState();
    return NextResponse.json(state);
  } catch (error) {
    return handleApiError(error);
  }
}
