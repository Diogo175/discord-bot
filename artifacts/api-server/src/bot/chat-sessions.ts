import type { ChatMessage } from "./ai.js";

const MAX_HISTORY = 20;
const SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes

interface Session {
  history: ChatMessage[];
  lastUsed: number;
}

const sessions = new Map<string, Session>();

// Clean up old sessions every 10 minutes
setInterval(() => {
  const now = Date.now();
  for (const [id, session] of sessions) {
    if (now - session.lastUsed > SESSION_TTL_MS) sessions.delete(id);
  }
}, 10 * 60 * 1000);

export function getHistory(sessionId: string): ChatMessage[] {
  return sessions.get(sessionId)?.history ?? [];
}

export function pushMessages(sessionId: string, userMsg: string, assistantMsg: string): void {
  const existing = sessions.get(sessionId);
  const history: ChatMessage[] = existing?.history ?? [];
  history.push({ role: "user", content: userMsg });
  history.push({ role: "assistant", content: assistantMsg });
  if (history.length > MAX_HISTORY) history.splice(0, history.length - MAX_HISTORY);
  sessions.set(sessionId, { history, lastUsed: Date.now() });
}

export function newSessionId(): string {
  return Math.random().toString(36).slice(2, 10);
}
