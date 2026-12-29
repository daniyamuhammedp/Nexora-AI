
// Tests Groq, Gemini embeddings, and ChromaDB connections.
import dotenv from "dotenv";
import Groq from "groq-sdk";
import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";

dotenv.config();

const results = [];

function report(service, success, message) {
  results.push({ service, success });
  console.log(`${success ? "✅ PASS" : "❌ FAIL"} | ${service}: ${message}`);
}

async function testGroq() {
  try {
    if (!process.env.GROQ_API_KEY) {
      throw new Error("GROQ_API_KEY is missing");
    }

    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

    const response = await groq.chat.completions.create({
      model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
      messages: [{ role: "user", content: "Reply with only: Groq connection successful." }],
      max_tokens: 50,
    });

    report("Groq", true, response.choices[0]?.message?.content || "API responded");
  } catch (error) {
    report("Groq", false, error.message);
  }
}

async function testGemini() {
  try {
    if (!process.env.GOOGLE_API_KEY) {
      throw new Error("GOOGLE_API_KEY is missing");
    }

    const embeddings = new GoogleGenerativeAIEmbeddings({
      apiKey: process.env.GOOGLE_API_KEY,
      model: process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001",
    });

    const vector = await embeddings.embedQuery(
      "Testing Nexora AI document embeddings."
    );

    if (!Array.isArray(vector) || vector.length === 0) {
      throw new Error("Gemini returned an empty embedding");
    }

    report("Gemini", true, `Embedding generated (${vector.length} dimensions)`);
  } catch (error) {
    report("Gemini", false, error.message);
  }
}

async function testChroma() {
  try {
    const url = process.env.CHROMA_URL || "http://127.0.0.1:8000";
    const response = await fetch(`${url}/api/v2/heartbeat`);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();

    report("ChromaDB", true, `Heartbeat received: ${JSON.stringify(data)}`);
  } catch (error) {
    report("ChromaDB", false, error.message);
  }
}

async function main() {
  console.log("\n--- NEXORA AI CONNECTION TEST ---\n");

  await testGroq();
  await testGemini();
  await testChroma();

  console.log("\n--- SUMMARY ---");

  for (const result of results) {
    console.log(`${result.success ? "PASS" : "FAIL"}: ${result.service}`);
  }

  console.log(
    `\n${results.filter((item) => item.success).length}/${results.length} services connected.`
  );

  if (results.some((item) => !item.success)) {
    process.exitCode = 1;
  }
}

main();
