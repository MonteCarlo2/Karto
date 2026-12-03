/**
 * Разрешительные документы карточки. Официальная справка WB (метод cards/update): карточка перезаписывается целиком,
 * объект documents тоже; обязательность документов проверяется при каждом создании и изменении карточки.
 * Значит, при правке документы надо передать обратно, а карточку без документов нельзя править молча:
 * проверка после правки может её заблокировать.
 */

export type WbCardDocuments = {
  items?: Array<Record<string, unknown>>;
  excludeDocuments?: boolean;
  overallVerdict?: { status?: number; reason?: string };
};

/** WB уже пометил, что документов у карточки нет, и продавец не подтвердил, что они не нужны. */
export function documentsMissing(documents: WbCardDocuments | null | undefined): boolean {
  if (!documents || documents.excludeDocuments === true) return false;
  return documents.overallVerdict?.reason === "documents_missing";
}

/** Что отправить обратно, чтобы правка не стёрла документы: сами записи без результатов проверки. */
export function documentsForUpdate(documents: WbCardDocuments | null | undefined): { items?: Array<Record<string, unknown>>; excludeDocuments?: boolean } | undefined {
  if (!documents) return undefined;
  if (documents.excludeDocuments === true) return { excludeDocuments: true };
  const items = (documents.items ?? []).map((item) => {
    const { verdict: _verdict, ...kept } = item;
    void _verdict;
    return kept;
  });
  return items.length > 0 ? { items, excludeDocuments: false } : undefined;
}

export const DOCS_RISK_CODE = "docs_risk";

export const DOCS_RISK_TEXT = "У карточки в Wildberries нет разрешительных документов. Любая правка отправляет карточку на проверку, и Wildberries может её заблокировать, пока документы не добавлены.";
