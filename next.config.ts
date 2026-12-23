import type { NextConfig } from "next";
import path from "path";

const repoRoot = path.join(__dirname);

const nextConfig: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" },
        ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
      ] },
      ...["/api/auto-replies/:path*", "/api/seller-hub/:path*", "/api/admin/:path*", "/api/auth/:path*"].map(source => ({
        source, headers: [{ key: "Cache-Control", value: "private, no-store" }],
      })),
    ];
  },
  // Нативный ffmpeg-installer тянет platform-пакеты через относительные пути —
  // Turbopack/Webpack не должны их бандлить (иначе «Can't resolve … package.json»).
  serverExternalPackages: [
    "@ffmpeg-installer/ffmpeg",
    "@ffmpeg-installer/win32-x64",
    "@ffmpeg-installer/win32-ia32",
    "@ffmpeg-installer/linux-x64",
    "@ffmpeg-installer/linux-arm64",
    "@ffmpeg-installer/linux-arm",
    "@ffmpeg-installer/linux-ia32",
    "@ffmpeg-installer/darwin-x64",
    "@ffmpeg-installer/darwin-arm64",
  ],

  // Для Timeweb (Node.js) — только standalone. НЕ использовать output: 'export'
  // (export = статический /out, тогда статика не отдаётся нашим сервером).
  output: "standalone",
  // Проверочная сборка пишет в отдельную папку (NEXT_DIST_DIR), чтобы не ломать запущенный dev-сервер. По умолчанию .next.
  distDir: process.env.NEXT_DIST_DIR?.trim() || ".next",
  // Без этого standalone может оказаться в .next/standalone/Users/.../server.js
  outputFileTracingRoot: process.env.NODE_ENV === "development" && path.basename(path.dirname(repoRoot)) === "worktrees"
    ? path.resolve(repoRoot, "../../..") : repoRoot,

  // Меньше размер .next и образа Docker, быстрее пуш в реестр (без карт в браузере).
  productionBrowserSourceMaps: false,

  async rewrites() {
    return [
      // Не делаем редирект с /favicon.ico — Яндекс считает это ошибкой («Файл перенаправляет на другой адрес»). Отдаём реальный favicon.ico из public (создаётся в prebuild).
      { source: "/sitemap.xml", destination: "/api/sitemap-xml" },
    ];
  },

  // Без оптимизации на лету: в standalone на Timeweb/Docker нет прав на запись в
  // .next/cache/images → EACCES, SIGTERM, «вечная загрузка» и таймауты API.
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "replicate.delivery",
      },
      {
        protocol: "https",
        hostname: "pbxt.replicate.delivery",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },

  // Увеличиваем лимит для API routes (для загрузки изображений)
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
    // Прокси Next обрезает тело запроса на 10 МБ по умолчанию: JSON с фото в base64 ломался («Unterminated string in JSON»),
    // а кредиты уже были списаны. Клиент теперь уменьшает фото, лимит повышен как запас.
    proxyClientMaxBodySize: "30mb",
  },
};

export default nextConfig;
