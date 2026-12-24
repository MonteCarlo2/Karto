import type { MetadataRoute } from "next";

const publicPages = [
  "/",
  "/new/agent",
  "/new/workshop",
  "/new/pricing",
  "/new/about",
  "/new/faq",
  "/policy-and-terms",
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = new URL(process.env.NEXT_PUBLIC_APP_URL || "https://karto.pro").origin;
  return publicPages.map(path => ({ url: baseUrl + path }));
}
