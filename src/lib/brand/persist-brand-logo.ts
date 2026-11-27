
/** Логотип сохраняется навсегда в нашем хранилище: иначе после перезапуска сервера он пропадал бы из бренда. */
export async function persistBrandLogoForPreview(remoteUrl: string): Promise<string> {
  return persistImage(remoteUrl, "brand-logos/generated");
}import { persistImage } from "@/lib/services/persist-media";

