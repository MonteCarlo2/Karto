// Webhooks for one conversation may arrive while the previous answer is still being generated.
const tails = new Map<number, Promise<void>>();

export async function inChatOrder(chatId: number, run: () => Promise<void>): Promise<void> {
  const previous = tails.get(chatId) ?? Promise.resolve();
  const current = previous.catch(() => undefined).then(run);
  tails.set(chatId, current);
  try {
    await current;
  } finally {
    if (tails.get(chatId) === current) tails.delete(chatId);
  }
}
