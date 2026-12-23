import dns from "dns/promises";
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

/** Проверка адреса и ограничение частоты гостевых вопросов. */
const MAX_QUESTION = 2000;
const EMAIL_RE = /^[a-z0-9._%+-]{1,64}@([a-z0-9-]+\.)+[a-z]{2,}$/i;
const DISPOSABLE = new Set([
  "mailinator.com", "guerrillamail.com", "10minutemail.com", "tempmail.com", "temp-mail.org", "yopmail.com", "trashmail.com", "sharklasers.com",
  "getnada.com", "dispostable.com", "maildrop.cc", "throwawaymail.com", "fakeinbox.com", "mohmal.com", "emailondeck.com", "tmpmail.org", "mailnesia.com",
]);

/** Простые ограничители в памяти процесса: от случайного шума, не от целенаправленной атаки. */
const hits = new Map<string, number[]>();
function limited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) { hits.set(key, list); return true; }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  return false;
}

const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status });

async function mailboxExists(domain: string): Promise<boolean> {
  try {
    const mx = await dns.resolveMx(domain);
    if (mx.length > 0) return true;
  } catch { /* пробуем адрес домена */ }
  try {
    return (await dns.resolve4(domain)).length > 0;
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const action = body?.action;
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";

    if (typeof body?.hp === "string" && body.hp) return NextResponse.json({ success: true });
    if (!EMAIL_RE.test(email) || email.length > 120) return fail("Проверьте адрес почты");
    const domain = email.split("@")[1];
    if (DISPOSABLE.has(domain)) return fail("Одноразовые адреса не подходят. Укажите вашу постоянную почту.");

    if (action === "send") {
      const question = typeof body?.question === "string" ? body.question.trim() : "";
      if (!question) return fail("Напишите ваш вопрос");
      if (question.length > MAX_QUESTION) return fail(`Вопрос не должен быть длиннее ${MAX_QUESTION} символов`);
      if (limited(`ip-send:${ip}`, 30, 60 * 60 * 1000) || limited(`mail-try:${email}`, 12, 15 * 60 * 1000)) return fail("Слишком много попыток. Попробуйте чуть позже.", 429);

      if (!(await mailboxExists(domain))) return fail("Не нашли почтовый сервер. Проверьте адрес.");
      if (limited(`mail-ask:${email}`, 5, 24 * 60 * 60 * 1000)) return fail("На сегодня достаточно вопросов с этой почты. Мы ответим на уже отправленные.", 429);

      const supabase = createServerClient();
      const { error } = await supabase.from("user_questions").insert({
        user_id: null, user_email: email, user_name: "Гость сайта", question, status: "new",
      });
      if (error) {
        console.error("[SITE-QUESTION] insert:", error);
        return fail("Не удалось отправить вопрос. Попробуйте ещё раз.", 500);
      }
      return NextResponse.json({ success: true });
    }

    return fail("Неизвестное действие");
  } catch (err) {
    console.error("[SITE-QUESTION]", err);
    return fail("Внутренняя ошибка сервера", 500);
  }
}
