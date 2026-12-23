import { unstable_cache } from "next/cache";
import { createServerClient } from "@/lib/supabase/server";

const readCount = unstable_cache(async () => {
  const { data, error } = await createServerClient()
    .rpc("admin_user_stats_summary")
    .abortSignal(AbortSignal.timeout(3000));
  const total = (data as { total?: unknown } | null)?.total;
  if (error || typeof total !== "number" || !Number.isSafeInteger(total) || total < 1) {
    throw new Error("Registration count unavailable");
  }
  return total;
}, ["site-registration-count"], { revalidate: 300 });

export async function getRegistrationCount() {
  try {
    return await readCount();
  } catch {
    return null;
  }
}
