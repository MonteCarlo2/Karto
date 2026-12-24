"use client";

import Link from "next/link";
import styles from "./cookie-consent-banner.module.css";
import { Cookie } from "lucide-react";
import { useEffect, useState } from "react";
import { getCookieConsent, saveCookieConsent, COOKIE_SETTINGS_EVENT } from "@/lib/cookie-consent";

export function CookieSettingsButton() {
  return <button type="button" className="font-medium underline underline-offset-4"
    onClick={() => window.dispatchEvent(new Event(COOKIE_SETTINGS_EVENT))}>Настройки cookie</button>;
}

export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);
  const [saveError, setSaveError] = useState(false);

  useEffect(() => {
    setVisible(!getCookieConsent());
    const open = () => { setSaveError(false); setVisible(true); };
    window.addEventListener(COOKIE_SETTINGS_EVENT, open);
    return () => window.removeEventListener(COOKIE_SETTINGS_EVENT, open);
  }, []);

  function choose(analytics: boolean) {
    const wasEnabled = getCookieConsent()?.analytics === true;
    if (!saveCookieConsent(analytics)) {
      setSaveError(true);
      return;
    }
    setVisible(false);
    if (wasEnabled && !analytics) window.location.reload();
  }

  if (!visible) return null;

  return (
    <aside aria-labelledby="cookie-heading" className={styles.card}>
      <div className={styles.headingRow}>
        <span className={styles.icon}><Cookie size={18} aria-hidden /></span>
        <h2 id="cookie-heading" className={styles.heading}>Cookie к чаю?</h2>
      </div>
      <p className={styles.copy}>
        Необходимые cookie помогают войти и запомнить настройки. Если разрешите аналитику, мы сможем понять, что на сайте удобно, а что стоит улучшить.{" "}
        <Link href="/privacy" className={styles.link}>Подробнее</Link>
      </p>
      {saveError && <p role="alert" className={styles.error}>Не удалось сохранить выбор. Проверьте настройки cookie в браузере.</p>}
      <div className={styles.actions}>
        <button type="button" onClick={() => choose(false)} className={styles.action}>Только необходимые</button>
        <button type="button" onClick={() => choose(true)} className={styles.action}>Разрешить аналитику</button>
      </div>
    </aside>
  );
}
