// Retrieves relevant, user-owned document chunks from ChromaDB.

import { embedQuery } from "./embeddings.js";
import { searchDocumentChunks } from "./vectorStore.js";

const searchDocuments = async ({ question, userId, limit = 4 }) => {
  if (typeof question !== "string" || !question.trim()) {
    return [];
  }

  const embedding = await embedQuery(question.trim());

  return searchDocumentChunks({
    embedding,
    userId,
    limit: Math.min(Math.max(Number(limit) || 4, 1), 8),
  });
};

export { searchDocuments };