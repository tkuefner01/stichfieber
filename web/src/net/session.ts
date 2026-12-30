// Seat token per room in localStorage, so a reload or reconnect returns to the same seat.

export interface Session {
  room: string;
  token: string | null; // seat token (players)
  hostToken: string | null;
  nickname: string | null;
  role?: Role; // missing in older sessions: "spieler" (E-33)
  practice?: boolean; // E-76
  before?: string; // the last room before a practice round; it comes back afterwards
}

export type Role = "spieler" | "tisch";

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const PREFIX = "stichfieber:raum:";
const LAST = "stichfieber:letzter-raum";

export class SessionStore {
  constructor(private readonly storage: KeyValueStore) {}

  load(room: string): Session | null {
    const raw = this.storage.getItem(PREFIX + room.toUpperCase());
    if (!raw) return null;
    try {
      return JSON.parse(raw) as Session;
    } catch {
      return null;
    }
  }

  save(session: Session): void {
    const room = session.room.toUpperCase();
    this.storage.setItem(PREFIX + room, JSON.stringify({ ...session, room }));
    this.storage.setItem(LAST, room);
  }

  forget(room: string): void {
    const before = this.load(room)?.before;
    this.storage.removeItem(PREFIX + room.toUpperCase());
    if (this.storage.getItem(LAST) !== room.toUpperCase()) return;
    if (before && this.load(before)) this.storage.setItem(LAST, before);
    else this.storage.removeItem(LAST);
  }

  lastRoom(): Session | null {
    const room = this.storage.getItem(LAST);
    return room ? this.load(room) : null;
  }
}

export class MemoryStorage implements KeyValueStore {
  private readonly data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
}
