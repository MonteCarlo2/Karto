import { mergeCharacteristics, type CharcPatch } from "@/lib/seller-hub/card-characteristics";
import { DOCS_RISK_CODE, DOCS_RISK_TEXT, documentsForUpdate, documentsMissing, type WbCardDocuments } from "@/lib/seller-hub/card-documents";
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
  kizMarked?: boolean;
  documents?: WbCardDocuments;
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
  /** Человек видел предупреждение про документы и всё равно подтвердил правку. */
  acceptDocsRisk?: boolean;
};

export type CardWriteResult = { ok: true } | { ok: false; error: string; status: number; code?: string };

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

  // Проверяется по самой свежей карточке: без подтверждения человека такую правку не отправляет никто, и агент тоже.
  if (documentsMissing(card.documents) && patch.acceptDocsRisk !== true) return { ok: false, error: DOCS_RISK_TEXT, status: 409, code: DOCS_RISK_CODE };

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
        // Карточка перезаписывается целиком: без этих двух полей WB сбросил бы подтверждение маркировки и документы.
        kizMarked: card.kizMarked === true,
        ...(documentsForUpdate(card.documents) ? { documents: documentsForUpdate(card.documents) } : {}),
      },
    ]),
  });

  const answer = await update.text();
  let refused = "";
  try {
    const parsed = JSON.parse(answer) as { error?: boolean; errorText?: string };
    if (parsed.error) refused = parsed.errorText || "WB не принял карточку";
  } catch {
    // Пустой или не разобранный ответ при успешном коде: WB принял запрос.
  }
  if (!update.ok || refused) return { ok: false, error: safeSellerHubMessage(refused || answer || "WB не принял карточку", token), status: 502 };
  return { ok: true };
}
