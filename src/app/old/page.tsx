import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function LegacyPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  const { default: LegacyHome } = await import("./legacy-home");
  return <LegacyHome />;
}
