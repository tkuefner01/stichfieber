// Ranks for the end screen (E-55). The winners come from the server (view.sieger); the client only
// orders the rest: fewer points is better, equal points share a rank (dense ranking: 1, 2, 2, 3).

export interface Ranked<P> {
  player: P;
  rank: number; // 1 = gold, 2 = silver, 3 = bronze, 4+ without medal
}

export function medalRanks<P extends { sitz: number | null; punkte?: number | null }>(players: P[], winners: number[]): Ranked<P>[] {
  const pts = (p: P) => p.punkte ?? 0;
  const isWinner = (p: P) => p.sitz !== null && winners.includes(p.sitz);
  const won = players.filter(isWinner);
  const rest = players.filter((p) => !isWinner(p)).sort((a, b) => pts(a) - pts(b));
  const result: Ranked<P>[] = won.map((player) => ({ player, rank: 1 }));
  let rank = won.length > 0 ? 1 : 0;
  let previous: number | null = null;
  for (const player of rest) {
    if (pts(player) !== previous) rank += 1;
    previous = pts(player);
    result.push({ player, rank });
  }
  return result;
}
