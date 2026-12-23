import { NextResponse } from "next/server";
import { getDemoWbCatalog } from "@/lib/services/wildberries/demo-catalog-server";

const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

export async function GET() {
  try {
    return NextResponse.json({ ok: true, snapshot: await getDemoWbCatalog() }, { headers });
  } catch {
    return NextResponse.json({ error: "Тестовый каталог сейчас недоступен." }, { status: 503, headers });
  }
}
