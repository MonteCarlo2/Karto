import { NextResponse } from "next/server";

/** Адрес закрыт: интерфейс его не использует, а он запускал платную обработку без списания кредитов. */
function gone() {
  return NextResponse.json({ success: false, error: "Метод недоступен", code: "GONE" }, { status: 410 });
}

export const POST = gone;
export const GET = gone;
