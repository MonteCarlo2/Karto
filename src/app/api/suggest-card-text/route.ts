import { NextRequest, NextResponse } from "next/server";
import { isOpenRouterConfigured, suggestCardTextOpenRouter } from "@/lib/services/openrouter-product-vision";

export async function POST(request: NextRequest) {
  try {
    const { productName, description } = await request.json();
    if (!productName || typeof productName !== "string") {
      return NextResponse.json({ error: "Название товара не передано" }, { status: 400 });
    }
    if (!isOpenRouterConfigured()) {
      return NextResponse.json({ title: "", bullets: [] });
    }
    try {
      const result = await suggestCardTextOpenRouter(productName.trim(), typeof description === "string" ? description : "");
      return NextResponse.json(result);
    } catch (error) {
      console.error("❌ Ошибка подсказки текста карточки:", error);
      return NextResponse.json({ title: "", bullets: [] });
    }
  } catch {
    return NextResponse.json({ error: "Не удалось подобрать текст" }, { status: 500 });
  }
}
