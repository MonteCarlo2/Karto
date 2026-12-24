"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { CookieSettingsButton } from "@/components/analytics/cookie-consent-banner";

export default function PrivacyPage() {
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
          Политика конфиденциальности KARTO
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
          {/* Введение */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              Введение
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Настоящая Политика конфиденциальности раскрывает, какие сведения обрабатываются при использовании сайта karto.pro и платформы KARTO, для каких целей они нужны, кому могут предоставляться и какие права имеет субъект персональных данных. Политика распространяется на посещение сайта, регистрацию, работу в кабинете и Мастерской, демонстрационный режим, оплату, обращения в поддержку и подключённые интеграции.</p>
              </div>
            </div>
          </section>

          {/* Section 1 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              1. Общие положения
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>1.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Оператор персональных данных — Симонян Эрик Каренович, плательщик налога на профессиональный доход, ИНН 231142064831. Контакт по вопросам обработки персональных данных — aiora.help@mail.ru.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>1.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Политика применяется к посетителям, пользователям, представителям продавцов и лицам, которые обращаются в поддержку. Персональные данные — сведения, относящиеся к определённому или определяемому физическому лицу. Сведения о товарах и иных объектах учёта подпадают под правила о персональных данных в той мере, в какой относятся к такому лицу.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>1.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Политика является информационным документом. Если закон требует согласия на обработку, Оператор получает его отдельно от иных документов. Условия договора, его исполнение и самостоятельные требования законодательства могут служить отдельными правовыми основаниями. Более подробный порядок описан в Политике по обработке данных пользователей.</p>
              </div>
            </div>
          </section>

          {/* Section 2 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              2. Категории собираемой информации
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>2.1. Сведения, предоставляемые пользователем</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>При регистрации и входе обрабатываются адрес электронной почты, имя или отображаемое имя, идентификатор аккаунта, данные сессии и сведения выбранного способа входа. Дополнительно обрабатываются поля, заполненные пользователем, включая настройки профиля и каналы связи.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>2.2. Сведения, собираемые при работе сайта</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>При обращении к Сервису могут обрабатываться IP-адрес, сведения о браузере и устройстве, журналы ошибок и действий, идентификаторы сессии, значения cookie и локального хранилища. В демонстрационном режиме технические идентификаторы используются также для поддержания сессии и применения ограничений.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>2.3. Сведения подключённого магазина</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>В объёме выбранных функций и предоставленных полномочий могут обрабатываться идентификаторы магазина и товаров, сведения о карточках, продажах, ценах, остатках, поставках, рекламе, вопросах и отзывах. Если маркетплейс передаёт сведения о покупателях, они обрабатываются в пределах цели функции и полномочий продавца.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>2.4. Рабочие материалы, обращения и расчёты</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>В зависимости от действий пользователя обрабатываются файлы, запросы к Агенту, история переписки и действий, задачи, результаты генерации, обращения и связанные с ними контакты. Для расчётов используются сведения о тарифе, сумме, статусе и идентификаторе платежа, чеках, возвратах и состоянии подписки.</p>
              </div>
            </div>
          </section>

          {/* Section 3 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              3. Цели обработки данных
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>3.1. Предоставление Сервиса</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Создание и ведение аккаунта, вход, подключение магазинов, синхронизация, аналитика, работа Агента, Мастерской и автоматизаций, выполнение заказов и техническая поддержка. Оператор определяет объём данных исходя из запрошенной функции и применимого основания, в том числе необходимости заключения или исполнения договора.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>3.2. Расчёты, безопасность и законные обязанности</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Проведение и сопровождение платежей, учёт услуг, оформление чеков и возвратов, защита доступа, обнаружение технических ошибок и злоупотреблений, рассмотрение обращений и исполнение предусмотренных законом обязанностей.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>3.3. Аналитика и сообщения</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Служебные сообщения связаны с функционированием аккаунта, оплаченной услугой или безопасностью. Рекламная рассылка осуществляется при наличии самостоятельного согласия с возможностью отказа. Сбор данных через необязательные средства веб-аналитики описан в разделах 8 и 9.</p>
              </div>
            </div>
          </section>

          {/* Section 4 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              4. Особенности обработки данных ИИ-функциями
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>4.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Для выполнения выбранной функции модель может получить запрос пользователя, относящиеся к задаче сообщения, материалы или данные магазина. Объём передаваемых сведений зависит от интерфейса, настроек и этапа обработки. Сведения, передаваемые модели, могут содержать персональные данные, если они есть в исходных материалах.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>4.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Пользователю следует исключать из запросов API-ключи, пароли, платёжные реквизиты, изображения документов и иные сведения, которые не нужны для работы функции. При использовании материалов третьих лиц следует заранее убедиться в наличии правового основания для предоставления сведений.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>4.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Передача материалов для выполнения запроса и их использование для обучения модели являются различными целями обработки. Использование сведений о пользователе для отдельной цели требует самостоятельного правового основания. Сроки технического хранения у внешнего поставщика зависят от режима обработки и подлежат сверке по применяемой конфигурации.</p>
              </div>
            </div>
          </section>

          {/* Section 5 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              5. Передача данных третьим лицам
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>5.1. Инфраструктура и выполнение запросов</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Серверы приложения размещены в России. Для базы данных и аутентификации используется Supabase. Для исполнения выбранных функций Оператор может предоставлять необходимый объём данных поставщикам хостинга, хранения, доставки сообщений и ИИ. В коде Сервиса предусмотрены подключения OpenRouter и EvoLink. Конкретный поставщик и состав запроса зависят от функции и производственной конфигурации.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>5.2. Маркетплейсы, мессенджер и уполномоченные органы</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>При использовании интеграции сведения обмениваются с выбранным маркетплейсом. При подключении Telegram сообщения или события направляются в привязанный чат в соответствии с настройками. Данные также могут предоставляться компетентным органам при наличии предусмотренного законом основания.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>5.3. Оплата</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Платежи проводятся через ЮKassa. Полный номер банковской карты и код безопасности вводятся на стороне платёжного сервиса. KARTO получает сведения, необходимые для сопровождения платежа, включая статус, сумму и идентификатор операции, а при согласованном автопродлении — необходимые технические сведения о сохранённом способе оплаты.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>5.4. Роли и трансграничная передача</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Внешний получатель может обрабатывать данные по поручению Оператора или на самостоятельном правовом основании в зависимости от вида услуги. При поручении обработки применяются требования части 3 статьи 6 Федерального закона от 27 июля 2006 года № 152-ФЗ «О персональных данных». Трансграничная передача подчиняется статье 12 этого закона, в том числе применимым требованиям к предварительному уведомлению уполномоченного органа. Размещение серверов приложения в России само по себе не устанавливает местонахождение базы Supabase и других систем обработки.</p>
              </div>
            </div>
          </section>

          {/* Section 6 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              6. Хранение и защита данных
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>6.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>При сборе персональных данных граждан Российской Федерации применяются требования части 5 статьи 18 Федерального закона № 152-ФЗ. Географическое размещение базы данных, инфраструктуры авторизации и иных систем проверяется отдельно. Фактический регион базы Supabase к моменту подготовки этого проекта не подтверждён.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>6.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Меры по обеспечению безопасности принимаются с учётом целей, характера обработки и применимых требований. Сервис использует разграничение доступа, защищённые каналы связи и серверную защиту ключей подключений. При подозрении на компрометацию пользователь может обратиться в поддержку и отозвать доступ в соответствующей внешней системе.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>6.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Данные сохраняются в течение срока, необходимого для цели обработки, либо в течение срока, установленного законом или применимым договором. Отдельные сведения о расчётах и обращениях могут сохраняться после удаления аккаунта, пока для этого действует самостоятельное основание. Когда соответствующие цели и основания прекращаются, данные прекращают обрабатывать и уничтожают или обезличивают в установленном порядке.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>6.4</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Запросы о доступе, уточнении, блокировании и уничтожении данных рассматриваются в сроки и порядке, предусмотренные статьями 14, 20 и 21 Федерального закона № 152-ФЗ. Удаление аккаунта, отзыв согласия и отключение интеграции могут повлечь разные последствия для дальнейшей обработки.</p>
              </div>
            </div>
          </section>

          {/* Section 7 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              7. Права Пользователя
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>7.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Субъект вправе получить предусмотренные законом сведения об обработке, потребовать уточнения неточных данных, их блокирования или уничтожения в предусмотренных законом случаях, отозвать согласие и обжаловать действия Оператора в Роскомнадзор или суд.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>7.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Для обращения укажите суть запроса, адрес аккаунта при его наличии и сведения, позволяющие связать запрос с обработкой. Оператор вправе запросить необходимые сведения для подтверждения личности и полномочий представителя. Пароли, API-ключи, коды входа и полные платёжные реквизиты направлять не следует.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>7.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Отзыв согласия прекращает обработку на этом основании. При наличии самостоятельного законного основания обработка может продолжаться в необходимых пределах. При отключении маркетинговых сообщений служебные уведомления могут продолжать поступать на отдельном основании.</p>
              </div>
            </div>
          </section>

          {/* Section 8 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              8. Использование файлов Cookies
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>8.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Технические cookie и записи в локальном хранилище используются для авторизации, поддержания сессии, защиты и сохранения выбранных настроек, включая выбор категорий cookie.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>8.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Пользователь может выбрать необходимые cookie либо разрешить необязательную аналитику через баннер. Выбор сохраняется на устройстве. Выбор можно изменить в любой момент на этой странице. Блокировка технических cookie может повлиять на вход и сохранение настроек. <CookieSettingsButton /></p>
              </div>
            </div>
          </section>

          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              9. Использование систем веб-аналитики
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>9.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>При включённой аналитике на сайте может работать Яндекс Метрика. Сервис собирает сведения о посещениях и взаимодействиях, включая параметры устройства и браузера, переходы, клики и события сессии. Вебвизор, карта кликов и автоматическое отслеживание переходов по ссылкам отключены. Получаемые сведения используются для оценки работы интерфейса и выявления затруднений при его использовании.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>9.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Необязательная веб-аналитика включается при соответствующем выборе пользователя. Порядок обработки сведений поставщиком описан в условиях использования и материалах о конфиденциальности Яндекса. Управление выбором описано в пункте 8.2.</p>
              </div>
            </div>
          </section>

          {/* Section 9 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              10. Политика в отношении несовершеннолетних
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>10.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>KARTO предназначен для профессиональной работы с магазинами. Сервис не ориентирован на использование лицами младше 18 лет. Если Оператору стало известно, что данные несовершеннолетнего получены без необходимого основания, обращение рассматривается в установленном законом порядке.</p>
              </div>
            </div>
          </section>

          {/* Section 10 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              11. Изменения Политики
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>11.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Оператор публикует новую редакцию с датой её применения. При изменении целей, объёма или способов обработки Оператор проверяет необходимость отдельного согласия и иных действий, предусмотренных законом. Обновление текста Политики само по себе не заменяет такого согласия.</p>
              </div>
            </div>
          </section>

          {/* Section 11 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              12. Контакты
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>12.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>По вопросам конфиденциальности, реализации прав субъекта и отзыва согласия обращайтесь на aiora.help@mail.ru. Оператор — Симонян Эрик Каренович, ИНН 231142064831.</p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
