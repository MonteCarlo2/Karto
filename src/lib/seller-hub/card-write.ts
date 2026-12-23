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

  const description = patch.description == null ? card.description ?? "" : descriptionForWb(patch.description);
  if (description.length > WB_DESCRIPTION_LIMIT) return { ok: false, error: `Описание длиннее ${WB_DESCRIPTION_LIMIT} знаков. Wildberries такое поле не примет, я его не отправил.`, status: 400 };

  const dimensions = {
    length: patch.length ?? card.dimensions?.length,
    width: patch.width ?? card.dimensions?.width,
    height: patch.height ?? card.dimensions?.height,
    weightBrutto: card.dimensions?.weightBrutto,
  };
  if ([patch.length, patch.width, patch.height].some(v => v !== undefined) &&
      (![dimensions.length, dimensions.width, dimensions.height].every(v => Number.isSafeInteger(v) && Number(v) > 0) || !Number.isFinite(dimensions.weightBrutto) || Number(dimensions.weightBrutto) <= 0)) {
    return {ok:false,status:409,error:"Проверьте три габарита в целых сантиметрах и вес упаковки в WB. Изменения не отправлены."};
  }

  const update = await fetch("https://content-api.wildberries.ru/content/v2/cards/update", {
    method: "POST",
    headers,
    body: JSON.stringify([
      {
        nmID: nmId,
        vendorCode: patch.vendorCode?.trim() || card.vendorCode,
        brand: card.brand ?? "",
        title: patch.title == null ? card.title ?? "" : patch.title.slice(0, 60),
        description,
        dimensions,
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
