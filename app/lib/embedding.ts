import { embed, embedMany } from "ai";
import { google } from "@ai-sdk/google";
import { logger } from "@/app/lib/logger";

export type EmbeddingModelId = "gemini-embedding-001" | (string & {});

export type EmbeddingTaskType =
    | "SEMANTIC_SIMILARITY"
    | "CLASSIFICATION"
    | "CLUSTERING"
    | "RETRIEVAL_DOCUMENT"
    | "RETRIEVAL_QUERY"
    | "QUESTION_ANSWERING"
    | "FACT_VERIFICATION"
    | "CODE_RETRIEVAL_QUERY";

export interface EmbedOptions {
    batchSize?: number;
    model?: EmbeddingModelId;
    dimensions?: number;
    taskType?: EmbeddingTaskType;
    onBatchProgress?: (info: {
        batchIndex: number;
        totalBatches: number;
        embeddedCount: number;
        totalCount: number;
    }) => void;
}

const DEFAULT_EMBEDDING_MODEL: EmbeddingModelId = "gemini-embedding-001";
const DEFAULT_EMBEDDING_DIMENSIONS = 1536;

export async function embedTexts(
    texts: string[],
    options: EmbedOptions = {}
): Promise<number[][]> {
    if (texts.length === 0) return [];

    const start = Date.now();
    const batchSize = Math.max(1, options.batchSize ?? 50);
    const modelId: EmbeddingModelId = options.model ?? DEFAULT_EMBEDDING_MODEL;
    const dimensions = options.dimensions ?? DEFAULT_EMBEDDING_DIMENSIONS;
    const taskType: EmbeddingTaskType = options.taskType ?? "RETRIEVAL_DOCUMENT";
    const totalBatches = Math.ceil(texts.length / batchSize);
    const vectors: number[][] = [];
    let totalTokens = 0;

    logger.info("EMBEDDING", "Starting batch embedding generation", {
        provider: "google",
        model: modelId,
        textsCount: texts.length,
        batchSize,
        totalBatches,
        dimensions,
        taskType,
    });

    for (let i = 0; i < texts.length; i += batchSize) {
        const batchIndex = Math.floor(i / batchSize) + 1;
        const batchStart = Date.now();
        const batch = texts.slice(i, i + batchSize);

        logger.info("EMBEDDING", `Embedding batch ${batchIndex}/${totalBatches}`, {
            batchCount: batch.length,
        });

        const res = await embedMany({
            model: google.embedding(modelId),
            values: batch,
            providerOptions: {
                google: {
                    outputDimensionality: dimensions,
                    taskType,
                },
            },
        });

        if (!res.embeddings || res.embeddings.length !== batch.length) {
            logger.error("EMBEDDING", "Embedding count mismatch from AI SDK", {
                expected: batch.length,
                received: res.embeddings?.length ?? 0,
                batchIndex,
            });
            throw new Error("Unexpected embedding response count from Google Gemini");
        }

        totalTokens += res.usage?.tokens ?? 0;

        for (const vector of res.embeddings) {
            vectors.push(vector);
        }

        logger.info("EMBEDDING", `Completed batch ${batchIndex}/${totalBatches}`, {
            embeddedSoFar: vectors.length,
            totalTexts: texts.length,
            batchTokens: res.usage?.tokens ?? null,
            vectorDimensions: res.embeddings[0]?.length ?? null,
            durationMs: Date.now() - batchStart,
        });

        options.onBatchProgress?.({
            batchIndex,
            totalBatches,
            embeddedCount: vectors.length,
            totalCount: texts.length,
        });
    }

    logger.info("EMBEDDING", "Completed all embedding batches", {
        provider: "google",
        model: modelId,
        totalVectors: vectors.length,
        vectorDimensions: vectors[0]?.length ?? null,
        totalTokens,
        durationMs: Date.now() - start,
    });

    return vectors;
}

export async function embedQuery(
    query: string,
    options: Omit<EmbedOptions, "batchSize" | "onBatchProgress"> = {}
): Promise<number[]> {
    const start = Date.now();
    const modelId: EmbeddingModelId = options.model ?? DEFAULT_EMBEDDING_MODEL;
    const dimensions = options.dimensions ?? DEFAULT_EMBEDDING_DIMENSIONS;
    const taskType: EmbeddingTaskType = options.taskType ?? "RETRIEVAL_QUERY";

    logger.info("EMBEDDING", "Embedding user query", {
        provider: "google",
        model: modelId,
        dimensions,
        taskType,
        queryLength: query.length,
    });

    const res = await embed({
        model: google.embedding(modelId),
        value: query,
        providerOptions: {
            google: {
                outputDimensionality: dimensions,
                taskType,
            },
        },
    });

    logger.info("EMBEDDING", "User query embedded", {
        provider: "google",
        model: modelId,
        vectorDimensions: res.embedding.length,
        tokens: res.usage?.tokens ?? null,
        durationMs: Date.now() - start,
    });

    return res.embedding;
}
