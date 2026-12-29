// Extracts, chunks, embeds, and indexes uploaded PDF and TXT documents.

import fs from "node:fs/promises";
import path from "node:path";
// The pdf-parse@1 package entrypoint runs a sample-file test when loaded from ESM.
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { embedDocuments } from "./embeddings.js";
import { deleteDocumentChunks, upsertDocumentChunks } from "./vectorStore.js";

const CHUNK_SIZE = 2400;
const CHUNK_OVERLAP = 250;
const EMBEDDING_BATCH_SIZE = 64;

const extractDocumentText = async (filePath) => {
  const extension = path.extname(filePath).toLowerCase();

  if (extension === ".txt") {
    return fs.readFile(filePath, "utf8");
  }

  if (extension === ".pdf") {
    const buffer = await fs.readFile(filePath);
    const parsedPdf = await pdfParse(buffer);
    return parsedPdf.text;
  }

  const error = new Error("Only PDF and TXT documents can be indexed.");
  error.code = "UNSUPPORTED_DOCUMENT_TYPE";
  throw error;
};

const splitTextIntoChunks = (
  text,
  { chunkSize = CHUNK_SIZE, overlap = CHUNK_OVERLAP } = {},
) => {
  if (!Number.isInteger(chunkSize) || chunkSize < 1) {
    throw new Error("Chunk size must be a positive integer.");
  }

  if (!Number.isInteger(overlap) || overlap < 0 || overlap >= chunkSize) {
    throw new Error("Chunk overlap must be non-negative and smaller than chunk size.");
  }

  const normalized = text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!normalized) {
    const error = new Error("The document contains no extractable text.");
    error.code = "DOCUMENT_EMPTY";
    throw error;
  }

  const chunks = [];
  let start = 0;

  while (start < normalized.length) {
    let end = Math.min(start + chunkSize, normalized.length);

    if (end < normalized.length) {
      const boundary = Math.max(
        normalized.lastIndexOf("\n", end),
        normalized.lastIndexOf(". ", end),
        normalized.lastIndexOf(" ", end),
      );

      if (boundary > start + chunkSize * 0.6) {
        end = boundary + 1;
      }
    }

    const chunk = normalized.slice(start, end).trim();

    if (chunk) chunks.push(chunk);
    if (end >= normalized.length) break;

    start = Math.max(end - overlap, start + 1);
  }

  return chunks;
};

const indexDocumentFile = async ({
  documentId,
  userId,
  documentName,
  filePath,
}) => {
  const text = await extractDocumentText(filePath);
  const chunks = splitTextIntoChunks(text);
  let attemptedWrite = false;

  try {
    for (let startIndex = 0; startIndex < chunks.length; startIndex += EMBEDDING_BATCH_SIZE) {
      const batch = chunks.slice(startIndex, startIndex + EMBEDDING_BATCH_SIZE);
      const embeddings = await embedDocuments(batch);

      attemptedWrite = true;
      await upsertDocumentChunks({
        documentId,
        userId,
        documentName,
        chunks: batch,
        embeddings,
        startIndex,
      });
    }
  } catch (error) {
    if (attemptedWrite) {
      try {
        await deleteDocumentChunks({ documentId, userId });
      } catch (cleanupError) {
        console.error("Failed to clean up partial document vectors:", cleanupError.message);
      }
    }

    throw error;
  }

  return { chunkCount: chunks.length };
};

export { extractDocumentText, indexDocumentFile, splitTextIntoChunks };