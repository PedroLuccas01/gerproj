import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { lookupCep, onlyDigits } from "@/lib/geo";
import { requireAccess } from "@/lib/session";

type Params = { params: Promise<{ cep: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    await requireAccess();
    const { cep } = await params;
    if (onlyDigits(cep).length !== 8) return jsonError("CEP inválido.");
    const result = await lookupCep(cep);
    if (!result) return jsonError("CEP não encontrado.", 404);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
