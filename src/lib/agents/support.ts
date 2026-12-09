import { db } from "../db";

const HIGH_KEYWORDS = [
  "urgent",
  "asap",
  "broken",
  "damaged",
  "defect",
  "defective",
  "unacceptable",
  "stolen",
  "fraud",
  "twice",
  "angry",
  "lawyer",
];

const MEDIUM_KEYWORDS = [
  "refund",
  "return",
  "cancel",
  "wrong",
  "missing",
  "late",
  "declined",
  "discount",
  "invoice",
  "sync",
  "battery",
  "password",
  "login",
];

const QUEUE_RULES: { queue: string; keywords: string[] }[] = [
  {
    queue: "billing",
    keywords: [
      "refund",
      "invoice",
      "charge",
      "charged",
      "payment",
      "declined",
      "discount",
      "billing",
      "price",
      "coupon",
    ],
  },
  {
    queue: "logistics",
    keywords: [
      "where is",
      "tracking",
      "shipping",
      "ship ",
      "delivery",
      "carrier",
      "package",
      "cancel",
      "address",
      "late",
      "arrived",
    ],
  },
  {
    queue: "product",
    keywords: [
      "broken",
      "damaged",
      "defect",
      "defective",
      "warranty",
      "sync",
      "battery",
      "item",
      "keyboard",
      "mouse",
      "headphones",
      "band",
      "watch",
      "lamp",
      "speaker",
      "charger",
      "cable",
      "dock",
      "sleeve",
      "organizer",
      "microphone",
      "stand",
      "arm",
    ],
  },
  {
    queue: "account",
    keywords: ["password", "login", "account", "sign in", "sign-in"],
  },
];

export function triageText(text: string): {
  priority: "high" | "medium" | "low";
  queue: string;
  matchedKeywords: string[];
} {
  const lower = text.toLowerCase();
  const matched: string[] = [];

  const isHigh = HIGH_KEYWORDS.some((k) => {
    if (lower.includes(k)) {
      matched.push(k);
      return true;
    }
    return false;
  });
  const isMedium = MEDIUM_KEYWORDS.some((k) => {
    if (lower.includes(k)) {
      matched.push(k);
      return true;
    }
    return false;
  });

  let queue = "general";
  for (const rule of QUEUE_RULES) {
    if (rule.keywords.some((k) => lower.includes(k))) {
      queue = rule.queue;
      break;
    }
  }

  return {
    priority: isHigh ? "high" : isMedium ? "medium" : "low",
    queue,
    matchedKeywords: Array.from(new Set(matched)).slice(0, 5),
  };
}

export async function runSupportTriageAgent() {
  const messages = await db.supportMessage.findMany({ orderBy: { createdAt: "desc" } });

  const routed: {
    id: string;
    subject: string;
    priority: string;
    queue: string;
    matchedKeywords: string[];
  }[] = [];

  const priorityBreakdown: Record<string, number> = { high: 0, medium: 0, low: 0 };
  const queueBreakdown: Record<string, number> = {};

  for (const m of messages) {
    const result = triageText(`${m.subject} ${m.body}`);
    await db.supportMessage.update({
      where: { id: m.id },
      data: { priority: result.priority, queue: result.queue },
    });
    priorityBreakdown[result.priority] = (priorityBreakdown[result.priority] ?? 0) + 1;
    queueBreakdown[result.queue] = (queueBreakdown[result.queue] ?? 0) + 1;
    routed.push({
      id: m.id,
      subject: m.subject,
      priority: result.priority,
      queue: result.queue,
      matchedKeywords: result.matchedKeywords,
    });
  }

  return {
    summary: `${messages.length} message(s) routed - ${priorityBreakdown.high} high / ${priorityBreakdown.medium} medium / ${priorityBreakdown.low} low priority`,
    routedCount: messages.length,
    priorityBreakdown,
    queueBreakdown,
    routed,
  };
}
