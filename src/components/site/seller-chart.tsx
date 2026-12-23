"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import styles from "./about.module.css";

const shops = [
  { month: "Янв", prior: 11.4, current: 8.7 },
  { month: "Фев", prior: 11.3, current: 9.2 },
  { month: "Мар", prior: 9.4, current: 8.6 },
  { month: "Апр", prior: 7.1, current: 7.4 },
  { month: "Май", prior: 6.2, current: 5.9 },
  { month: "Июн", prior: 6.6, current: 5.1 },
];

export function SellerChart() {
  return (
    <figure className={styles.chart}>
      <figcaption>Новые магазины на Wildberries</figcaption>
      <div className={styles.chartMeta}><p>Январь — июнь, тыс. магазинов</p><p><b>44,8 тыс.</b> в 2026 году</p></div>
      <div className={styles.legend}><span>2025</span><span>2026</span></div>
      <div className={styles.chartPlot} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 340, height: 215 }}>
          <BarChart data={shops} margin={{ top: 5, right: 4, left: 0, bottom: 0 }} barCategoryGap="27%" barGap={5}>
            <defs>
              <linearGradient id="seller-chart-prior" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#afa794" />
                <stop offset="100%" stopColor="#d9d1c1" />
              </linearGradient>
              <linearGradient id="seller-chart-current" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#587744" />
                <stop offset="100%" stopColor="#a0b579" />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="#e7e4dc" />
            <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: "#56574f", fontSize: 12 }} />
            <YAxis domain={[0, 12]} ticks={[0, 4, 8, 12]} tickLine={false} axisLine={false} width={24} tick={{ fill: "#56574f", fontSize: 11 }} />
            <Tooltip cursor={{ fill: "#f5f3ed" }} isAnimationActive={false} formatter={(value) => Number(value).toLocaleString("ru-RU") + " тыс."} />
            <Bar dataKey="prior" name="2025" fill="url(#seller-chart-prior)" radius={[6, 6, 0, 0]} maxBarSize={49} isAnimationActive={false} />
            <Bar dataKey="current" name="2026" fill="url(#seller-chart-current)" radius={[6, 6, 0, 0]} maxBarSize={49} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="sr-only">
        {shops.map(({ month, prior, current }) => <li key={month}>{month}. 2025 год — {prior} тыс., 2026 год — {current} тыс.</li>)}
      </ul>
      <p className={styles.chartSource}>Учтены магазины, доступные на витрине в октябре 2026 года. <a href="https://metric24.ru/blog/issledovanie-prodavcov-wildberries-2026">Исследование Metric24</a></p>
    </figure>
  );
}
