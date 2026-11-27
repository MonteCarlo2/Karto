"use client";

import { useMemo } from "react";
import type { AnalyticsPeriod, InboxAnalyticsSnapshot } from "@/lib/auto-replies/inbox-analytics";
import type { StarKey } from "@/lib/auto-replies/settings-types";
import { ColumnsChart, DayChart, DonutChart, Spark, type DonutPart } from "@/components/seller-hub/hub-analytics-charts";
import { Card, chartColors, DataTable, EmptyNote, NumPill, ProductCell, StatBlock, Td, Th } from "@/components/seller-hub/hub-analytics-ui";
import { formatInt, hub, hubSans } from "@/components/seller-hub/hub-ui";

/** Аналитика отзывов в том же виде, что и аналитика агента: плитки, график по дням, кольца долей, таблица. */

const STAR_COLORS: Record<StarKey, string> = {
  "5": chartColors.green,
  "4": "#84CC16",
  "3": "#F5B301",
  "2": chartColors.amber,
  "1": chartColors.danger,
};
const ORDER: StarKey[] = ["5", "4", "3", "2", "1"];

export function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
}

const reviews = (n: number) => `${formatInt(n)} ${plural(n, "отзыв", "отзыва", "отзывов")}`;
const decimal = (n: number) => n.toFixed(1).replace(".", ",");

const isoDay = (ts: number) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/**
 * Ряд по дням без пропусков: дни без отзывов тоже должны быть видны на графике.
 * Очень длинную историю складываем по неделям, иначе столбики превращаются в штрихи.
 */
function dailySeries(timeline: InboxAnalyticsSnapshot["timeline"], period: AnalyticsPeriod) {
  const byDay = new Map<string, { count: number; rating: number }>();
  let first = Number.POSITIVE_INFINITY;
  for (const p of timeline) {
    const ts = Number(p.key);
    if (!Number.isFinite(ts)) continue;
    first = Math.min(first, ts);
    byDay.set(isoDay(ts), { count: p.count, rating: p.avgRating });
  }
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const span = period === "month" ? 30 : period === "quarter" ? 90 : Number.isFinite(first) ? Math.floor((today.getTime() - first) / 86_400_000) + 2 : 30;
  const days: Array<{ date: string; count: number; rating: number | null }> = [];
  for (let i = Math.max(span, 7) - 1; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = isoDay(d.getTime());
    const hit = byDay.get(key);
    days.push({ date: key, count: hit?.count ?? 0, rating: hit ? hit.rating : null });
  }
  if (days.length <= 120) return { days, weekly: false };
  const weeks: typeof days = [];
  for (let i = 0; i < days.length; i += 7) {
    const chunk = days.slice(i, i + 7);
    const count = chunk.reduce((s, x) => s + x.count, 0);
    const sum = chunk.reduce((s, x) => s + (x.rating ?? 0) * x.count, 0);
    weeks.push({ date: chunk[0]!.date, count, rating: count ? sum / count : null });
  }
  return { days: weeks, weekly: true };
}

function Chip({ children, tone }: { children: string; tone: "white" | "good" | "bad" }) {
  const style =
    tone === "white"
      ? { backgroundColor: "rgba(255,255,255,0.22)", color: "#fff" }
      : tone === "good"
        ? { backgroundColor: hub.greenSoft, color: hub.greenDark }
        : { backgroundColor: hub.dangerSoft, color: hub.danger };
  return (
    <span className="inline-flex rounded-full px-2.5 py-[2px] text-[13px] font-semibold tabular-nums" style={{ ...hubSans, ...style }}>
      {children}
    </span>
  );
}

function Meter({ value, color }: { value: number; color: string }) {
  return (
    <div className="h-2 overflow-hidden rounded-full" style={{ backgroundColor: "rgba(1,20,8,0.07)" }} aria-hidden>
      <div className="h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${Math.min(100, Math.max(0, value))}%`, backgroundColor: color }} />
    </div>
  );
}

function Donut({ title, hint, parts, center, centerLabel, empty }: { title: string; hint?: string; parts: DonutPart[]; center?: string; centerLabel: string; empty: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  return (
    <Card title={title} hint={hint}>
      {total > 0 ? (
        <DonutChart parts={parts} centerValue={center} centerLabel={centerLabel} size={184} legendSide="bottom" />
      ) : (
        <EmptyNote title="Пока пусто">{empty}</EmptyNote>
      )}
    </Card>
  );
}

export function AnalyticsReport({ s, textMode }: { s: InboxAnalyticsSnapshot; textMode: boolean }) {
  const negative = s.stars["1"] + s.stars["2"];
  const hourly = s.period === "day";
  const series = useMemo(() => dailySeries(s.timeline, s.period), [s.timeline, s.period]);
  const sparkCount = series.days.map((d) => d.count);
  const sparkRating = series.days.filter((d) => d.rating != null).map((d) => d.rating as number);
  const delta = typeof s.ratingDelta === "number" && s.ratingDelta !== 0 ? s.ratingDelta : null;
  const best = series.days.reduce((a, b) => (b.count > a.count ? b : a), series.days[0]!);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-6">
        <StatBlock
          hero
          className="col-span-2"
          label="Средняя оценка"
          color={chartColors.blue}
          value={decimal(s.averageRating)}
          delta={delta != null ? <Chip tone="white">{`${delta > 0 ? "+" : "−"}${decimal(Math.abs(delta))} к прошлому периоду`}</Chip> : undefined}
          sub={`из 5 · ${reviews(s.totalReviews)}`}
          spark={!hourly && new Set(sparkRating).size > 1 ? <Spark values={sparkRating} color="#FFFFFF" height={52} /> : undefined}
        />
        <StatBlock
          label="Отзывы"
          color={chartColors.teal}
          value={formatInt(s.totalReviews)}
          sub={`с текстом: ${formatInt(s.withText)}`}
          spark={!hourly && s.totalReviews > 0 ? <Spark values={sparkCount} color={chartColors.teal} /> : undefined}
        />
        {textMode ? null : (
          <>
            <StatBlock label="Отвечено" color={chartColors.green} value={`${s.responseRate}%`} sub={`${formatInt(s.repliesSent)} из ${formatInt(s.totalReviews)}`}>
              <Meter value={s.responseRate} color={chartColors.green} />
            </StatBlock>
            <StatBlock label="Ждут ответа" color={chartColors.amber} value={formatInt(s.repliesPending)} sub={s.repliesPending ? "подтвердите в «Ответах»" : "всё отвечено"}>
              <Meter value={s.totalReviews ? (s.repliesPending / s.totalReviews) * 100 : 0} color={chartColors.amber} />
            </StatBlock>
          </>
        )}
        <StatBlock label="Оценки 1–2" color={chartColors.danger} value={formatInt(negative)} sub={negative ? "стоит разобрать причины" : "негативных нет"}>
          <Meter value={s.sentimentPct.negative} color={chartColors.danger} />
        </StatBlock>
        {textMode ? (
          <>
            <StatBlock label="Пятёрки" color={chartColors.green} value={`${s.starsPct["5"]}%`} sub={reviews(s.stars["5"])}>
              <Meter value={s.starsPct["5"]} color={chartColors.green} />
            </StatBlock>
            <StatBlock label="С текстом" color={chartColors.violet} value={`${s.withTextPct}%`} sub={`${formatInt(s.withoutText)} только с оценкой`}>
              <Meter value={s.withTextPct} color={chartColors.violet} />
            </StatBlock>
          </>
        ) : null}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card
          title={hourly ? "Отзывы по часам" : series.weekly ? "Отзывы по неделям" : "Отзывы по дням"}
          hint={hourly ? "Сегодня" : best.count > 0 ? `${series.weekly ? "Самая активная неделя" : "Самый активный день"}: ${reviews(best.count)}` : "За выбранный период"}
        >
          {hourly ? (
            <ColumnsChart items={s.timeline.map((p) => ({ id: p.key, label: p.label, value: p.count, hint: `Средняя оценка ${decimal(p.avgRating)}` }))} height={300} unit="Отзывы" />
          ) : (
            <DayChart
              points={series.days.map((d) => ({ date: d.date, values: [d.count], note: d.rating != null ? `Средняя оценка ${decimal(d.rating)}` : undefined }))}
              series={[{ label: "Отзывы", color: chartColors.teal, fmt: (n) => decimal(n).replace(",0", "") }]}
              height={300}
              withAverage={!series.weekly}
            />
          )}
        </Card>
        <Donut
          title="Оценки"
          parts={ORDER.map((k) => ({ id: k, label: `${k} ${plural(Number(k), "звезда", "звезды", "звёзд")}`, value: s.stars[k], color: STAR_COLORS[k] }))}
          center={decimal(s.averageRating)}
          centerLabel="средняя"
          empty="Оценок за этот период нет."
        />
      </div>

      <div className={`grid gap-4 ${textMode ? "lg:grid-cols-2" : "lg:grid-cols-3"}`}>
        {textMode ? null : (
          <Donut
            title="Как отвечали"
            parts={[
              { id: "auto", label: "Автоматически", value: s.autoReplies, color: chartColors.green },
              { id: "manual", label: "С подтверждением", value: s.manualReplies, color: chartColors.blue },
              { id: "wait", label: "Ждут ответа", value: s.repliesPending, color: chartColors.amber },
            ]}
            centerLabel="отзывов"
            empty="Ответов за этот период пока нет."
          />
        )}
        <Donut
          title="Настроение"
          hint="По числу звёзд"
          parts={[
            { id: "pos", label: "Довольны (4–5)", value: s.sentiment.positive, color: chartColors.green },
            { id: "neu", label: "Нейтрально (3)", value: s.sentiment.neutral, color: "#F5B301" },
            { id: "neg", label: "Недовольны (1–2)", value: s.sentiment.negative, color: chartColors.danger },
          ]}
          center={`${s.sentimentPct.positive}%`}
          centerLabel="довольны"
          empty="Отзывов за этот период пока нет."
        />
        <Donut
          title="Что пишут покупатели"
          parts={[
            { id: "text", label: "Оценка с текстом", value: s.withText, color: chartColors.violet },
            { id: "stars", label: "Только оценка", value: s.withoutText, color: "#C4B5FD" },
          ]}
          centerLabel="отзывов"
          empty="Отзывов за этот период пока нет."
        />
      </div>

      {!textMode && s.topProducts.length > 0 ? (
        <Card title="Товары с отзывами" hint="О каких товарах пишут чаще всего">
          <DataTable minWidth={560}>
            <thead>
              <tr>
                <Th>Товар</Th>
                <Th align="right">Отзывов</Th>
                <Th align="right">Средняя оценка</Th>
              </tr>
            </thead>
            <tbody>
              {s.topProducts.map((row) => (
                <tr key={row.name}>
                  <Td>
                    <ProductCell title={row.name} photo={row.imageUrl} />
                  </Td>
                  <Td align="right">{formatInt(row.count)}</Td>
                  <Td align="right">
                    <NumPill tone={row.avgRating >= 4.5 ? "green" : row.avgRating >= 3.5 ? "amber" : "red"}>{decimal(row.avgRating)}</NumPill>
                  </Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </Card>
      ) : null}
    </div>
  );
}
