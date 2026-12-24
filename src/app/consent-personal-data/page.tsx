"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

export default function ConsentPersonalDataPage() {
  const router = useRouter();

  return (
    <div className="min-h-screen bg-[#f5f3ef] relative" suppressHydrationWarning>
      <div className="container mx-auto px-6 py-12 max-w-4xl" suppressHydrationWarning>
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

        <h1 className="text-4xl font-bold text-gray-900 mb-6 text-center" style={{ fontFamily: "var(--font-playfair), serif" }} suppressHydrationWarning>
          Согласие на обработку персональных данных пользователей платформы KARTO
        </h1>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 mb-16 text-sm text-gray-600 max-w-3xl mx-auto" suppressHydrationWarning>
          <p suppressHydrationWarning>Проект новой редакции для согласования</p>
          <span className="text-gray-400">•</span>
          <p suppressHydrationWarning>Оператор: самозанятый Симонян Эрик Каренович (ИНН 231142064831)</p>
        </div>

        <div className="max-w-3xl mx-auto space-y-8 text-gray-800" style={{ fontFamily: "var(--font-geist-sans), system-ui, sans-serif" }} suppressHydrationWarning>
          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: "var(--font-playfair), serif" }} suppressHydrationWarning>
              1. Суть согласия
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>1.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Я, пользователь платформы KARTO, действуя свободно, своей волей и в своём интересе, даю Симоняну Эрику Кареновичу, ИНН 231142064831 (далее — Оператор), конкретное, предметное, информированное, сознательное и однозначное согласие на обработку указанных ниже персональных данных для указанных в разделе 3 целей.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>1.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Я предоставляю согласие отдельным действием в форме регистрации на karto.pro после ознакомления с настоящим текстом. Простое посещение сайта, вход в существующий аккаунт, оплата или заполнение другой формы сами по себе не означают предоставления настоящего согласия.</p>
              </div>
            </div>
          </section>

          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: "var(--font-playfair), serif" }} suppressHydrationWarning>
              2. Перечень обрабатываемых данных
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>2.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Согласие относится к адресу электронной почты, имени или отображаемому имени, указанным мной при регистрации, идентификатору создаваемого аккаунта, а также к сведениям о действии, которым я предоставил согласие. Последние могут включать дату, время, способ подтверждения и идентификатор редакции текста, если они фиксируются Оператором.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>2.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Настоящее согласие не распространяется на рекламные рассылки, необязательную веб-аналитику, платёжные реквизиты, данные покупателей, материалы для моделей ИИ, специальные категории или биометрические персональные данные. Обработка других сведений, когда она необходима, осуществляется на самостоятельном применимом основании.</p>
              </div>
            </div>
          </section>

          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: "var(--font-playfair), serif" }} suppressHydrationWarning>
              3. Цели обработки данных
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>3.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Данные из пункта 2.1 могут обрабатываться в целях оформления регистрации, подтверждения адреса электронной почты, настройки профиля и направления служебных сообщений, связанных с регистрацией и доступом, в той части, в которой Оператор использует согласие как правовое основание.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>3.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Сведения о подтверждении используются для учёта предоставления, изменения или отзыва согласия. Если обработка для предоставления сервиса, предотвращения нарушений или исполнения обязательных требований имеет самостоятельное предусмотренное законом основание, оно применяется независимо от настоящего согласия.</p>
              </div>
            </div>
          </section>

          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: "var(--font-playfair), serif" }} suppressHydrationWarning>
              4. Условия и место обработки
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>4.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>В пределах заявленных целей допустимы сбор, запись, систематизация, накопление, хранение, уточнение, извлечение, использование, предоставление необходимого доступа в пределах поручения, блокирование, удаление и уничтожение данных. Обработка может выполняться с использованием средств автоматизации или без них.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>4.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Для работы регистрации могут привлекаться поставщики инфраструктуры, аутентификации и доставки служебных сообщений. Обработка по поручению допускается в необходимом для цели объёме и при соблюдении требований законодательства к поручению обработки. Сведения о категориях получателей и порядке передачи приведены в Политике конфиденциальности и Политике по обработке данных пользователей.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>4.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Серверы приложения размещены в России. Для базы и авторизации используется Supabase. Настоящее согласие не заменяет соблюдение требований к локализации данных, трансграничной передаче и уведомлениям, установленных Федеральным законом № 152-ФЗ. Публикация этой редакции не придаёт согласиям обратную силу.</p>
              </div>
            </div>
          </section>

          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: "var(--font-playfair), serif" }} suppressHydrationWarning>
              5. Срок действия и отзыв согласия
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>5.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Согласие действует со дня его предоставления до достижения целей обработки или до его отзыва, в зависимости от того, что наступит раньше.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>5.2</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Я вправе отозвать согласие, направив обращение на aiora.help@mail.ru. В обращении указываются адрес аккаунта, просьба об отзыве и сведения, позволяющие определить относящееся ко мне согласие. Для проверки личности Оператор может запросить необходимые сведения. Пароль, одноразовый код и ключи интеграций присылать не нужно.</p>
              </div>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>5.3</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>После отзыва Оператор прекращает обработку на основании настоящего согласия. При отсутствии самостоятельного законного основания и необходимости дальнейшего хранения данные уничтожаются в порядке и сроки статьи 21 Федерального закона от 27 июля 2006 года № 152-ФЗ «О персональных данных». Если сохраняется иное законное основание, продолжение обработки допускается только в соответствующих ему цели и объёме.</p>
              </div>
            </div>
          </section>

          <section suppressHydrationWarning>
            <h2 className="text-xl font-bold text-gray-900 mb-5" style={{ fontFamily: "var(--font-playfair), serif" }} suppressHydrationWarning>
              6. Связь с Политиками
            </h2>
            <div className="space-y-5" suppressHydrationWarning>
              <div suppressHydrationWarning>
                <p className="font-semibold text-gray-900 mb-2" suppressHydrationWarning>6.1</p>
                <p className="text-[15px] leading-6" suppressHydrationWarning>Настоящее согласие оформляется отдельно от Условий использования, Политики конфиденциальности, Политики по обработке данных пользователей и других подтверждаемых документов. Правила обработки, способы обращения и права субъекта дополнительно раскрываются в указанных политиках. Отдельное согласие на рекламу или необязательную аналитику настоящим документом не предоставляется.</p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
