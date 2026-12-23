// This reference grants no access. The server always checks the signed-in owner.
const prefix = "karto:stored:";
export function isStoredRef(value: string) {
  return value.startsWith(prefix);
}
export function storedRef(user: string, shop: string, market: string) {
  return prefix + JSON.stringify([user, shop, market]);
}
export function referencedShop(value: string, user: string, market: string): string | null {
  try {
    const [, shop] = JSON.parse(value.slice(prefix.length));
    return typeof shop === "string" && shop && shop !== "seller-hub" && value === storedRef(user, shop, market) ? shop : null;
  } catch {
    return null;
  }
}
