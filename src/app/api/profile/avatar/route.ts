import { createClient, type User } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { AVATAR_BUCKET, avatarFolder, removeAvatarFiles } from "@/lib/account/avatar-storage";
import { createServerClient } from "@/lib/supabase/server";

/** Фото профиля: POST (поле `file`, JPEG уже обрезанный в браузере) ставит, DELETE убирает. */

const MAX_BYTES = 1024 * 1024;

async function requestUser(request: NextRequest): Promise<User | null> {
  const header = request.headers.get("authorization");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!header?.startsWith("Bearer ") || !url || !anon) return null;
  const { data, error } = await createClient(url, anon).auth.getUser(header.slice(7).trim());
  return error ? null : data.user;
}

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(request: NextRequest) {
  try {
    const user = await requestUser(request);
    if (!user) return fail("Войдите снова", 401);
    const file = (await request.formData().catch(() => null))?.get("file");
    if (!(file instanceof Blob)) return fail("Добавьте фото", 400);
    if (file.size > MAX_BYTES) return fail("Фото слишком большое", 400);
    const bytes = Buffer.from(await file.arrayBuffer());
    // Смотрим на само содержимое, а не на название файла: принимаем только настоящий JPEG.
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return fail("Это не фотография", 400);

    const supabase = createServerClient();
    const path = `${avatarFolder(user.id)}/${Date.now()}.jpg`;
    const { error: uploadError } = await supabase.storage.from(AVATAR_BUCKET).upload(path, bytes, { contentType: "image/jpeg", cacheControl: "31536000" });
    if (uploadError) {
      console.error("[avatar] upload", uploadError.message);
      return fail("Не получилось загрузить. Попробуйте ещё раз.", 500);
    }
    const url = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl;
    const { error } = await supabase.auth.admin.updateUserById(user.id, { user_metadata: { ...user.user_metadata, avatar_url: url } });
    if (error) {
      console.error("[avatar] save", error.message);
      return fail("Не получилось сохранить. Попробуйте ещё раз.", 500);
    }
    await removeAvatarFiles(supabase, user.id, path);
    return NextResponse.json({ url });
  } catch (error) {
    console.error("[avatar] POST", error);
    return fail("Не получилось загрузить. Попробуйте ещё раз.", 500);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await requestUser(request);
    if (!user) return fail("Войдите снова", 401);
    const supabase = createServerClient();
    const { error } = await supabase.auth.admin.updateUserById(user.id, { user_metadata: { ...user.user_metadata, avatar_url: null } });
    if (error) return fail("Не получилось убрать фото. Попробуйте ещё раз.", 500);
    await removeAvatarFiles(supabase, user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[avatar] DELETE", error);
    return fail("Не получилось убрать фото. Попробуйте ещё раз.", 500);
  }
}
