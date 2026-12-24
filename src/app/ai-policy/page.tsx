"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

export default function AIPolicyPage() {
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
          Политика использования искусственного интеллекта (AI Policy) KARTO
        </h1>

        {/* Sub-information */}
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 mb-16 text-sm text-gray-600 max-w-3xl mx-auto" suppressHydrationWarning>
          <p suppressHydrationWarning>Проект новой редакции для согласования</p>
          <span className="text-gray-400">•</span>
          <p suppressHydrationWarning>Дата вступления в силу будет указана при публикации</p>
          <span className="text-gray-400">•</span>
          <p suppressHydrationWarning>Исполнитель: самозанятый Симонян Эрик Каренович (ИНН 231142064831)</p>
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
                <p className="text-[15px] leading-6" suppressHydrationWarning>Настоящая Политика определяет правила использования функций искусственного интеллекта (ИИ) на платформе KARTO. Она применяется совместно с Условиями использования KARTO, Политикой конфиденциальности, Политикой по обработке данных пользователей и, для платных функций, Политикой платежей.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>1.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Исполнитель предоставляет ИИ-функции для анализа данных магазина, подготовки пояснений, рекомендаций и планов, генерации и обработки текстов, изображений и видео, а также подготовки ответов покупателям. Состав функций зависит от тарифа, настроек, полномочий и доступности интеграций. Демо использует условный магазин, не применяет изменения к реальному кабинету и может ограничивать число запросов.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>1.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Результат ИИ может содержать неточные, неполные, устаревшие или вымышленные сведения. Это относится также к расчётам, выводам из данных маркетплейса, ссылкам, прогнозам и оценкам причин изменений. Рекомендация не подтверждает фактические свойства товара, не является профессиональной консультацией и не гарантирует определённый коммерческий результат.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>1.4</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Для принятия решения о заказах, ценах, рекламе и иных коммерческих действиях Пользователь сопоставляет ответ ИИ с первичными данными: отчётами площадки, своими документами и настройками магазина. В случае расхождения необходимо проверить источник, дату и период расчёта.</p>
              </div>
            </div>
          </section>

          {/* Section 2 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              2. Допустимое использование ИИ
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>2.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>ИИ-функции предназначены для правомерной работы с собственным магазином или магазином, которым Пользователь вправе управлять. Допускается анализ данных, подготовка материалов и ответов от имени продавца, составление планов и настройка доступной автоматизации в пределах правил Сервиса и маркетплейса.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>2.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Пользователь вправе использовать материалы, на обработку которых у него имеются необходимые права и разрешения. Обработка сведений о покупателях, сотрудниках и иных лицах допускается в пределах правового основания, цели операции и полномочий соответствующей стороны.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>2.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Интеграции используются в пределах выданных прав и возможностей публичного интерфейса маркетплейса. Подключение интеграции не предоставляет дополнительных прав на товары, материалы, данные или учётную запись другого лица.</p>
              </div>
            </div>
          </section>

          {/* Section 3 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              3. Запрещённое использование ИИ
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>3.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Запрещается использовать функции ИИ для незаконного оборота товаров, мошенничества, выдачи себя за другое лицо, дискриминации либо создания и распространения материалов, запрещённых законом.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>3.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Запрещается создавать контрафакт, неправомерно использовать чужие изображения, товарные знаки и иные охраняемые объекты, публиковать реалистичные изображения или голос реального лица без требуемого разрешения либо иного законного основания.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>3.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Запрещается формировать отзывы от имени покупателей, создавать фиктивные рейтинги, подделывать документы и заведомо вводить покупателя в заблуждение о товаре, его происхождении, характеристиках, результатах испытаний, сертификации или лечебных свойствах.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>3.4</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Запрещается использовать чужие ключи и учётные данные, обходить ограничения доступа или пытаться получить закрытые сведения и выполнить операции за пределами выданных полномочий.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>3.5</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>При выявлении запроса, противоречащего настоящей Политике, операция может быть заблокирована. Ограничения аккаунта применяются в порядке, предусмотренном Условиями использования и законом. Пользователь может обратиться за разъяснением согласно разделу 7.</p>
              </div>
            </div>
          </section>

          {/* Section 4 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              4. Ответственность Пользователя
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>4.1. Проверка перед использованием</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Пользователь проверяет фактические характеристики товара, состав, комплектность, размеры, гарантии, обязательные предупреждения и иные сведения, которые могут повлиять на решение покупателя. Перед размещением материалов он также проверяет права на изображения и обозначения, визуальные дефекты и применимые правила рекламы, маркировки и маркетплейса.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>4.2. Подтверждение действий Агента</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Ответ, рекомендация и проект плана сами по себе не являются подтверждением записи в магазине. Для операции, требующей подтверждения, Пользователь проверяет целевой кабинет, товар, сумму и другие параметры и подтверждает их через предусмотренный интерфейс. Изменение обрабатывается только при наличии необходимого разрешения, прав API и доступности соответствующей операции.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>4.3. Автоматизации и поручения</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Если Пользователь отдельно подтвердил и включил доступную автоматизацию, она может выполнять разрешённые операции без отдельного подтверждения каждого запуска в рамках заданных им параметров. Перед включением Пользователь проверяет условия срабатывания, доступные ограничения и последствия. Параметры можно изменить, а выполнение на будущее прекратить через предусмотренные средства управления. Отключение автоматизации само по себе не отменяет уже исполненную операцию.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>4.4. Проверка результата и обращение</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>При расхождении между данными KARTO и площадки Пользователь сверяет фактическое состояние у площадки и при необходимости сообщает об инциденте в поддержку. Если ошибка затрагивает действующую автоматизацию, её можно приостановить на время проверки. Модерация, доступность операции, ранжирование и иные решения, отнесённые к компетенции маркетплейса, регулируются его правилами.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>4.5. Ответственность сторон</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Обязанность Пользователя проверять материал и параметры операций не освобождает Исполнителя от ответственности за собственные действия и нарушения в случаях, предусмотренных законодательством. Неисполнение оплаченной услуги, ошибочное автоматическое действие и обращение о возврате рассматриваются с учётом обстоятельств, Условий использования, Политики платежей и закона.</p>
              </div>
            </div>
          </section>

          {/* Section 5 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              5. Обработка данных ИИ-моделями
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>5.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Для обработки выбранной задачи могут использоваться запрос, необходимые фрагменты переписки, рабочие материалы, сведения о товаре или магазине и технические параметры операции. В состав сведений могут входить персональные данные, если они содержатся в исходных материалах. Передача поставщику целиком обезличенного запроса не предполагается автоматически.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>5.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Пароли, ключи API, платёжные реквизиты и иные сведения, не необходимые для решения задачи, не следует включать в запросы и вложения. Учётные данные интеграции вводятся только в предназначенном для неё интерфейсе подключения. Обработка данных регулируется Политикой конфиденциальности и Политикой по обработке данных пользователей.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>5.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>При использовании внешнего поставщика объём запроса, техническое хранение и дальнейшая обработка зависят от выбранной функции и применимых условий обработки. Предоставление сведений для выполнения конкретного запроса отличается от их использования для обучения модели. Для обработки с новой самостоятельной целью необходимо отдельное правовое основание.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>5.4</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Сведения о категориях получателей, правах субъекта и ограничениях передачи приводятся в документах об обработке данных. Если предполагается решение, основанное исключительно на автоматизированной обработке персональных данных и влекущее юридические последствия для субъекта или иным образом затрагивающее его права и законные интересы, применяются требования статьи 16 Федерального закона № 152-ФЗ.</p>
              </div>
            </div>
          </section>

          {/* Section 6 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              6. Интеллектуальные права
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>6.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Права на исходные материалы сохраняются у их правообладателей. Пользователь предоставляет возможность обработки этих материалов в объёме, необходимом для оказания услуги по Условиям использования. При загрузке объекта Пользователь должен иметь права или разрешения, требуемые для его предоставления и преобразования.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>6.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Пользователь вправе применять результат в коммерческой деятельности в пределах, допустимых законом, условиями функции и правами третьих лиц. Предоставление результата не является договором об отчуждении исключительного права и не подтверждает, что на результат возникло исключительное право.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>6.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Вопрос об охраноспособности результата, об авторстве человека и об объёме принадлежащих прав решается по применимому законодательству с учётом конкретного творческого вклада и обстоятельств создания. Схожий результат может быть получен другими пользователями. До публикации, использования обозначения или подачи заявки на регистрацию необходимо проверить права третьих лиц и применимость выбранного правового режима.</p>
              </div>
            </div>
          </section>

          {/* Section 7 */}
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: 'var(--font-playfair), serif' }} suppressHydrationWarning>
              7. Контакты
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>7.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>О нарушении прав, недостоверном результате или спорном действии Агента можно сообщить на aiora.help@mail.ru. Укажите функцию, дату и время события, соответствующий товар или операцию, ожидаемый и фактический результат. При наличии приложите относящиеся к вопросу сведения без паролей, ключей, полных платёжных реквизитов и лишних персональных данных.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>7.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Исполнитель рассматривает обращение в порядке, предусмотренном Условиями использования и законом. Запросы о персональных данных направляются в порядке, предусмотренном Политикой по обработке данных пользователей.</p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
