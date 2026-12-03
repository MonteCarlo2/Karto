import { mergeCharacteristics, type CharcPatch } from "@/lib/seller-hub/card-characteristics";
import { descriptionForWb, WB_DESCRIPTION_LIMIT } from "@/lib/seller-hub/wb-description";
import { safeSellerHubMessage, wbAuthorization } from "@/lib/seller-hub/wb-token";

/**
 * Запись в карточку Wildberries. Один путь и для кнопки на сайте, и для агента: карточка читается целиком,
 * меняется только названное, остальное отправляется обратно как есть.
 */

type WbCard = {
  nmID?: number;
  vendorCode?: string;
  title?: string;
  description?: string;
  brand?: string;
  dimensions?: { length?: number; width?: number; height?: number; weightBrutto?: number };
  characteristics?: unknown[];
  sizes?: unknown[];
};

export type CardPatch = {
  nmId: number;
  title?: string;
  description?: string;
  vendorCode?: string;
  length?: number;
  width?: number;
  height?: number;
  characteristics?: CharcPatch[];
};

export type CardWriteResult = { ok: true } | { ok: false; error: string; status: number };

export async function writeWbCard(token: string, patch: CardPatch): Promise<CardWriteResult> {
  const nmId = patch.nmId;
  const headers = { Authorization: wbAuthorization(token), Accept: "application/json", "Content-Type": "application/json" };

  const listed = await fetch("https://content-api.wildberries.ru/content/v2/get/cards/list", {
    method: "POST",
    headers,
    body: JSON.stringify({ settings: { filter: { textSearch: String(nmId), withPhoto: -1 }, cursor: { limit: 20 } } }),
  });
  const listedJson = (await listed.json().catch(() => ({}))) as { cards?: WbCard[]; errorText?: string };
  if (!listed.ok) return { ok: false, error: safeSellerHubMessage(listedJson.errorText || "Карточка не прочиталась", token), status: 502 };

  const card = (listedJson.cards ?? []).find((row) => row.nmID === nmId);
  if (!card?.sizes?.length || !card.vendorCode) return { ok: false, error: "В карточке нет размеров. Её нельзя перезаписать частично, поэтому изменение не отправлено.", status: 409 };

  const description = descriptionForWb(patch.description ?? card.description ?? "");
  if (description.length > WB_DESCRIPTION_LIMIT) return { ok: false, error: `Описание длиннее ${WB_DESCRIPTION_LIMIT} знаков. Wildberries такое поле не примет, я его не отправил.`, status: 400 };

  const side = (next: number | undefined, current: number | undefined) => (Number.isFinite(next) ? Math.round(next as number) : current);

  const update = await fetch("https://content-api.wildberries.ru/content/v2/cards/update", {
    method: "POST",
    headers,
    body: JSON.stringify([
      {
        nmID: nmId,
        vendorCode: patch.vendorCode?.trim() || card.vendorCode,
        brand: card.brand ?? "",
        title: (patch.title ?? card.title ?? "").slice(0, 60),
        description,
        dimensions: {
          length: side(patch.length, card.dimensions?.length),
          width: side(patch.width, card.dimensions?.width),
          height: side(patch.height, card.dimensions?.height),
          weightBrutto: card.dimensions?.weightBrutto,
        },
        characteristics: mergeCharacteristics(card.characteristics ?? [], patch.characteristics),
        sizes: card.sizes,
      },
    ]),
  });

  if (!update.ok) {
    const text = await update.text();
    return { ok: false, error: safeSellerHubMessage(text || "WB не принял карточку", token), status: 502 };
  }
  return { ok: true };
}
