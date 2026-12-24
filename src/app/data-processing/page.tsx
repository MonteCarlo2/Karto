"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

export default function DataProcessingPage() {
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
          Политика по обработке данных пользователей платформы KARTO
        </h1>

        {/* Sub-information */}
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 mb-16 text-sm text-gray-600 max-w-3xl mx-auto" suppressHydrationWarning>
          <p suppressHydrationWarning>Проект новой редакции для согласования</p>
          <span className="text-gray-400">•</span>
          <p suppressHydrationWarning>Дата вступления в силу будет указана при публикации</p>
          <span className="text-gray-400">•</span>
          <p suppressHydrationWarning>Оператор: Самозанятый Симонян Эрик Каренович, ИНН 231142064831</p>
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
                <p className="text-[15px] leading-6" suppressHydrationWarning>Настоящая Политика определяет порядок обработки персональных данных в связи с использованием сайта karto.pro и платформы KARTO. Оператор — Симонян Эрик Каренович, плательщик налога на профессиональный доход, ИНН 231142064831. Обращения по вопросам обработки данных принимаются по адресу aiora.help@mail.ru.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>1.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Политика распространяется на посетителей сайта, пользователей, представителей продавцов, лиц, обращающихся в поддержку, и иных субъектов, чьи данные правомерно поступают при работе подключённого магазина. Она применяется в соответствии с Федеральным законом от 27 июля 2006 года № 152-ФЗ «О персональных данных» и иными обязательными нормами.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>1.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Оператор определяет цели до начала обработки, ограничивает состав данных необходимым объёмом, поддерживает их актуальность и прекращает обработку после достижения цели при отсутствии иного законного основания. Сведения магазина, включая контент и статистику, подпадают под требования к персональным данным в той мере, в какой относятся к определённому или определяемому физическому лицу.</p>
              </div>
            </div>
          </section>

          {/* Section 2 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              2. Термины и определения
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>2.1. Персональные данные и субъект</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Персональные данные — информация, прямо или косвенно относящаяся к определённому или определяемому физическому лицу. Субъект — такое физическое лицо, в том числе посетитель сайта или представитель продавца.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>2.2. Обработка и поручение обработки</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Обработка — действие или совокупность действий с персональными данными, в том числе сбор, хранение, использование, предоставление доступа, блокирование и уничтожение. Обработка по поручению производится другим лицом в пределах поручения Оператора. Самостоятельный оператор определяет цели и способы обработки в пределах своей деятельности.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>2.3. Блокирование, уничтожение и обезличивание</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Блокирование означает временное прекращение обработки, кроме случаев, когда обработка нужна для уточнения. Уничтожение исключает восстановление содержания персональных данных. Обезличивание исключает определение принадлежности данных конкретному субъекту без использования дополнительной информации.</p>
              </div>
            </div>
          </section>

          {/* Section 3 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              3. Категории и объем обрабатываемых данных
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>3.1. Посетители и пользователи демо</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Могут обрабатываться IP-адрес, сведения о браузере и устройстве, идентификаторы сессии, сведения о выборе аналитики и технические события. В демо могут обрабатываться сообщения, которые посетитель сам отправляет Агенту. Показатели демонстрационного магазина условны.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>3.2. Пользователи, представители продавцов и заявители</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Обрабатываются email, имя или отображаемое имя, идентификатор аккаунта, данные сеанса и сведения выбранного способа входа, заполненные настройки, контактные сведения, содержание и история обращений. В зависимости от выбранной функции могут обрабатываться загруженные файлы, метаданные, переписка, планы и результаты обработки.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>3.3. Данные подключённого магазина</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>При разрешённом подключении и в объёме доступных функций могут обрабатываться идентификаторы магазина, товары и карточки, заказы, продажи, поставки, отзывы, вопросы, рекламные данные, финансовые показатели и технические сведения об интеграции. Данные покупателей и иных лиц могут поступать в составе доступных сведений маркетплейса.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>3.4. Расчёты и учёт</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Для платных услуг обрабатываются сведения о выбранном тарифе, сумма, дата, статус и идентификатор операции, информация о чеках, возвратах и подписке. При автопродлении может использоваться технический идентификатор способа оплаты. Полные реквизиты карты и код безопасности вводятся в платёжном сервисе.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>3.5. Ограничение состава</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Платформа не предназначена для целенаправленного сбора специальных категорий или биометрических персональных данных для установления личности. Не следует загружать документы, изображения людей, медицинские данные или иные сведения повышенной чувствительности, если они не нужны для выбранной функции и отсутствует надлежащее правовое основание.</p>
              </div>
            </div>
          </section>

          {/* Section 4 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              4. Цели обработки данных
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>4.1. Предоставление аккаунта и услуг</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Регистрация, аутентификация, сохранение настроек, консультации и исполнение заказа. Используются данные аккаунта, технические сведения сеанса, настройки и необходимые материалы, в пределах срока предоставления доступа, оказания услуги и решения связанных обращений.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>4.2. Интеграции и функции продавца</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Синхронизация с маркетплейсом, показ аналитики, товарной матрицы и событий, работа Агента, Мастерской, уведомлений и разрешённых автоматизаций. Обрабатывается объём данных магазина и рабочих материалов, необходимый для выбранной функции, в период подключения или выполнения запроса. Дальнейшее хранение ранее полученных сведений определяется пунктом 6.5.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>4.3. Платежи и соблюдение закона</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Сопровождение покупок, подписок, чеков и возвратов, ведение учёта и исполнение законных требований. Обрабатываются сведения из пункта 3.4 и данные для подтверждения заказа в течение срока, определяемого применимыми обязанностями и основаниями хранения.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>4.4. Безопасность, поддержка и аналитика</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Технические данные и сведения об обращениях используются для диагностики, предотвращения злоупотреблений, проверки спорных операций и ответа пользователю. Необязательная веб-аналитика используется согласно Политике конфиденциальности и выбору пользователя.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>4.5. Служебные и рекламные сообщения</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>В пределах предоставляемой услуги контакты используются для сообщений по аккаунту, платежам, безопасности и подключённым уведомлениям. У рекламных сообщений отдельная цель и основание. После отказа от рекламы обработка для этой цели прекращается в установленном законом порядке.</p>
              </div>
            </div>
          </section>

          {/* Section 5 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              5. Правовые основания обработки
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>5.1. Договор и требования закона</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Обработка осуществляется при наличии основания, предусмотренного статьёй 6 Федерального закона № 152-ФЗ, в частности когда она необходима для заключения договора по инициативе субъекта или его исполнения либо для исполнения установленной законом обязанности. Для каждой цели применяется основание, соответствующее фактическим операциям и роли сторон.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>5.2. Согласие и иные основания</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Если основанием служит согласие, оно оформляется отдельно от иных документов и может быть отозвано. Само ознакомление с Политикой не является согласием. При обработке для осуществления прав и законных интересов Оператор учитывает права и свободы субъекта. Для рекламы по сетям электросвязи применяется требование о предварительном согласии адресата.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>5.3. Данные продавца и его покупателей</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Продавец передаёт сведения в рамках своих полномочий и обязан иметь необходимое правовое основание. Если KARTO обрабатывает данные по поручению продавца, цели, категории данных, операции, обязанности по защите и порядок взаимодействия определяются поручением с учётом части 3 статьи 6 Федерального закона № 152-ФЗ. Наличие подключения само по себе не заменяет поручения там, где оно необходимо.</p>
              </div>
            </div>
          </section>

          {/* Section 6 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              6. Порядок сбора, хранения и передачи данных
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>6.1. Операции и источники</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Данные поступают от субъекта и уполномоченного представителя, при работе сайта, из подключённых кабинетов, а также от сервисов входа, оплаты и связи. Обработка может выполняться с использованием средств автоматизации или без них и включать сбор, запись, систематизацию, накопление, хранение, уточнение, извлечение, использование, предоставление доступа, блокирование, удаление, обезличивание и уничтожение в пределах соответствующей цели.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>6.2. Локализация и трансграничная передача</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Серверы приложения размещены в России. Для базы данных и авторизации используется Supabase. Регион инфраструктуры Supabase и место обработки по отдельным интеграциям подлежат подтверждению по рабочей конфигурации. При сборе данных граждан РФ применяются требования части 5 статьи 18 Федерального закона № 152-ФЗ. Трансграничная передача, когда она осуществляется, подчиняется требованиям статьи 12, включая предусмотренное законом предварительное уведомление. Размещение приложения в РФ само по себе не подтверждает выполнение требований к базам данных.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>6.3. Получатели данных</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Для предусмотренных функций данные могут быть доступны поставщикам хостинга, авторизации, хранения, платежей, доставки сообщений и ИИ, а также маркетплейсам при подключении пользователем. Используются только сведения, необходимые для соответствующей операции. Доступ органов государственной власти предоставляется на предусмотренном законом основании. Категории получателей и их роли также описаны в Политике конфиденциальности.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>6.4. Защита данных</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Оператор ограничивает доступ по ролям, применяет защищённые каналы передачи и серверную защиту ключей интеграций, осуществляет проверку обращений о нарушениях. При инциденте принимаются меры по прекращению неправомерного доступа, восстановлению контроля и уведомлению уполномоченного органа в предусмотренных законом случаях и сроки.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>6.5. Сроки и завершение обработки</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Сведения аккаунта и рабочих данных хранятся, пока это необходимо для работы аккаунта, исполнения договора и связанных обращений. Оплата, возвраты и обязательный учёт могут требовать хранения в течение предусмотренного законом срока. Сведения, относящиеся к спору, могут сохраняться, пока действует необходимое для его рассмотрения законное основание. При достижении цели данные прекращают обрабатывать, уничтожают или обезличивают в порядке статьи 21 Федерального закона № 152-ФЗ при отсутствии другого основания.</p>
              </div>
            </div>
          </section>

          {/* Section 7 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              7. Права пользователя
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>7.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Субъект может получить сведения об обработке, потребовать уточнения неточных данных, блокирования или уничтожения при наличии законных оснований, потребовать прекращения обработки, отозвать согласие и обжаловать действия Оператора в Роскомнадзор или суд.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>7.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Запрос направляется на aiora.help@mail.ru. Укажите предмет запроса и сведения, по которым можно найти аккаунт или факт обработки. Для предоставления сведений Оператор может запросить предусмотренные законом данные для идентификации субъекта и подтверждение полномочий представителя. Пароль, API-ключ и полный номер банковской карты направлять не требуется.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>7.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Сведения об обработке предоставляются в сроки статей 14 и 20 Федерального закона № 152-ФЗ. По общему правилу срок ответа на надлежащий запрос о доступе составляет десять рабочих дней со дня получения и может быть продлён не более чем на пять рабочих дней при направлении мотивированного уведомления. К уточнению, блокированию, прекращению обработки и уничтожению применяются отдельные сроки статьи 21.</p>
              </div>
            </div>
          </section>

          {/* Section 8 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              8. Удаление данных и отзыв согласия
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>8.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Отключение интеграции прекращает дальнейшее получение сведений по ней в КАРТО. Для прекращения доступа на стороне маркетплейса Пользователь также может отозвать выданный ключ. Ранее полученные сведения обрабатываются до прекращения применимого законного основания. Удаление аккаунта, отключение автопродления и отказ от конкретной обработки регулируются отдельно.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>8.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Запрос на прекращение обработки, удаление или отзыв согласия можно направить по контактному адресу Оператора. Ограничения самостоятельного удаления в интерфейсе не изменяют права субъекта и не заменяют рассмотрение обращения Оператором.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>8.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Если обработка осуществлялась на основании согласия, после его отзыва Оператор прекращает такую обработку и уничтожает данные при отсутствии необходимости их дальнейшего хранения на самостоятельном законном основании. Когда применим предусмотренный статьёй 21 срок уничтожения, он исчисляется со дня достижения цели или поступления отзыва соответственно. Если уничтожение в установленный срок невозможно, данные блокируются и уничтожаются в специальный срок, установленный законом.</p>
              </div>
            </div>
          </section>

          {/* Section 9 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              9. Заключительные положения
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>9.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Редакция применяется с указанной даты. Публикация изменений не означает согласия субъекта на новые цели или обработку в большем объёме. При необходимости Оператор получает соответствующее согласие отдельно.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>9.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Вопросы, не урегулированные настоящей Политикой, решаются в соответствии с законодательством Российской Федерации. Сведения о работе с файлами cookie, веб-аналитикой и передачей данных при использовании конкретных функций дополнительно раскрываются в Политике конфиденциальности и Политике использования искусственного интеллекта.</p>
              </div>
            </div>
          </section>

          {/* Контакты */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              Контакты Оператора
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Симонян Эрик Каренович, ИНН 231142064831. Электронная почта для запросов — aiora.help@mail.ru.</p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
