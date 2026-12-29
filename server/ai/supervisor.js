// Classifies authenticated chat requests into specialized Nexora AI agents.

import * as z from "zod/v4";
import {
  createGroqClient,
  requestGroqCompletion,
} from "./chatService.js";
import { SUPERVISOR_SYSTEM_PROMPT } from "./prompts.js";

const routingDecisionSchema = z.strictObject({
  route: z.enum(["rag", "tool", "general"]),
  rationale: z.string().trim().min(1).max(240),
});

const fallbackDecision = {
  route: "general",
  rationale: "Supervisor routing was unavailable; using the safe general agent.",
  fallback: true,
  error: { code: "SUPERVISOR_INVALID_DECISION" },
};

const parseRoutingDecision = (value) => {
  let decision = value;

  if (typeof decision === "string") {
    try {
      decision = JSON.parse(decision);
    } catch {
      return fallbackDecision;
    }
  }

  const parsed = routingDecisionSchema.safeParse(decision);

  if (!parsed.success) return fallbackDecision;

  return {
    ...parsed.data,
    fallback: false,
    error: null,
  };
};

const superviseRequest = async ({ question, history }) => {
  try {
    const groq = createGroqClient();
    const response = await requestGroqCompletion(groq, {
      model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
      temperature: 0,
      max_completion_tokens: 256,
      tools: [
        {
          type: "function",
          function: {
            name: "route_request",
            description:
              "Choose the best specialized Nexora AI agent for the latest user request.",
            parameters: {
              type: "object",
              properties: {
                route: {
                  type: "string",
                  enum: ["rag", "tool", "general"],
                },
                rationale: {
                  type: "string",
                  description: "Short explanation for the routing decision.",
                },
              },
              required: ["route", "rationale"],
              additionalProperties: false,
            },
          },
        },
      ],
      tool_choice: {
        type: "function",
        function: { name: "route_request" },
      },
      parallel_tool_calls: false,
      messages: [
        { role: "system", content: SUPERVISOR_SYSTEM_PROMPT },
        ...history.slice(-8).map((message) => ({
          role: message.role === "assistant" ? "assistant" : "user",
          content: message.content,
        })),
        { role: "user", content: question },
      ],
    });

    const routeCall = response.choices?.[0]?.message?.tool_calls?.find(
      (toolCall) => toolCall.function?.name === "route_request",
    );

    if (!routeCall?.function?.arguments) return fallbackDecision;
    return parseRoutingDecision(routeCall.function.arguments);
  } catch (error) {
    console.error(
      `AI supervisor routing failed (${error.code || error.name || "unknown"}).`,
    );

    return {
      ...fallbackDecision,
      error: { code: error.code || "SUPERVISOR_UNAVAILABLE" },
    };
  }
};

export { parseRoutingDecision, superviseRequest };
