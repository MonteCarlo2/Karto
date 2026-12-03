const bare = (q: string) => q.trim().replace(/[?\s]+$/u, "");

/** Выбранные ответы одним сообщением: каждый привязан к своему вопросу, дописанное словами идёт следом. */
export function composeAnswers(questions: string[], picked: Record<number, string>, note = ""): string {
  const lines = questions.flatMap((q, i) => (picked[i] ? [`На вопрос «${bare(q)}»: ${picked[i]}`] : []));
  return [...lines, note.trim()].filter(Boolean).join("\n");
}
