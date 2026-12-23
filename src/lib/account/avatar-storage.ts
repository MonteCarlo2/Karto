import type { SupabaseClient } from "@supabase/supabase-js";

/** Фото профиля лежат в общем публичном хранилище, у каждого человека своя папка. */
export const AVATAR_BUCKET = "generated-images";

export const avatarFolder = (userId: string) => `avatars/${userId}`;

/** Убирает прежние фото человека, кроме keep. Неудача не мешает остальному: файл просто останется лежать. */
export async function removeAvatarFiles(supabase: SupabaseClient, userId: string, keep?: string): Promise<void> {
  try {
    const folder = avatarFolder(userId);
    const { data } = await supabase.storage.from(AVATAR_BUCKET).list(folder);
    const old = (data ?? []).map((f) => `${folder}/${f.name}`).filter((path) => path !== keep);
    if (old.length) await supabase.storage.from(AVATAR_BUCKET).remove(old);
  } catch (error) {
    console.error("[avatar] cleanup", error);
  }
}
