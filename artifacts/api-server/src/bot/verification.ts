// In-memory captcha sessions: userId → correct answer
const captchaSessions = new Map<string, { answer: number; expires: number }>();

const TTL = 5 * 60 * 1000; // 5 minutes

export function setCaptcha(userId: string, answer: number): void {
  captchaSessions.set(userId, { answer, expires: Date.now() + TTL });
}

export function checkCaptcha(userId: string, chosen: number): "correct" | "wrong" | "expired" {
  const session = captchaSessions.get(userId);
  if (!session) return "expired";
  if (Date.now() > session.expires) { captchaSessions.delete(userId); return "expired"; }
  if (session.answer === chosen) { captchaSessions.delete(userId); return "correct"; }
  return "wrong";
}

export function clearCaptcha(userId: string): void {
  captchaSessions.delete(userId);
}

// Generate a random math question with 4 answer options (one correct)
export function generateCaptcha(): { question: string; correct: number; options: number[] } {
  const a = Math.floor(Math.random() * 9) + 1;
  const b = Math.floor(Math.random() * 9) + 1;
  const ops = ["+", "-", "*"] as const;
  const op = ops[Math.floor(Math.random() * ops.length)];
  let correct: number;
  let question: string;

  if (op === "+") { correct = a + b; question = `${a} + ${b}`; }
  else if (op === "-") { correct = Math.max(a, b) - Math.min(a, b); question = `${Math.max(a, b)} - ${Math.min(a, b)}`; }
  else { correct = a * b; question = `${a} × ${b}`; }

  // Generate 3 wrong options that are close but different
  const wrongs = new Set<number>();
  while (wrongs.size < 3) {
    const offset = (Math.floor(Math.random() * 5) + 1) * (Math.random() < 0.5 ? 1 : -1);
    const w = correct + offset;
    if (w !== correct && w > 0) wrongs.add(w);
  }

  const options = [correct, ...wrongs].sort(() => Math.random() - 0.5);
  return { question, correct, options };
}

// Clean up stale sessions every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [id, s] of captchaSessions) {
    if (now > s.expires) captchaSessions.delete(id);
  }
}, 5 * 60 * 1000);
