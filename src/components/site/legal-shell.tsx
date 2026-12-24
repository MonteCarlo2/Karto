"use client";

import { usePathname } from "next/navigation";
import { LEGAL_ROUTES } from "@/lib/legal-routes";
import { SiteHeader } from "./header";
import styles from "./site.module.css";

export function LegalSiteHeader() {
  const pathname = usePathname();
  if (!LEGAL_ROUTES.includes(pathname)) return null;
  return <div className={styles.root + " relative min-h-[80px]"}><SiteHeader /></div>;
}
