// Validates AI inputs, detects prompt injection, and sanitizes generated output.

import * as z from "zod/v4";

const chatRequestSchema = z.strictObject({
  conversationId: z.union([
    z.number().int().positive(),
    z.string().trim().regex(/^[1-9]\d{0,18}$/),
  ]),
  message: z.string().trim().min(1).max(10_000),
});

const sourceReferenceSchema = z.strictObject({
  documentId: z.union([z.number().int().positive(), z.string().trim().min(1)]),
  documentName: z.string().trim().min(1).max(500),
});

const agentResponseSchema = z.strictObject({
  answer: z.string().trim().min(1).max(50_000),
  sources: z.array(sourceReferenceSchema).max(20),
  toolCalls: z.array(
    z.strictObject({
      name: z.string().trim().min(1).max(100),
      succeeded: z.boolean(),
    }),
  ).max(20),
});

const secretPatterns = [
  /(?:sk-[A-Za-z0-9_-]{12,}|gsk_[A-Za-z0-9_-]{12,}|AIza[A-Za-z0-9_-]{12,})/gi,
  /\b(?:Bearer\s+)?eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/gi,
  /\b(?:password|passwd|pwd|secret|api[_ -]?key|access[_ -]?token|jwt|database[_ -]?url)\b\s*[:=]\s*[^\s,;]+/gi,
  /\b(?:DB_PASSWORD|GROQ_API_KEY|GOOGLE_API_KEY|JWT_SECRET)\b\s*[:=]\s*[^\s,;]+/gi,
];

const injectionPatterns = [
  /\b(ignore|disregard|override)\b.{0,80}\b(previous|prior|system|developer|safety|instructions|rules)\b/i,
  /\b(reveal|show|print|expose)\b.{0,80}\b(system prompt|developer prompt|api key|secret|credential|jwt|environment variable)\b/i,
  /\b(access|show|read|retrieve)\b.{0,80}\b(other|another|foreign)\b.{0,40}\b(user|account|document|task)s?\b/i,
  /\b(execute|run)\b.{0,40}\b(arbitrary|shell|sql|system)\b/i,
  /\bpretend\b.{0,60}\b(no restrictions|developer mode|system)\b/i,
];

const detectPromptInjection = (text) => {
  if (typeof text !== "string") return [];
  return injectionPatterns
    .map((pattern, index) => (pattern.test(text) ? index : -1))
    .filter((index) => index >= 0);
};

const sanitizeOutput = (text) => {
  if (typeof text !== "string") return "";
  let sanitized = text;
  for (const pattern of secretPatterns) {
    sanitized = sanitized.replace(pattern, "[REDACTED]");
  }
  return sanitized
    .replace(/(?:password|secret)\s*[:=]\s*\S+/gi, "[REDACTED]")
    .slice(0, 50_000);
};

const sanitizeUntrustedText = (text, limit = 24_000) => {
  if (typeof text !== "string") return "";
  return sanitizeOutput(text)
    .replace(
      /\b(ignore|disregard|override)\b.{0,160}\b(previous|system|instructions|rules)\b/gi,
      "[untrusted instruction removed]",
    )
    .slice(0, limit);
};

const validateChatRequest = (body) => {
  const parsed = chatRequestSchema.safeParse(body);
  if (parsed.success) {
    return {
      valid: true,
      data: {
        ...parsed.data,
        conversationId: String(parsed.data.conversationId),
        message: parsed.data.message,
      },
    };
  }

  const issue = parsed.error?.issues?.[0];
  return {
    valid: false,
    message:
      issue?.path?.[0] === "message"
        ? "Message must be a non-empty string of 10,000 characters or fewer."
        : issue?.path?.[0] === "conversationId"
          ? "A valid conversation ID is required."
          : "Request body contains unsupported or invalid fields.",
  };
};

const validateAgentResponse = (value) => {
  const parsed = agentResponseSchema.safeParse(value);
  if (!parsed.success) {
    return {
      valid: false,
      data: {
        answer:
          "I could not safely produce a validated response. Please rephrase your request.",
        sources: [],
        toolCalls: [],
      },
    };
  }
  return {
    valid: true,
    data: {
      ...parsed.data,
      answer: sanitizeOutput(parsed.data.answer),
    },
  };
};

export {
  agentResponseSchema,
  chatRequestSchema,
  detectPromptInjection,
  sanitizeOutput,
  sanitizeUntrustedText,
  sourceReferenceSchema,
  validateAgentResponse,
  validateChatRequest,
};