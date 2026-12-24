import { NextResponse } from "next/server";

import sitemap from "../../sitemap";

function buildSitemapXml(): string {
  const urlEntries = sitemap()
    .map(({ url }) => "  <url><loc>" + escapeXml(url) + "</loc></url>")
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlEntries}
</urlset>`;
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * GET /api/sitemap-xml — отдаёт sitemap для роботов (rewrite с /sitemap.xml).
 * Google и Яндекс должны получать 200 OK и application/xml.
 */
export async function GET() {
  const xml = buildSitemapXml();
  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
