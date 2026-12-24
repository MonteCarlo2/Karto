import { SITE_DESCRIPTION as siteDescription, SITE_TITLE as siteTitle } from "@/lib/site-seo";
import type { Metadata } from "next";
import { Dancing_Script, Geist, Geist_Mono, Great_Vibes, Inter, Manrope, Playfair_Display, Source_Serif_4 } from "next/font/google";
import { LegalSiteHeader } from "@/components/site/legal-shell";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { ToastProvider } from "@/components/ui/toast";
import { ProductTourRunner } from "@/components/onboarding/product-tour-runner";
import { AbortErrorSuppressor } from "@/components/ui/abort-error-suppressor";
import { PreconnectLinks } from "@/components/ui/preconnect-links";
import { YandexMetrika } from "@/components/analytics/yandex-metrika";
import { CookieConsentBanner } from "@/components/analytics/cookie-consent-banner";
import { Suspense } from "react";
import "./globals.css";

const geistSans = Geist({
  preload: false,
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  preload: false,
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

/** Основной RU-гротеск: hero, UI, кнопки. */
const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin", "cyrillic"],
  weight: ["300", "400", "500", "600", "700", "800"],
  display: "swap",
});

/** Seller Hub: интерфейс и цифры (с кириллицей). */
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "cyrillic"],
  display: "swap",
});

/** Seller Hub: заголовки страниц. */
const sourceSerif = Source_Serif_4({
  preload: false,
  variable: "--font-source-serif",
  subsets: ["latin", "cyrillic"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});

const playfairDisplay = Playfair_Display({
  preload: false,
  variable: "--font-playfair",
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  display: "swap",
});

const greatVibes = Great_Vibes({
  preload: false,
  variable: "--font-great-vibes",
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

const dancingScript = Dancing_Script({
  preload: false,
  variable: "--font-dancing-script",
  subsets: ["latin"],
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_APP_URL || "https://karto.pro";

export const metadata: Metadata = {
  title: siteTitle,
  description: siteDescription,
  metadataBase: new URL(siteUrl),
  icons: {
    icon: [
      // 120×120 — формат, который Яндекс явно рекомендует для выдачи (чётче в результатах поиска)
      { url: "/favicon-120x120.png?v=2", sizes: "120x120", type: "image/png" },
      { url: "/favicon.svg?v=2", type: "image/svg+xml" },
      { url: "/favicon.ico?v=2", sizes: "any", type: "image/x-icon" },
      { url: "/favicon-32x32.png?v=2", sizes: "32x32", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    type: "website",
    url: siteUrl,
    title: siteTitle,
    description: siteDescription,
    siteName: "KARTO",
  },
  twitter: {
    card: "summary_large_image",
    title: siteTitle,
    description: siteDescription,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const organizationJsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "KARTO",
    url: siteUrl,
    logo: `${siteUrl}/favicon-120x120.png`,
    image: `${siteUrl}/favicon-120x120.png`,
    description: siteDescription,
  };

  const websiteJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "KARTO",
    alternateName: ["Karto", "KARTO автоотзывы", "KARTO маркетплейсы"],
    url: siteUrl,
    description: siteDescription,
  };

  return (
    <html lang="ru" className="scroll-smooth">
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${manrope.variable} ${inter.variable} ${sourceSerif.variable} ${playfairDisplay.variable} ${greatVibes.variable} ${dancingScript.variable} antialiased min-h-screen flex flex-col bg-background text-foreground`}
        suppressHydrationWarning
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
        />
        <PreconnectLinks />
        <Suspense fallback={null}>
          <YandexMetrika />
        </Suspense>
        <CookieConsentBanner />
        <ToastProvider>
          <AbortErrorSuppressor />
          <Suspense fallback={null}>
            <ProductTourRunner />
          </Suspense>
          <Navbar />
          <LegalSiteHeader />
          <main
            className="flex min-h-0 flex-grow flex-col w-full overflow-x-hidden"
            style={{ maxWidth: "100vw" }}
          >
            {children}
          </main>
          <Footer />
        </ToastProvider>
      </body>
    </html>
  );
}
