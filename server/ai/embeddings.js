// Provides Gemini embeddings for document chunks and retrieval queries.

import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";

let documentEmbedder;
let queryEmbedder;

const createEmbedder = (taskType) => {
  const apiKey = process.env.GOOGLE_API_KEY?.trim();

  if (!apiKey) {
    const error = new Error("GOOGLE_API_KEY is missing from the environment.");
    error.code = "GOOGLE_API_KEY_MISSING";
    throw error;
  }

  return new GoogleGenerativeAIEmbeddings({
    apiKey,
    modelName: process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001",
    taskType,
  });
};

const embedDocuments = async (documents) => {
  documentEmbedder ??= createEmbedder("RETRIEVAL_DOCUMENT");
  return documentEmbedder.embedDocuments(documents);
};

const embedQuery = async (query) => {
  queryEmbedder ??= createEmbedder("RETRIEVAL_QUERY");
  return queryEmbedder.embedQuery(query);
};

export { embedDocuments, embedQuery };