import type { SellerHubMarketplaceId } from "./types";
import { WB_CATEGORIES } from "./wb-token-info";

export type SellerHubGuideStep = {
  title: string;
  description: string;
  bullets?: string[];
};

export type SellerHubScopeRequirement = {
  label: string;
  purpose: string;
  required: boolean;
};

export type SellerHubApiGuide = {
  apiKeyLabel: string;
  apiKeyPlaceholder: string;
  clientIdLabel?: string;
  clientIdPlaceholder?: string;
  campaignIdLabel?: string;
  campaignIdPlaceholder?: string;
  businessIdLabel?: string;
  businessIdPlaceholder?: string;
  cabinetName: string;
  cabinetUrl: string;
  scopesHint: string;
  scopes: SellerHubScopeRequirement[];
  steps: SellerHubGuideStep[];
  officialDocs: Array<{ label: string; url: string }>;
};

export const SELLER_HUB_API_GUIDE: Record<SellerHubMarketplaceId, SellerHubApiGuide> = {
  wildberries: {
    apiKeyLabel: "API-токен Wildberries",
    apiKeyPlaceholder: "Вставьте токен целиком: eyJhbGciOi…",
    cabinetName: "личный кабинет seller.wildberries.ru",
    cabinetUrl: "https://seller.wildberries.ru/api-integrations",
    scopesHint: "Для подключения выберите персональный токен. Для загрузки товаров нужна категория «Контент».",
    scopes: WB_CATEGORIES.map((c) => ({ label: c.label, purpose: c.purpose, required: c.required === true })),
    // Названия кнопок и порядок действий: документация WB, «Как создать персональный, базовый или тестовый токен».
    steps: [
      {
        title: "Откройте «Интеграции по API»",
        description: "В кабинете продавца нажмите на профиль и выберите «Интеграции по API». Создавать токены может только владелец кабинета.",
      },
      {
        title: "Нажмите «+ Создать токен»",
        description: "В открывшемся окне перейдите на вкладку «Для интеграции вручную».",
      },
      {
        title: "Выберите «Персональный токен»",
        description: "Задайте понятное название, например KARTO, и выберите необходимые категории доступа.",
      },
      {
        title: "Отметьте категории и уровень доступа",
        description: "«Чтение и запись» нужно, чтобы по вашему подтверждению менять цены, рекламу и отвечать покупателям. «Только чтение» безопаснее, но менять мы ничего не сможем.",
        bullets: WB_CATEGORIES.map((c) => c.label),
      },
      {
        title: "Создайте и скопируйте токен",
        description: "Нажмите «Создать», затем «Скопировать и закрыть» и вставьте токен в поле на этой странице. Второй раз WB его не покажет. Действует 180 дней.",
      },
    ],
    officialDocs: [
      { label: "Инструкция Wildberries", url: "https://dev.wildberries.ru/docs/openapi/api-information#tag/authorization/Kak-sozdat-personalnyj-bazovyj-ili-testovyj-token" },
      { label: "Типы токенов Wildberries", url: "https://dev.wildberries.ru/knowledge-base/articles/019d49a1-09b1-739f-967b-a804c0c93125" },
    ],
  },
  ozon: {
    clientIdLabel: "Client ID Ozon",
    clientIdPlaceholder: "Числовой Client ID из раздела Seller API",
    apiKeyLabel: "API Key Ozon",
    apiKeyPlaceholder: "Сгенерированный API Key",
    cabinetName: "личный кабинет seller.ozon.ru",
    cabinetUrl: "https://seller.ozon.ru",
    scopesHint:
      "Нужны Client ID и API Key с доступом к товарам. Для цен и остатков отметьте категории Product и Prices.",
    scopes: [
      { label: "Product", purpose: "Список товаров, названия, фото и штрихкоды", required: true },
      { label: "Prices", purpose: "Цены, скидки и цена для покупателя", required: false },
      { label: "Stocks", purpose: "Остатки на складах FBO и FBS", required: false },
      { label: "Analytics", purpose: "Заказы и метрики карточек — для будущей аналитики", required: false },
    ],
    steps: [
      {
        title: "Откройте «Настройки»",
        description:
          "В seller.ozon.ru нажмите иконку профиля в правом верхнем углу и выберите «Настройки».",
      },
      {
        title: "Перейдите в Seller API",
        description:
          "В боковом меню откройте «API интеграции» → «Seller API». Скопируйте Client ID и нажмите «Сгенерировать ключ».",
      },
      {
        title: "Выберите категории доступа",
        description:
          "Укажите название сервиса «KARTO», цель «Для внешнего сервиса, приложения» и отметьте категории, связанные с товарами, ценами и остатками.",
        bullets: ["Product", "Prices", "Stocks", "Analytics", "Company"],
      },
      {
        title: "Вставьте Client ID и API Key в KARTO",
        description:
          "Скопируйте оба значения и вставьте в поля выше. Client ID — числовой, API Key показывается один раз.",
      },
    ],
    officialDocs: [
      { label: "Документация Ozon Seller API", url: "https://docs.ozon.ru/api/seller/" },
      { label: "Справка по API-ключам Ozon", url: "https://seller-edu.ozon.ru/docs/api-key/" },
    ],
  },
  yandex: {
    apiKeyLabel: "Токен авторизации Яндекс Маркета",
    apiKeyPlaceholder: "Вставьте токен из раздела «API и модули»",
    campaignIdLabel: "Campaign ID",
    campaignIdPlaceholder: "149097488 — ID магазина, не Business ID",
    businessIdLabel: "Business ID (необязательно)",
    businessIdPlaceholder: "Определим автоматически при проверке",
    cabinetName: "кабинет partner.market.yandex.ru",
    cabinetUrl: "https://partner.market.yandex.ru",
    scopesHint:
      "Нужен токен с доступом к товарам и Campaign ID магазина. Business ID подставим автоматически при проверке.",
    scopes: [
      { label: "Просмотр товаров и карточек", purpose: "Каталог офферов и базовые цены", required: true },
      { label: "Настройка магазинов", purpose: "Определение Campaign ID и Business ID", required: true },
      { label: "Просмотр информации о заказах", purpose: "Заказы для будущей аналитики", required: false },
    ],
    steps: [
      {
        title: "Откройте «API и модули»",
        description:
          "В кабинете Яндекс Маркета перейдите в «Настройки» → блок «Обмен данными» → «API и модули».",
      },
      {
        title: "Создайте новый токен",
        description:
          "На вкладке «Интеграции» найдите блок «Токены авторизации» и нажмите «Создать новый токен».",
      },
      {
        title: "Выберите доступы",
        description:
          "Выберите режим «Только выбранные» и отметьте права ниже, затем сохраните токен.",
        bullets: [
          "Просмотр товаров и карточек",
          "Настройка магазинов",
          "Просмотр информации о заказах",
        ],
      },
      {
        title: "Скопируйте Campaign ID и токен",
        description:
          "Campaign ID — число напротив вашего магазина в блоке «Интеграции магазинов». Business ID — это номер кабинета целиком, в поле Campaign ID его вставлять не нужно.",
      },
    ],
    officialDocs: [
      { label: "Документация Partner API", url: "https://yandex.ru/dev/market/partner-api/doc/ru/" },
      {
        label: "Справка: токены авторизации",
        url: "https://yandex.ru/dev/market/partner-api/doc/ru/concepts/authorization",
      },
    ],
  },
};

export function sellerHubApiGuide(mp: SellerHubMarketplaceId): SellerHubApiGuide {
  return SELLER_HUB_API_GUIDE[mp];
}
