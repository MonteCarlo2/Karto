import { NextRequest, NextResponse } from "next/server";
import { requireAutoRepliesUser } from "@/lib/auto-replies/api-auth";
import { readTrainingImage, readTrainingPdf } from "@/lib/services/openrouter-training-vision";
import { extractText, getDocumentProxy } from "unpdf";
import { TRAINING_KNOWLEDGE_LIMITS } from "@/lib/auto-replies/training-knowledge";

export const runtime = "nodejs";
export const maxDuration = 120;

const MAX_BYTES = TRAINING_KNOWLEDGE_LIMITS.maxDocBytes;
const MAX_CHARS = TRAINING_KNOWLEDGE_LIMITS.maxExtractedChars;

async function extractFromPdf(buffer: ArrayBuffer): Promise<string> {
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { text } = await extractText(pdf, { mergePages: true });
  return Array.isArray(text) ? text.join("\n\n") : String(text ?? "");
}

export async function POST(request: NextRequest) {
  try {
    // Чтение фото и документов тратит запросы к ИИ: только для вошедших в аккаунт.
    const auth = await requireAutoRepliesUser(request);
    if (!auth.user) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const form = await request.formData();
    const file = form.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Файл не передан" }, { status: 400 });
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: `Файл больше ${Math.round(MAX_BYTES / (1024 * 1024))} МБ` },
        { status: 400 }
      );
    }

    const lower = file.name.toLowerCase();
    let kind: "pdf" | "txt" | "md";
    let extracted = "";

    if (/^image\/(jpeg|png|webp|gif)$/.test(file.type)) {
      const dataUrl = `data:${file.type};base64,${Buffer.from(await file.arrayBuffer()).toString("base64")}`;
      try {
        const description = (await readTrainingImage(dataUrl, file.name)).slice(0, TRAINING_KNOWLEDGE_LIMITS.maxImageChars);
        return NextResponse.json({ description });
      } catch (e) {
        console.error("[ingest-training-doc] фото", e);
        return NextResponse.json({ error: "Не удалось прочитать фото. Попробуйте ещё раз через минуту." }, { status: 503 });
      }
    }

    if (lower.endsWith(".pdf") || file.type === "application/pdf") {
      kind = "pdf";
      const buffer = await file.arrayBuffer();
      const dataUrl = `data:application/pdf;base64,${Buffer.from(buffer).toString("base64")}`;
      // ИИ читает и текст, и картинки со сканами. Если он недоступен, берём хотя бы текстовый слой.
      const plain = await extractFromPdf(buffer.slice(0)).catch(() => "");
      const seen = await readTrainingPdf(dataUrl, file.name).catch((e) => {
        console.warn("[ingest-training-doc] pdf через ИИ", e instanceof Error ? e.message : e);
        return "";
      });
      extracted = [plain.trim(), seen && `Что ещё видно в документе:\n${seen}`].filter(Boolean).join("\n\n");
    } else if (lower.endsWith(".md") || file.type === "text/markdown") {
      kind = "md";
      extracted = await file.text();
    } else if (lower.endsWith(".txt") || file.type === "text/plain") {
      kind = "txt";
      extracted = await file.text();
    } else {
      return NextResponse.json(
        { error: "Поддерживаются PDF, TXT и MD" },
        { status: 400 }
      );
    }

    extracted = extracted.replace(/\u0000/g, "").trim().slice(0, MAX_CHARS);

    if (!extracted) {
      return NextResponse.json(
        { error: "Не удалось извлечь текст — попробуйте TXT или MD" },
        { status: 422 }
      );
    }

    return NextResponse.json({
      kind,
      extractedText: extracted,
      charCount: extracted.length,
      name: file.name,
      sizeBytes: file.size,
    });
  } catch (error) {
    console.error("[ingest-training-doc]", error);
    return NextResponse.json({ error: "Ошибка обработки файла" }, { status: 500 });
  }
}
