import { NextResponse } from "next/server";
import { requireManagement } from "@/lib/access";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { geocodeWithAlternatives, readAddressPatch } from "@/lib/geo";
import { requireAccess } from "@/lib/session";

export async function POST(request: Request) {
  try {
    const access = await requireAccess();
    requireManagement(access);
    const patch = readAddressPatch(await request.json());
    const hit = await geocodeWithAlternatives({
      cep: patch.cep ?? "",
      street: patch.street ?? "",
      number: patch.number ?? "",
      district: patch.district ?? "",
      city: patch.city ?? "",
      state: patch.state ?? "",
    });
    if (!hit) return jsonError("Endereço não encontrado no mapa.", 404);
    return NextResponse.json(hit);
  } catch (error) {
    return handleApiError(error);
  }
}
