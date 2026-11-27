/**
 * Провайдер изображений для свободного творчества: WaveSpeed.
 * FREE_GEN_IMAGE_PROVIDER=evolink — только вручную.
 */

export type FreeGenImageProviderId = "evolink" | "wavespeed";

export function getFreeGenImageProvider(): FreeGenImageProviderId {
  const raw = process.env.FREE_GEN_IMAGE_PROVIDER?.trim().toLowerCase() ?? "";
  return raw === "evolink" || raw === "evo_link" ? "evolink" : "wavespeed";
}
