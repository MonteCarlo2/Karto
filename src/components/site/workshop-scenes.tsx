"use client";
/* eslint-disable @next/next/no-img-element */
import { Fragment, useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, Camera, ChartNoAxesColumn, Image as ImageIcon, Layers, MessageSquare, MousePointer2, Plus, Settings, Star, Video } from "lucide-react";
import { useCalm } from "./shared";
import d from "./workshop-scenes.module.css";

type Scene = "flow" | "creative" | "replies" | "unit" | "seo" | "brand";
const names: Record<Scene,string> = { flow: "Понимание", creative: "Мои работы", replies: "Автоответы", unit: "Юнит-экономика", seo: "SEO-описания", brand: "Создать бренд" };
function Flow({step}:{step:number}) {return <><div className={d.stagebar}><div className={d.flowTitle}><b>{["Понимание","Описание","Визуал","Цена"][step]}</b><small>{["Соберём основу: что это и как лучше назвать.","Подготовим тексты для карточки.","Создадим визуал товара.","Сравним предложения."][step]}</small></div>{["Понимание","Описание","Визуал","Цена"].map((x,i)=><span key={x} data-active={i===step} data-demo-target={i}><i>{i+1}</i>{x}</span>)}</div>{step===0?<div className={d.realFlowIntro}><small>← Назад к выбору</small><h3>Название товара</h3><p>Дадим товару точное имя, которое любят маркетплейсы и покупатели.</p><label>Как назвать товар?</label><div className={d.input}>Свеча ароматическая из соевого воска</div><small>Под формат маркетплейса: выберите вариант или оставьте свой.</small><div className={d.flowNext}><span className={d.primary} data-demo-target="next">Принять и продолжить <ArrowRight/></span></div></div>:<div className={d.flowBody}><div className={d.flowLeft}><small>ВАШ ТОВАР</small><img src="/site/workshop-demo-candle.webp" alt=""/><b>Свеча ароматическая</b><p>Соевый воск · аромат инжира</p></div><div className={d.flowRight}>{step===1?<><h3>Описание товара</h3><p>Тексты и запросы для вашей карточки</p><div className={d.textCard}><b>Свеча ароматическая соевая «Инжир»</b><p>Ароматическая свеча из соевого воска создаёт уютную атмосферу дома. Нежные ноты инжира дополнят спокойный вечер.</p><p>Свеча в стеклянной банке подойдёт для отдыха и в подарок близким.</p></div><div className={d.tags}><span>соевая свеча</span><span>для дома</span><span>подарок</span></div></>:step===2?<><h3>Визуал для карточки</h3><p>Выберите стиль и создайте фотографии товара.</p><div className={d.flowGallery}>{[0,1,2].map(i=><div key={i} style={{backgroundImage:"url('/site/workshop-demo-candle.webp')",backgroundPosition:`${i*50}% center`}}/>)}</div><span className={d.primary} data-demo-target="next">Перейти к цене <ArrowRight/></span></>:<><h3>Анализ цены</h3><p>Сравнение предложений и рекомендации для товара.</p><div className={d.priceTiles}><div><small>Пример цены</small><b>1 490 ₽</b></div><div><small>Диапазон</small><b>1 200–1 800 ₽</b></div></div><div className={d.textCard}>Сравните похожие карточки перед выбором цены.</div></>}</div></div>}</>}
function Creative({step}:{step:number}){return <div className={d.creativeBody}><aside className={d.rail}><img className={d.creativeMark} src="/karto-assets/karto-mark-primary.svg" alt=""/><span className={d.creativeStudio}>▦<small>Мастерская</small></span><span><Camera/>Фото</span><span><Video/>Видео</span><span data-active><Layers/>Работы</span><span><Star/>Избранное</span></aside><div className={d.creativeContent}><div className={d.library}><span className={d.creativeBack}>←　Вернуться в мастерскую</span><b>Мои работы</b><span>Все</span><span>Фото</span><span>Видео</span></div><div className={d.gallery}>{[0,1,2].map((i)=><div key={i} data-active={step===2&&i===2} data-revealed={step>0||i===0} aria-hidden={step===0&&i!==0} data-demo-target={i}><div className={d.galleryPhoto} style={{backgroundImage:"url('/site/workshop-demo-candle.webp')",backgroundPosition:`${i*50}% center`}}/><span>{["Свеча на каменном столе", "Свеча крупным планом", "Свеча в утреннем свете"][i]}</span></div>)}</div><div className={d.prompt}>Свеча из соевого воска на каменном столе, мягкий утренний свет<div><Plus/><span>3:4</span><span>×1</span><i data-demo-target="generate"><ArrowRight/></i></div></div></div></div>}
function Replies({step}:{step:number}){const selected=step%3;const products=["Ароматическая свеча · Инжир","Свеча из соевого воска","Ароматическая свеча · Кедр"];const people=["Анна","Мария","Елена"];const reviews=["Свеча пришла целой, аромат приятный и ненавязчивый. Покупкой довольна!","Упаковано аккуратно, брала на подарок. Выглядит очень красиво.","Уютный аромат, горит ровно. Закажу ещё."];const answers=["Спасибо за отзыв! Рады, что аромат вам понравился и заказ пришёл в целости. Желаем уютных вечеров!","Спасибо за отзыв! Очень приятно, что вы выбрали нашу свечу в подарок. Надеемся, она порадует получателя.","Спасибо, что поделились впечатлением! Рады, что свеча вам понравилась. Будем ждать вас снова."];return <div className={d.inbox}><aside className={d.inboxRail}><span className={d.mark}><img src="/karto-assets/karto-mark-primary.svg" alt=""/></span><span className={d.miniLabel}>▦<small>Мастерская</small></span><div className={d.marketStack}><img src="/logos/marketplace-wildberries-app.png" alt=""/><img src="/logos/marketplace-ozon-app.png" alt=""/><img src="/logos/marketplace-yandex-market-app.png" alt=""/></div><span><Settings/></span><span className={d.railActive}><MessageSquare/></span><span><ChartNoAxesColumn/></span></aside><div className={d.inboxList}><h3>Мой магазин</h3><div className={d.inboxTabs}><b>✓　Подтверждение</b><span>◷　Авто-журнал</span></div><div className={d.inboxSearch}>⌕　 Найти отзыв или товар...</div><small>Отзывы магазина</small>{products.map((x,i)=><div className={d.inboxItem} data-selected={i===selected} data-demo-target={i} key={x}><img src="/site/workshop-demo-candle.webp" alt=""/><div><small>Wildberries · сегодня</small><b>{x}</b><span>{people[i]}</span><em>✓ ПОДТВЕРЖДЕНО</em><div className={d.stars}>★★★★★</div></div></div>)}</div><div className={d.inboxDetail}><div className={d.productHead}><img src="/site/workshop-demo-candle.webp" alt=""/><div><b>{products[selected]}</b><p>Wildberries · Мой магазин</p><small>Подробнее ↗</small></div></div><h4>Отзыв на товар</h4><div className={d.reviewLine}><span>Имя:</span> {people[selected]}</div><div className={d.reviewLine}><span>Оценка:</span> <i className={d.stars}>★★★★★</i></div><div className={d.reviewLine}><span>Отзыв:</span> {reviews[selected]}</div><div className={d.inboxAnswer} key={selected}><em>✓ ОТВЕТ ОТПРАВЛЕН</em><b>↳　Ответ на отзыв</b><p>Здравствуйте, {people[selected]}!</p><p>{answers[selected]}</p></div></div></div>}
function Unit({step}:{step:number}){return <div className={d.realCalc}><div className={d.realCalcTop}><div><h3>Юнит-экономика</h3><p>Рассчитайте примерные затраты и прибыль на Ozon и Wildberries — сразу для схем FBO и FBS</p></div><div className={d.marketTabs}><b><img src="/logos/marketplace-ozon-app.png" alt=""/> <span>Ozon<small>FBO и FBS</small></span></b><span><img src="/logos/marketplace-wildberries-app.png" alt=""/> <span>Wildberries<small>FBW и FBS</small></span></span></div></div><div className={d.calcGrid}><div className={d.calcPanel}><b>⬡　Параметры товара</b><label>КАТЕГОРИЯ</label><div className={d.input}>⌕　Маркер строительный</div><small>Строительство и ремонт · Инструменты для ремонта и строительства</small><div className={d.two}><div><label>Цена</label><div className={d.input}>₽　320</div></div><div><label>Вес</label><div className={d.input}>0,165　 кг</div></div></div><label>Габариты</label><div className={d.three}><div className={d.input}>20 см</div><div className={d.input}>15 см</div><div className={d.input}>40 см</div></div><small>Объём 12,0 л · расчётный объём 12,0 л</small><hr/><b>♧　Параметры доставки</b><div className={d.two}><div><label>Кластер отправки</label><div className={d.input}>Москва, МО и регионы</div></div><div><label>Кластер доставки</label><div className={d.input}>Москва, МО и регионы</div></div></div></div><div className={d.calcPanel}><b>Расчёт прибыли и затрат</b><small>Маркер строительный · 320 ₽</small><div className={d.metricGrid}><div><small>К переводу за товар</small><b>36 ₽</b><small>Выгоднее всего: FBO</small></div><div><small>Доля от цены</small><b>11,3%</b><small>Из цены 320 ₽</small></div><div><small>Расходы площадки</small><b>284 ₽</b><small>88,8% от цены</small></div></div><div className={d.calcRow}><span>Статья</span><span>FBO</span><span>FBS</span></div>{[["Цена товара","320 ₽","320 ₽"],["Вознаграждение Ozon","−134 ₽","−154 ₽"],["Эквайринг","−3 ₽","−3 ₽"],["Обработка и доставка","−147 ₽","−157 ₽"],["Затраты на Ozon за шт.","−284 ₽","−314 ₽"],["К начислению за товар","36 ₽","6 ₽"]].map(([a,b,c],i)=><Fragment key={a}><div className={d.calcRow} data-focus={i===3&&step===1} data-demo-target={i}><span>{i===3&&<span aria-hidden="true">{step===1?"⌄ ":"› "}</span>}{a}</span><b>{b}</b><b>{c}</b></div>{i===3&&step===1&&<div className={d.deliveryDetail}><span>Доля от цены товара</span><span>45,9%</span><span>49,1%</span></div>}</Fragment>)}</div></div></div>}
function Seo({step}:{step:number}){return <div className={d.seoShell}><div className={d.toolTitle}>SEO-описания <span>Как это работает</span></div><div className={d.realSeo}><div className={d.realSeoLeft}><b>Название товара</b><div className={d.input}>Свеча ароматическая из соевого воска</div><div className={d.addPhoto}><ImageIcon/> Добавить фото</div><b>Что важно сказать</b><div className={d.input}>Аромат инжира, хлопковый фитиль, стеклянная банка</div><div className={d.tags}><span>С юмором</span><span>Строго</span><span>Для подарка</span></div><b>Длина</b><div className={d.seoLengths}><span>Короче<small>700–1100 знаков</small></span><span>Авто<small>до 2000</small></span><span>Длиннее<small>2800–4000</small></span></div><div className={d.seoButton}>Собрать заново</div></div><div className={d.realSeoMain}><div className={d.seoStyles}>{["Официальное","Продающее","По разделам","Сбалансированное"].map((v,i)=><span key={v} data-current={step===i} data-demo-target={i}>{v}</span>)}</div><div className={d.seoToolbar}><span>Редактировать</span><b>Копировать описание</b></div><div className={d.seoArticle} key={step}><p>{["Ароматическая свеча из соевого воска создаёт уютную атмосферу дома и помогает сделать время отдыха ещё приятнее.","Добавьте уюта в каждый вечер: нежный аромат инжира наполнит дом теплом.","Аромат: мягкие ноты инжира. Материал: соевый воск и хлопковый фитиль.","Свеча из соевого воска с ароматом инжира станет уютной деталью вашего дома."][step]}</p><p>Лаконичная свеча в стеклянной банке дополнит интерьер спальни или гостиной. Хлопковый фитиль и соевый воск дополняют лаконичное оформление. Свеча подходит для домашнего отдыха, вечерних ритуалов и создания приятной атмосферы в комнате.</p><p>Свеча станет приятным подарком близкому человеку или небольшим знаком внимания для себя. Зажгите её во время чтения, отдыха или спокойного вечера дома. Стеклянная ёмкость гармонично смотрится на полке, столе или прикроватной тумбе.</p></div><div className={d.seoEdit}>Что изменить? Например: добавь информацию о подарке　　Переделать</div></div><div className={d.realSeoSide}><b>Название</b><small>Нажмите, чтобы скопировать</small><div>Свеча ароматическая соевая «Инжир»</div><div>Свеча из соевого воска для дома</div><b>Поисковые запросы</b><div className={d.tags}><span>свеча соевая</span><span>для дома</span><span>подарок</span></div></div></div></div>}
function Brand({step}:{step:number}){const phase=step%3;const active=phase+2;return <div className={d.realBrand}><div className={d.brandBack}>←　Вернуться в мастерскую</div><span className={d.brandMemory}>бренд-память</span><span className={d.brandCount}>{active+1}/7</span><aside className={d.brandSteps}><small>НАСТРОЙКА</small>{["Название","Ниша","Описание","Цвета","Стиль","Тон","Логотип"].map((x,i)=><span key={x} data-current={i===active} data-demo-target={i - 2}><small>{String(i+1).padStart(2,"0")}</small>{x}</span>)}</aside><div className={d.brandWork} key={phase}><small>Товары для дома</small>{phase===0?<><h3>Что важно знать о бренде?</h3><p>Опишите товары, аудиторию и ощущение, которое должны давать изображения. Чем больше информации вы дадите, тем точнее мы подстроимся под ваш магазин.</p><span className={d.brandChip}>Товары для дома</span><div className={d.brandTextarea}>Создаём уютные вещи для дома: ароматические свечи из соевого воска в спокойной природной палитре.</div><small>Минимум 20 символов.</small></>:phase===1?<><h3>Какие цвета ближе бренду?</h3><p>Мы предлагаем сочетания, чтобы вам не приходилось собирать палитру с нуля.</p><div className={d.palettes}>{[["#e8ded1","#c9a787","#8c695a","#3d4e3d"],["#e1e6dc","#9cae9f","#688274","#344b40"],["#f2eadf","#d0bba0","#b28361","#604637"]].map((colors,i)=><div key={i} data-selected={i===0}><div>{colors.map(color=><i key={color} style={{backgroundColor:color}}/>)}</div><b>{["Тёплый натуральный","Природный","Мягкий песочный"][i]}</b></div>)}</div></>:<><h3>Выберите визуальный стиль.</h3><p>Стиль поможет сохранить единое настроение фотографий и карточек вашего бренда.</p><div className={d.styleChoices}>{["Естественный свет","Уютный интерьер","Минимализм"].map((name,i)=><div key={name} data-selected={i===0}><div style={{backgroundImage:"url('/site/workshop-demo-candle.webp')",backgroundPosition:`${i*50}% center`}}/><b>{name}</b></div>)}</div></>}<div className={d.brandNext} data-demo-target="next">Далее　 →</div></div></div>}

const sceneSteps: Record<Scene, readonly string[]> = {
  flow: ["next", "2", "next"],
  creative: ["generate", "2"],
  replies: ["1", "2"],
  unit: ["3"],
  seo: ["1", "2", "3"],
  brand: ["next", "next"],
};

function SceneContents({ kind, step }: { kind: Scene; step: number }) {
  switch (kind) {
    case "flow":
      return (
        <div className={d.sceneStack}>
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className={d.sceneLayer} data-active={step === index} aria-hidden={step !== index}>
              <Flow step={index} />
            </div>
          ))}
        </div>
      );
    case "creative":
      return <Creative step={step} />;
    case "replies":
      return <Replies step={step} />;
    case "unit":
      return <Unit step={step} />;
    case "seo":
      return <Seo step={step} />;
    case "brand":
      return <Brand step={step} />;
  }
}

type Pointer = { x: number; y: number; pressed: boolean };

export function WorkshopScene({ kind }: { kind: Scene }) {
  const ref = useRef<HTMLDivElement>(null);
  const calm = useCalm();
  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState(0);
  const [pointer, setPointer] = useState<Pointer | null>(null);
  const targets = sceneSteps[kind];

  useEffect(() => {
    const frame = ref.current;
    if (!frame || calm) return;
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting);
      if (!entry.isIntersecting) {
        setStep(0);
        setPointer(null);
      }
    }, { threshold: 0.5 });
    observer.observe(frame);
    return () => observer.disconnect();
  }, [calm]);

  useEffect(() => {
    const frame = ref.current;
    if (!frame || calm || !visible || step >= targets.length) return;

    const aim = window.setTimeout(() => {
      const scope = frame.querySelector('[data-active="true"][aria-hidden="false"]') ?? frame;
      const target = scope.querySelector('[data-demo-target="' + targets[step] + '"]');
      if (!target) return;
      const area = frame.getBoundingClientRect();
      const control = target.getBoundingClientRect();
      setPointer({
        x: (control.left + control.width * 0.65 - area.left) / area.width * 100,
        y: (control.top + control.height * 0.52 - area.top) / area.height * 100,
        pressed: false,
      });
    }, step === 0 ? 450 : 1240);
    const press = window.setTimeout(() => {
      setPointer((previous) => previous && { ...previous, pressed: true });
    }, step === 0 ? 790 : 1580);
    const advance = window.setTimeout(() => {
      setPointer(null);
      setStep(step + 1);
    }, step === 0 ? 925 : 1715);

    return () => [aim, press, advance].forEach(window.clearTimeout);
  }, [calm, step, targets, visible]);

  return (
    <div ref={ref} className={d.frame} aria-label={"Демонстрация интерфейса: " + names[kind]}>
      <SceneContents kind={kind} step={calm ? targets.length : step} />
      {pointer && !calm && (
        <span
          className={d.demoPointer}
          data-pressed={pointer.pressed}
          style={{ "--x": pointer.x + "%", "--y": pointer.y + "%" } as CSSProperties}
          aria-hidden="true"
        >
          <MousePointer2 />
        </span>
      )}
    </div>
  );
}
