// ITHF row: rank, ID, name, club, nation, ranking points, player value.
export type RankingRow = [number, number, string, string, string, number?, number?];

// Search only. Never change the displayed ranking name or the submitted ID.
export function searchKey(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replaceAll('ø', 'o').replaceAll('æ', 'ae');
}

export function createRankingSearch(rows: RankingRow[]) {
  const index = rows.map((player) => {
    const name = searchKey(player[2]);
    // The ranking has both single-letter and digraph spellings, e.g. Oystein and Odegaard.
    return { player, name, alternate: name.replaceAll('aa', 'a').replaceAll('oe', 'o') };
  });

  return (text: string, limit: number): RankingRow[] => {
    const query = searchKey(text.trim());
    if (!query) return [];
    const hits: RankingRow[] = [];
    for (const { player, name, alternate } of index) {
      if (name.includes(query) || alternate.includes(query)) hits.push(player);
      if (hits.length === limit) break;
    }
    return hits;
  };
}

let ranking: Promise<ReturnType<typeof createRankingSearch>> | null = null;

export function loadRankingSearch() {
  ranking ??= fetch('/ranking.json').then(async (response) => {
    if (!response.ok) throw new Error(`ranking HTTP ${response.status}`);
    return createRankingSearch(await response.json());
  }).catch((error) => {
    ranking = null;
    throw error;
  });
  return ranking;
}
