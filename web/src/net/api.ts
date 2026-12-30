// REST calls (docs/protokoll.md, section REST).

export interface CreatedRoom {
  raum: string;
  gastgeber_token: string;
  token: string | null;
  spieler_id: string | null;
}

export interface RoomInfo {
  raum: string;
  phase: string;
  spieler: number;
  beitritt_moeglich: boolean;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** A player's room, a table's room (no nickname), or a practice room that starts at once (E-76). */
export async function createRoom(nickname: string | null, practice = false): Promise<CreatedRoom> {
  const body = nickname ? { rolle: practice ? "uebung" : "spieler", spitzname: nickname } : { rolle: "tisch" };
  const response = await fetch("/api/raeume", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new ApiError(response.status, data.code ?? "ungueltig", data.text ?? "");
  return data as CreatedRoom;
}

export async function checkRoom(code: string): Promise<RoomInfo | null> {
  const response = await fetch(`/api/raeume/${encodeURIComponent(code)}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new ApiError(response.status, "ungueltig", response.statusText);
  return (await response.json()) as RoomInfo;
}

export function websocketUrl(location: Pick<Location, "protocol" | "host">): string {
  const scheme = location.protocol === "https:" ? "wss:" : "ws:";
  return `${scheme}//${location.host}/ws`;
}
