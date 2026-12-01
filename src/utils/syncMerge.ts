export function mergeLastWriteWins<T extends { id: string; localUpdatedAt?: number }>(
  localItems: T[],
  remoteItems: T[]
): { merged: T[]; conflictsResolved: number } {
  const map = new Map<string, T>();
  let conflictsResolved = 0;
  for (const item of localItems) {
    map.set(item.id, item);
  }
  for (const remote of remoteItems) {
    const existing = map.get(remote.id);
    if (!existing) {
      map.set(remote.id, remote);
    } else if ((remote.localUpdatedAt ?? 0) > (existing.localUpdatedAt ?? 0)) {
      map.set(remote.id, remote);
      conflictsResolved += 1;
    }
  }
  return { merged: Array.from(map.values()), conflictsResolved };
}
