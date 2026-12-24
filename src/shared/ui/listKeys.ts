// Preserve identities across unrelated insertions and ordering changes, even when legacy values repeat.
export function withOccurrenceKeys<T>(items: readonly T[], identityOf: (item: T) => string) {
  const occurrences = new Map<string, number>();
  return items.map((item) => {
    const identity = identityOf(item);
    const occurrence = (occurrences.get(identity) ?? 0) + 1;
    occurrences.set(identity, occurrence);
    return { key: JSON.stringify([identity, occurrence]), item };
  });
}
