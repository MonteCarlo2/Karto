"use client";

import { ArrowUp } from "lucide-react";
import { useEffect, useState } from "react";
import { useCalm } from "./shared";
import s from "./to-top.module.css";

/** Кнопка «наверх»: появляется после прокрутки, справа снизу. */
export function ToTop() {
  const calm = useCalm();
  const [on, setOn] = useState(false);
  useEffect(() => {
    const f = () => setOn(window.scrollY > 700);
    f();
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  return (
    <button type="button" className={s.btn} data-on={on} aria-label="Наверх" tabIndex={on ? 0 : -1} onClick={() => window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" })}>
      <ArrowUp size={22} strokeWidth={2.4} aria-hidden />
    </button>
  );
}
