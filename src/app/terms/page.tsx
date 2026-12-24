"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

export default function TermsPage() {
  const router = useRouter();

  return (
    <div className="min-h-screen bg-[#f5f3ef] relative" suppressHydrationWarning>
      <div className="container mx-auto px-6 py-12 max-w-4xl" suppressHydrationWarning>
        {/* Header with back button and small title */}
        <div className="flex items-start justify-between mb-12" suppressHydrationWarning>
          <button
            onClick={() => router.back()}
            className="flex items-center gap-2 text-gray-700 hover:text-gray-900 transition-colors group"
            suppressHydrationWarning
          >
            <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
            <span>Назад</span>
          </button>
          
          <Link 
            href="/policy-and-terms"
            className="text-xs text-gray-400 uppercase tracking-wider hover:text-gray-600 transition-colors"
            suppressHydrationWarning
          >
            ПОЛИТИКА И УСЛОВИЯ
          </Link>
        </div>

        {/* Main title */}
        <h1 className="text-4xl font-bold text-gray-900 mb-6 text-center" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
          Условия использования KARTO
        </h1>

        {/* Sub-information */}
        <div className="flex items-center justify-between mb-16 text-sm text-gray-600 max-w-3xl mx-auto" suppressHydrationWarning>
          <p suppressHydrationWarning>
            Проект новой редакции для согласования
          </p>
          <span className="text-gray-400 mx-2">•</span>
          <p suppressHydrationWarning>
            Дата вступления в силу будет указана при публикации
          </p>
        </div>

        {/* Content */}
        <div className="max-w-3xl mx-auto space-y-8 text-gray-800" style={{ fontFamily: 'var(--font-geist-sans), system-ui, sans-serif' }} suppressHydrationWarning>
          {/* Section 1 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              1. Общие положения
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>1.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Настоящие Условия использования KARTO (далее — Условия) определяют порядок предоставления доступа к веб-сервису karto.pro и оказания услуг с его помощью. Исполнитель указан в пункте 10.1. Пользователь — физическое лицо, индивидуальный предприниматель или юридическое лицо, использующее Сервис самостоятельно либо через уполномоченного представителя.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>1.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Договор заключается посредством акцепта предложения Исполнителя в порядке, предусмотренном статьями 435 и 438 Гражданского кодекса Российской Федерации. При регистрации акцептом является действие, прямо обозначенное в интерфейсе как принятие Условий. При покупке акцептом является подтверждение заказа и оплата после предоставления Пользователю условий конкретной услуги. Пользователь, действующий от имени другого лица, подтверждает наличие необходимых полномочий. Согласие на обработку персональных данных, когда оно является основанием обработки, оформляется отдельно.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>1.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Состав функций зависит от тарифа, состояния кабинета, полномочий Пользователя, доступных интеграций и правил внешних сервисов. Публичное демо предназначено для ознакомления. Оно использует демонстрационные данные и не совершает операции в реальном магазине.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>1.4</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Условия применяются при использовании бесплатного тарифа, пробного периода, платной подписки и иных доступных при оформлении заказа услуг.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>1.5</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Перед оформлением заказа Исполнитель предоставляет сведения о предмете, цене, сроке, объёме и ограничениях услуги, а при наличии периодических платежей — об их условиях. Условия конкретного заказа и Политика платежей применяются в части, относящейся к выбранной услуге. При расхождении применяется императивная норма закона, а в её отсутствие — условие конкретного заказа, согласованное сторонами при оформлении. Это правило не лишает Пользователя предоставленных ему законом прав.
                </p>
              </div>
            </div>
          </section>

          {/* Section 2 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              2. Назначение и характер Сервиса
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>2.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Агент анализирует доступные данные магазина, объясняет события, предлагает действия и помогает составлять планы. Мастерская предназначена для подготовки карточек и контента, работы с отзывами, расчётов и других доступных функций. Показатели формируются по данным подключённых источников и могут обновляться с задержкой.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>2.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Результаты генерации (описания, характеристики, визуальные элементы) являются рекомендательными. Модели ИИ могут допускать фактические ошибки в характеристиках товара, вымышлять несуществующие свойства или создавать визуальные артефакты. Пользователь обязан проверять итоговый контент перед публикацией на маркетплейсе.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>2.3</p>
                <p className="mb-2 text-[15px] leading-6" suppressHydrationWarning>
                  Сервис не гарантирует:
                </p>
                <ul className="list-disc list-inside space-y-1.5 ml-5 text-[15px] leading-6" suppressHydrationWarning>
                  <li suppressHydrationWarning>прохождение модерации на сторонних площадках (Wildberries, Ozon, Яндекс.Маркет и др.);</li>
                  <li suppressHydrationWarning>попадание карточки в топ выдачи или определенный уровень продаж;</li>
                  <li suppressHydrationWarning>юридическую чистоту сгенерированных изображений (отсутствие сходства с чужими товарными знаками).</li>
                </ul>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>2.4</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Для операций в кабинете продавца KARTO использует выданные полномочия. Перед подтверждением операции Пользователь проверяет магазин, товары, параметры и предполагаемые последствия. Автоматизация, включённая Пользователем отдельно, работает в пределах заданных правил, разрешений и лимитов.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>2.5</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Показатели подписки Wildberries «Джем» зависят от доступа, полученного от площадки. KARTO не продаёт и не продлевает «Джем». После окончания доступа сохранённые показатели могут оставаться доступными в архиве до семи дней, после чего кабинет возвращается к обычному режиму.
                </p>
              </div>
            </div>
          </section>

          {/* Section 3 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              3. Регистрация и использование аккаунта
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>3.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Пользователь обеспечивает сохранность данных входа, предоставляет доступ только уполномоченным лицам через доступные средства Сервиса и сообщает о подозрительных действиях. При утрате доступа к кабинету или компрометации ключа следует отозвать его в маркетплейсе и отключить интеграцию в KARTO.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>3.2</p>
                <p className="mb-2 text-[15px] leading-6" suppressHydrationWarning>
                  Запрещено:
                </p>
                <ul className="list-disc list-inside space-y-1.5 ml-5 text-[15px] leading-6" suppressHydrationWarning>
                  <li suppressHydrationWarning>передавать доступ к аккаунту третьим лицам;</li>
                  <li suppressHydrationWarning>использовать автоматизированные скрипты для массовой генерации (парсинга) контента без согласования;</li>
                  <li suppressHydrationWarning>создавать мультиаккаунты для обхода лимитов бесплатных генераций.</li>
                </ul>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>3.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  При признаках несанкционированного доступа, злоупотребления или нарушения Условий Исполнитель вправе ограничить затронутую функцию или доступ к аккаунту. Мера должна соответствовать характеру нарушения. Пользователь может уточнить причину и порядок восстановления через поддержку.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>3.4</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Пользователь подключает кабинет через разрешённый площадкой тип доступа и может отключить интеграцию в KARTO. Если доступ необходимо прекратить полностью, ключ также отзывается в кабинете соответствующего маркетплейса. Отключение интеграции не отменяет подписку KARTO автоматически.
                </p>
              </div>
            </div>
          </section>

          {/* Section 4 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              4. Допустимое и запрещённое использование
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>4.1. Запрещённые запросы и контент</p>
                <p className="mb-2 text-[15px] leading-6" suppressHydrationWarning>
                  Пользователь обязуется не использовать KARTO для создания карточек товаров и контента, связанных с:
                </p>
                <ul className="list-disc list-inside space-y-1.5 ml-5 text-[15px] leading-6" suppressHydrationWarning>
                  <li suppressHydrationWarning>продажей нелегальных товаров, оружия, наркотических веществ;</li>
                  <li suppressHydrationWarning>порнографическими материалами или контентом 18+ (если это нарушает правила целевого маркетплейса);</li>
                  <li suppressHydrationWarning>подделкой брендов (генерация логотипов известных марок на товарах-репликах);</li>
                  <li suppressHydrationWarning>введением покупателей в заблуждение (создание описаний несуществующих функций товара);</li>
                  <li suppressHydrationWarning>разжиганием ненависти или дискриминации;</li>
                  <li suppressHydrationWarning>нарушением авторских прав третьих лиц (загрузка чужих фото для переработки без прав на них).</li>
                </ul>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>4.2. Неправомерное поведение</p>
                <p className="mb-2 text-[15px] leading-6" suppressHydrationWarning>
                  Запрещено:
                </p>
                <ul className="list-disc list-inside space-y-1.5 ml-5 text-[15px] leading-6" suppressHydrationWarning>
                  <li suppressHydrationWarning>использовать сгенерированный контент для мошеннических схем;</li>
                  <li suppressHydrationWarning>пытаться манипулировать алгоритмами генерации (prompt injection) для обхода фильтров безопасности;</li>
                  <li suppressHydrationWarning>использовать Сервис для создания фейковых отзывов или накрутки рейтингов.</li>
                </ul>
              </div>
            </div>
          </section>

          {/* Section 5 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              5. Контент пользователя и интеллектуальная собственность
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>5.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Пользователь сохраняет права на свои исходные материалы (загруженные фотографии товаров, видео, логотипы).
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>5.2</p>
                <p className="mb-2 text-[15px] leading-6" suppressHydrationWarning>
                  Пользователь предоставляет KARTO ограниченную неисключительную лицензию на использование загруженных материалов в объёме и на срок, необходимых исключительно для:
                </p>
                <ul className="list-disc list-inside space-y-1.5 ml-5 text-[15px] leading-6" suppressHydrationWarning>
                  <li suppressHydrationWarning>выполнения функции генерации (создания инфографики, видеообложек);</li>
                  <li suppressHydrationWarning>технического хранения и передачи необходимого объёма данных поставщику, который участвует в выполнении запроса;</li>
                  <li suppressHydrationWarning>технического анализа ошибок генерации.</li>
                </ul>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>5.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Пользователь может применять результаты в коммерческой деятельности с соблюдением законодательства, прав третьих лиц, правил площадки и применимых условий внешних сервисов. Сам факт генерации не означает, что результат охраняется, предоставляется на исключительной основе или пригоден для регистрации как товарный знак.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>5.4</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  KARTO не гарантирует уникальность текстовых описаний или сгенерированных фоновых изображений (схожие описания могут быть сгенерированы для других пользователей с аналогичным товаром).
                </p>
              </div>
            </div>
          </section>

          {/* Section 6 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              6. Данные и конфиденциальность
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>6.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Для работы Сервиса могут обрабатываться данные регистрации и входа, настройки кабинета и интеграций, сведения магазина, запросы, результаты, загруженные материалы, сведения о платежах и технические журналы. Цели и порядок обработки описаны в документах раздела «Политика и условия».
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>6.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Пользователь подключает только те магазины и источники, которыми вправе управлять, и передаёт только данные, необходимые для выбранной задачи. API-ключи указываются в предназначенном для интеграции интерфейсе. Их нельзя включать в запросы к Агенту, отправлять в поддержку или добавлять в материалы для обработки.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>6.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Персональные данные обрабатываются в соответствии с Политикой конфиденциальности и Политикой по обработке данных пользователей. При необходимости для выполнения функции привлекаются поставщики авторизации, инфраструктуры, оплаты, связи и ИИ. Объём передаваемых данных определяется целью операции и применимыми условиями.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>6.4</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Серверы приложения размещены в России. Для базы данных и авторизации используется Supabase. Порядок хранения, привлечения внешних обработчиков и передачи данных определяется политикой обработки персональных данных с учётом фактического размещения систем и требований закона.
                </p>
              </div>
            </div>
          </section>

          {/* Section 7 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              7. Ограничение ответственности
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>7.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Сервис зависит от доступности платформы, подключённых маркетплейсов и внешних поставщиков. При сбое Исполнитель принимает меры для восстановления работы и рассматривает обращение с учётом характера оплаченной услуги и фактической доступности. Временная недоступность сама по себе не освобождает стороны от обязанностей, установленных законом.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>7.2</p>
                <p className="mb-2 text-[15px] leading-6" suppressHydrationWarning>
                  При оценке ответственности учитываются причина и обстоятельства последствий, в том числе действия Пользователя и решения внешних площадок:
                </p>
                <ul className="list-disc list-inside space-y-1.5 ml-5 text-[15px] leading-6" suppressHydrationWarning>
                  <li suppressHydrationWarning>блокировка карточки товара или кабинета продавца маркетплейсом;</li>
                  <li suppressHydrationWarning>штрафы маркетплейса за несоответствие контента его правилам;</li>
                  <li suppressHydrationWarning>нарушение авторских прав при использовании Пользователем чужих исходников;</li>
                  <li suppressHydrationWarning>коммерческие результаты, включая продажи, расходы на рекламу и прибыль.</li>
                </ul>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>7.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Пользователь самостоятельно несет ответственность за проверку фактической информации (размеры, состав, комплектация) в сгенерированном тексте перед публикацией.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>7.4</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Объём фактически оказанной услуги определяется видом покупки и результатом операции. При ошибочном или повторном списании, неполучении результата либо отказе от дальнейшего оказания услуги Пользователь вправе обратиться за проверкой и возвратом на условиях Политики платежей и применимого законодательства.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>7.5</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Исполнитель и Пользователь несут ответственность в соответствии с законодательством Российской Федерации. При определении ответственности учитываются обстоятельства нарушения, причинная связь и предусмотренные законом основания освобождения от ответственности. Настоящими Условиями не ограничиваются права потребителя в случаях, когда отношения сторон подпадают под действие Закона Российской Федерации от 7 февраля 1992 года № 2300-1 «О защите прав потребителей».
                </p>
              </div>
            </div>
          </section>

          {/* Section 8 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              8. Удаление аккаунта и прекращение доступа
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>8.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Пользователь может запросить удаление аккаунта в доступном интерфейсе или через поддержку. Прекращение обработки и удаление данных выполняются в порядке, установленном применимым законодательством и документами об обработке данных. Данные, которые необходимо сохранить для расчётов, рассмотрения спора или исполнения требования закона, обрабатываются на соответствующем основании.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>8.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  При существенном или повторном нарушении Условий Исполнитель вправе приостановить или прекратить доступ с учётом обстоятельств нарушения и применимого закона. Расчёты по неоказанной части платной услуги и возможный возврат определяются по Политике платежей и закону.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>8.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Срок доступа, объём услуг и правила использования оплаченных лимитов указываются при оформлении заказа. К ранее оформленным заказам применяются согласованные условия и обязательные нормы закона. Подробнее — в{" "}
                  <Link href="/payments-policy" className="text-[#1F4E3D] underline underline-offset-2">
                    Политике платежей
                  </Link>
                  .
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>8.4</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Условия платных тарифов Агента, включая пробный период и периодичность списаний, согласуются при оформлении заказа. Автопродление применяется при наличии выраженного согласия Пользователя. Отключить его можно в разделе «Кабинет и API». Отключение автопродления сохраняет доступ до окончания уже оплаченного периода, если Пользователь не отказался от договора и стороны не произвели расчёты по такому отказу. Условия пробного периода и порядок возврата изложены в пунктах 3.4 и 6{" "}
                  <Link href="/payments-policy" className="text-[#1F4E3D] underline underline-offset-2">Политики платежей</Link>.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>8.5</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Пользователь вправе отказаться от использования ранее предоставленных платёжных реквизитов для периодических платежей, в том числе в электронном виде через предусмотренный интерфейс или по адресу из пункта 10.2. Исполнитель прекращает использование указанных реквизитов для дальнейших периодических платежей после получения такого отказа. Отключение автопродления и требование о возврате оплаты оформляются отдельно.
                </p>
              </div>
            </div>
          </section>

          {/* Section 9 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              9. Изменения условий
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>9.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Редакция Условий применяется с указанной в ней даты вступления в силу. Исполнитель публикует дату редакции и доводит до сведения затронутых пользователей существенные изменения в порядке, предусмотренном законом или договором.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>9.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  В отношении уже оформленных заказов сохраняются согласованные цена, период и объём услуг. Изменение договора допускается в случаях и порядке, предусмотренных законодательством или соглашением сторон. Если необходимо отдельно получить акцепт, Исполнитель запрашивает его предусмотренным способом.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>9.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  По соглашению сторон отдельные положения настоящей редакции могут применяться к отношениям, возникшим до её вступления в силу, если это допускается пунктом 2 статьи 425 Гражданского кодекса Российской Федерации. При таком применении сохраняются права, возникшие из прежних условий и обязательных норм закона. Публикация редакции сама по себе не означает предоставления Пользователем согласия в прошлом и не изменяет основания ранее совершённых списаний или обработки данных.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>9.4</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Обновлённые функции KARTO стали доступны на сайте karto.pro с 24 ноября 2026 года. Эта дата относится к началу фактического предоставления функций. К заказам и действиям до вступления настоящей редакции в силу применяются условия, действовавшие на момент соответствующего заказа или действия, если стороны не согласовали иное в порядке пункта 9.3.
                </p>
              </div>
            </div>
          </section>

          {/* Section 10 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              10. Юридический статус и контакты
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>10.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Исполнителем является самозанятый Симонян Эрик Каренович, ИНН 231142064831.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>10.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  Юридические обращения, претензии и запросы направляются на aiora.help@mail.ru. Укажите email аккаунта, предмет обращения и сведения, позволяющие определить заказ или событие. Общий срок ответа — до 10 рабочих дней, если законом для соответствующего требования не предусмотрен иной срок.
                </p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>10.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>
                  К отношениям сторон применяется законодательство Российской Федерации. Стороны могут попытаться урегулировать разногласия через обращение к Исполнителю. Это не ограничивает право Пользователя обратиться в уполномоченный орган или суд в порядке, установленном законом.
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
