// Stores and searches user-scoped document vectors in ChromaDB.

import { ChromaClient } from "chromadb";

let chromaClient;
let collectionPromise;

const getChromaClient = () => {
  if (!chromaClient) {
    const chromaUrl = new URL(
      process.env.CHROMA_URL || "http://127.0.0.1:8000",
    );

    if (!["http:", "https:"].includes(chromaUrl.protocol)) {
      throw new Error("CHROMA_URL must use HTTP or HTTPS.");
    }

    chromaClient = new ChromaClient({
      host: chromaUrl.hostname,
      port: chromaUrl.port
        ? Number(chromaUrl.port)
        : chromaUrl.protocol === "https:"
          ? 443
          : 8000,
      ssl: chromaUrl.protocol === "https:",
    });
  }

  return chromaClient;
};

const getCollection = async () => {
  if (!collectionPromise) {
    collectionPromise = getChromaClient()
      .getOrCreateCollection({
        name: process.env.CHROMA_COLLECTION || "nexora_company_knowledge",
        embeddingFunction: null,
      })
      .catch((cause) => {
        collectionPromise = undefined;

        const error = new Error("Unable to connect to ChromaDB.", { cause });
        error.code = "CHROMA_UNAVAILABLE";
        throw error;
      });
  }

  return collectionPromise;
};

const checkChromaConnection = async () => {
  try {
    await getChromaClient().heartbeat();
    const collection = await getCollection();
    await collection.count();
  } catch (cause) {
    if (cause.code === "CHROMA_UNAVAILABLE") throw cause;

    const error = new Error("Unable to connect to ChromaDB.", { cause });
    error.code = "CHROMA_UNAVAILABLE";
    throw error;
  }
};

const upsertDocumentChunks = async ({
  documentId,
  userId,
  documentName,
  chunks,
  embeddings,
  startIndex = 0,
}) => {
  if (chunks.length !== embeddings.length) {
    throw new Error("Document chunks and embeddings must have matching lengths.");
  }

  try {
    const collection = await getCollection();

    await collection.upsert({
      ids: chunks.map(
        (_, index) => `document-${documentId}-chunk-${startIndex + index}`,
      ),
      documents: chunks,
      embeddings,
      metadatas: chunks.map((_, index) => ({
        document_id: Number(documentId),
        document_name: documentName,
        user_id: Number(userId),
        chunk_index: startIndex + index,
      })),
    });
  } catch (cause) {
    if (cause.code === "CHROMA_UNAVAILABLE") throw cause;

    const error = new Error("Unable to store document vectors in ChromaDB.", {
      cause,
    });
    error.code = "CHROMA_UNAVAILABLE";
    throw error;
  }
};

const searchDocumentChunks = async ({ embedding, userId, limit = 4 }) => {
  try {
    const collection = await getCollection();
    const result = await collection.query({
      queryEmbeddings: [embedding],
      nResults: limit,
      where: {
        $or: [
          { user_id: Number(userId) },
          { userId: Number(userId) },
        ],
      },
      include: ["documents", "metadatas", "distances"],
    });

    return (result.documents?.[0] || [])
      .map((content, index) => {
        const metadata = result.metadatas?.[0]?.[index];
        const metadataUserId = metadata?.user_id ?? metadata?.userId;

        if (
          typeof content !== "string" ||
          !metadata ||
          Number(metadataUserId) !== Number(userId)
        ) {
          return null;
        }

        return {
          documentId: metadata.document_id ?? metadata.documentId,
          documentName: metadata.document_name ?? metadata.documentName,
          content,
          distance: result.distances?.[0]?.[index] ?? null,
        };
      })
      .filter(Boolean);
  } catch (cause) {
    if (cause.code === "CHROMA_UNAVAILABLE") throw cause;

    const error = new Error("Unable to retrieve document vectors from ChromaDB.", {
      cause,
    });
    error.code = "CHROMA_UNAVAILABLE";
    throw error;
  }
};

const deleteDocumentChunks = async ({ documentId, userId }) => {
  try {
    const collection = await getCollection();

    await collection.delete({
      where: {
        $and: [
          {
            $or: [
              { document_id: Number(documentId) },
              { documentId: Number(documentId) },
            ],
          },
          {
            $or: [
              { user_id: Number(userId) },
              { userId: Number(userId) },
            ],
          },
        ],
      },
    });
  } catch (cause) {
    if (cause.code === "CHROMA_UNAVAILABLE") throw cause;

    const error = new Error("Unable to delete document vectors from ChromaDB.", {
      cause,
    });
    error.code = "CHROMA_UNAVAILABLE";
    throw error;
  }
};

export {
  checkChromaConnection,
  deleteDocumentChunks,
  searchDocumentChunks,
  upsertDocumentChunks,
};