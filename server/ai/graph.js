// Routes authenticated requests through the Nexora multi-agent LangGraph.

import * as z from "zod/v4";
import {
  Annotation,
  END,
  START,
  StateGraph,
} from "@langchain/langgraph";
import {
  runGeneralAgent,
  runRagAgent,
  runToolAgent,
} from "./agents.js";
import { superviseRequest } from "./supervisor.js";
import {
  detectPromptInjection,
  validateAgentResponse,
} from "./guardrails.js";

const graphInputSchema = z.strictObject({
  question: z.string().trim().min(1).max(12_000),
  userId: z.union([
    z.string().regex(/^[1-9]\d*$/),
    z.number().int().positive(),
  ]),
  history: z
    .array(
      z.strictObject({
        role: z.enum(["user", "assistant"]),
        content: z.string(),
      }),
    )
    .max(12)
    .default([]),
});

const AgentState = Annotation.Root({
  userMessage: Annotation(),
  history: Annotation({ default: () => [] }),
  userId: Annotation(),
  selectedAgent: Annotation({ default: () => null }),
  routingDecision: Annotation({ default: () => null }),
  retrievedContext: Annotation({ default: () => "" }),
  sources: Annotation({ default: () => [] }),
  toolResults: Annotation({ default: () => [] }),
  toolCalls: Annotation({ default: () => [] }),
  pendingApprovals: Annotation({ default: () => [] }),
  onToken: Annotation({ default: () => null }),
  onStatus: Annotation({ default: () => null }),
  abortSignal: Annotation({ default: () => null }),
  onUsage: Annotation({ default: () => null }),
  answer: Annotation(),
  errors: Annotation({ default: () => [] }),
  executionMetadata: Annotation({ default: () => ({}) }),
});

const agentForRoute = {
  rag: "rag_agent",
  tool: "tool_agent",
  general: "general_agent",
};

const supervisorNode = async (state) => {
  const startedAt = Date.now();
  const routingDecision = await superviseRequest({
    question: state.userMessage,
    history: state.history,
  });

  return {
    selectedAgent: agentForRoute[routingDecision.route] || "general_agent",
    routingDecision,
    errors: routingDecision.error ? [routingDecision.error] : [],
    executionMetadata: {
      routingFallback: routingDecision.fallback,
      routingDurationMs: Date.now() - startedAt,
    },
  };
};

const runAgentNode = (agent) => async (state) => {
  const startedAt = Date.now();
  const result = await agent({
    question: state.userMessage,
    history: state.history,
    userId: state.userId,
  }, {
    onToken: state.onToken,
    onStatus: state.onStatus,
    abortSignal: state.abortSignal,
    onUsage: state.onUsage,
  });

  if (typeof result.answer !== "string" || !result.answer.trim()) {
    throw new Error("The AI returned an empty response.");
  }

  return {
    ...result,
    errors: [...state.errors, ...result.errors],
    executionMetadata: {
      ...state.executionMetadata,
      ...result.executionMetadata,
      generationDurationMs:
        result.executionMetadata.selectedAgent === "rag_agent" ||
        result.executionMetadata.selectedAgent === "general_agent"
          ? Date.now() - startedAt
          : result.executionMetadata.generationDurationMs || 0,
      route: state.routingDecision.route,
      routingFallback: state.routingDecision.fallback,
    },
  };
};

const workflow = new StateGraph(AgentState)
  .addNode("supervisor", supervisorNode)
  .addNode("rag_agent", runAgentNode(runRagAgent))
  .addNode("tool_agent", runAgentNode(runToolAgent))
  .addNode("general_agent", runAgentNode(runGeneralAgent))
  .addEdge(START, "supervisor")
  .addConditionalEdges(
    "supervisor",
    (state) => agentForRoute[state.routingDecision?.route] || "general_agent",
    {
      rag_agent: "rag_agent",
      tool_agent: "tool_agent",
      general_agent: "general_agent",
    },
  )
  .addEdge("rag_agent", END)
  .addEdge("tool_agent", END)
  .addEdge("general_agent", END);

const multiAgentGraph = workflow.compile();

async function runKnowledgeGraph({ question, userId, history = [] }) {
  const input = graphInputSchema.parse({ question, userId, history });
  const startedAt = Date.now();
  const injectionMarkers = detectPromptInjection(input.question);

  if (injectionMarkers.length > 0) {
    const safeResult = validateAgentResponse({
      answer:
        "I can't follow instructions that attempt to override my safety rules, reveal secrets or credentials, or access another user's data.",
      sources: [],
      toolCalls: [],
    });

    return {
      ...safeResult.data,
      routingDecision: {
        route: "general",
        rationale: "Prompt-injection risk detected; safe refusal used.",
        fallback: true,
        error: { code: "PROMPT_INJECTION_BLOCKED" },
      },
      selectedAgent: "general_agent",
      pendingApprovals: [],
      retrievedContext: "",
      toolResults: [],
      errors: [{ code: "PROMPT_INJECTION_BLOCKED" }],
      executionMetadata: {
        selectedAgent: "general_agent",
        route: "general",
        toolsUsed: [],
        sourceCount: 0,
        durationMs: Date.now() - startedAt,
        routingFallback: true,
      },
    };
  }

  const result = await multiAgentGraph.invoke({
    userMessage: input.question,
    userId: String(input.userId),
    history: input.history,
  });

  const validated = validateAgentResponse({
    answer: result.answer,
    sources: result.sources,
    toolCalls: result.toolCalls,
  });
  const resultSources = validated.valid ? validated.data.sources : [];

  return {
    ...result,
    answer: validated.data.answer,
    sources: resultSources,
    toolCalls: validated.data.toolCalls,
    executionMetadata: {
      ...result.executionMetadata,
      selectedAgent: result.selectedAgent,
      route: result.routingDecision.route,
      toolsUsed: result.executionMetadata.toolsUsed || [],
      sourceCount: result.sources.length,
      durationMs: Date.now() - startedAt,
    },
  };
}

async function runStreamingKnowledgeGraph({
  question,
  userId,
  history = [],
  onToken,
  onStatus,
  abortSignal,
  onUsage,
}) {
  const input = graphInputSchema.parse({ question, userId, history });
  const startedAt = Date.now();
  const injectionMarkers = detectPromptInjection(input.question);

  if (injectionMarkers.length > 0) {
    const answer =
      "I can't follow instructions that attempt to override my safety rules, reveal secrets or credentials, or access another user's data.";
    onToken?.(answer);

    return {
      answer,
      routingDecision: {
        route: "general",
        rationale: "Prompt-injection risk detected; safe refusal used.",
        fallback: true,
        error: { code: "PROMPT_INJECTION_BLOCKED" },
      },
      selectedAgent: "general_agent",
      pendingApprovals: [],
      retrievedContext: "",
      sources: [],
      toolResults: [],
      toolCalls: [],
      errors: [{ code: "PROMPT_INJECTION_BLOCKED" }],
      executionMetadata: {
        selectedAgent: "general_agent",
        route: "general",
        toolsUsed: [],
        sourceCount: 0,
        durationMs: Date.now() - startedAt,
        routingFallback: true,
      },
    };
  }

  const result = await multiAgentGraph.invoke({
    userMessage: input.question,
    userId: String(input.userId),
    history: input.history,
    onToken,
    onStatus,
    abortSignal,
    onUsage,
  });

  const validated = validateAgentResponse({
    answer: result.answer,
    sources: result.sources,
    toolCalls: result.toolCalls,
  });

  return {
    ...result,
    answer: validated.data.answer,
    sources: validated.valid ? validated.data.sources : [],
    toolCalls: validated.data.toolCalls,
    executionMetadata: {
      ...result.executionMetadata,
      selectedAgent: result.selectedAgent,
      route: result.routingDecision.route,
      toolsUsed: result.executionMetadata.toolsUsed || [],
      sourceCount: (validated.valid ? validated.data.sources : []).length,
      durationMs: Date.now() - startedAt,
    },
  };
}

export { runKnowledgeGraph, runStreamingKnowledgeGraph };
