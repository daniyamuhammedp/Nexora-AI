// Provides shared Groq completion helpers for the Nexora AI agents.

import Groq from "groq-sdk";
import { SYSTEM_PROMPT } from "./prompts.js";

const createGroqClient = () => {
  const apiKey = process.env.GROQ_API_KEY?.trim();

  if (!apiKey) {
    const error = new Error("GROQ_API_KEY is missing from the environment.");
    error.code = "GROQ_API_KEY_MISSING";
    throw error;
  }

  return new Groq({ apiKey });
};

const requestGroqCompletion = async (groq, options) => {
  try {
    return await groq.chat.completions.create(options);
  } catch (cause) {
    const error = new Error(cause.message, { cause });
    error.code = "GROQ_API_ERROR";
    error.status = cause.status;
    throw error;
  }
};

const generateResponse = async (
  conversationHistory,
  userMessage,
  { systemPrompt = SYSTEM_PROMPT } = {},
) => {
  const groq = createGroqClient();
  const response = await requestGroqCompletion(groq, {
    model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
    temperature: 0.3,
    max_completion_tokens: 2048,
    messages: [
      { role: "system", content: systemPrompt },
      ...conversationHistory.map((message) => ({
        role: message.role === "assistant" ? "assistant" : "user",
        content: message.content,
      })),
      { role: "user", content: userMessage },
    ],
  });

  return response.choices[0]?.message?.content || "";
};

const streamGroqResponse = async ({
  conversationHistory,
  userMessage,
  systemPrompt = SYSTEM_PROMPT,
  onToken,
  abortSignal,
  messages,
  onUsage,
}) => {
  const groq = createGroqClient();
  let stream;

  try {
    stream = await groq.chat.completions.create({
      model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
      temperature: 0.3,
      max_completion_tokens: 2048,
      stream: true,
      reasoning_format: "hidden",
      messages: messages || [
        { role: "system", content: systemPrompt },
        ...conversationHistory.map((message) => ({
          role: message.role === "assistant" ? "assistant" : "user",
          content: message.content,
        })),
        { role: "user", content: userMessage },
      ],
    });
  } catch (cause) {
    const error = new Error(cause.message, { cause });
    error.code = cause.name === "AbortError" ? "REQUEST_ABORTED" : "GROQ_API_ERROR";
    error.status = cause.status;
    throw error;
  }

  let accumulated = "";
  try {
    for await (const chunk of stream) {
      if (abortSignal?.aborted) break;
      const content = chunk.choices?.[0]?.delta?.content;
      if (typeof content === "string" && content.length > 0) {
        accumulated += content;
        onToken?.(content);
      }
      const usage = chunk.usage || chunk.x_groq?.usage;
      if (usage) {
        onUsage?.({
          inputTokens: usage.prompt_tokens ?? usage.input_tokens ?? null,
          outputTokens: usage.completion_tokens ?? usage.output_tokens ?? null,
          totalTokens: usage.total_tokens ?? null,
        });
      }
    }
  } catch (cause) {
    const error = new Error(cause.message, { cause });
    error.code = cause.name === "AbortError" ? "REQUEST_ABORTED" : "GROQ_API_ERROR";
    error.status = cause.status;
    throw error;
  }

  if (abortSignal?.aborted) {
    const error = new Error("The AI request was cancelled.");
    error.code = "REQUEST_ABORTED";
    throw error;
  }

  return accumulated;
};

export {
  createGroqClient,
  generateResponse,
  requestGroqCompletion,
  streamGroqResponse,
};
