import { embed, embedMany } from "ai";
import {
    computeRetryDelayMs,
    getEmbeddingDimensions,
    getEmbeddingModelChain,
    getRetryConfig,
    instantiateEmbeddingModel,
    parseModelSpec,
    sleep,
    type ResolvedModelSpec,
} from "@/app/lib/ai-models";
import { logger } from "@/app/lib/logger";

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
    model?: string;
    dimensions?: number;
    taskType?: EmbeddingTaskType;
    onBatchProgress?: (info: {
        batchIndex: number;
        totalBatches: number;
        embeddedCount: number;
        totalCount: number;
    }) => void;
}

async function runWithModelRetries<T>(
    operationLabel: string,
    specs: ResolvedModelSpec[],
    fn: (spec: ResolvedModelSpec) => Promise<T>
): Promise<{ result: T; spec: ResolvedModelSpec }> {
    const { attemptsPerModel, baseDelayMs } = getRetryConfig();
    let lastError: unknown;

    for (let modelIdx = 0; modelIdx < specs.length; modelIdx++) {
        const spec = specs[modelIdx];

        for (let attempt = 1; attempt <= attemptsPerModel; attempt++) {
            try {
                const result = await fn(spec);
                return { result, spec };
            } catch (error) {
                lastError = error;
                const message = error instanceof Error ? error.message : String(error);
                const hasMoreAttempts = attempt < attemptsPerModel;
                const hasNextModel = modelIdx < specs.length - 1;

                logger.warn("EMBEDDING", `${operationLabel} attempt failed`, {
                    provider: spec.provider,
                    model: spec.modelId,
                    attempt,
                    attemptsPerModel,
                    nextAction: hasMoreAttempts
                        ? "retry_same_model"
                        : hasNextModel
                          ? `fallback_to_${specs[modelIdx + 1].modelId}`
                          : "abort",
                    error: message,
                });

                if (hasMoreAttempts || hasNextModel) {
                    const delayMs = computeRetryDelayMs(attempt, baseDelayMs);
                    await sleep(delayMs);
                }
            }
        }
    }

    throw lastError instanceof Error
        ? lastError
        : new Error(`${operationLabel} failed across all configured models`);
}

function buildEmbeddingCallOptions(
    spec: ResolvedModelSpec,
    dimensions: number,
    taskType: EmbeddingTaskType
) {
    if (spec.provider === "openai") {
        return {
            model: instantiateEmbeddingModel(spec),
            dimensions,
        };
    }

    return {
        model: instantiateEmbeddingModel(spec),
        providerOptions: {
            google: {
                outputDimensionality: dimensions,
                taskType,
            },
        },
    };
}

export async function embedTexts(
    texts: string[],
    options: EmbedOptions = {}
): Promise<number[][]> {
    if (texts.length === 0) return [];

    const start = Date.now();
    const batchSize = Math.max(1, options.batchSize ?? 50);
    const specs = options.model
        ? [parseModelSpec(options.model)]
        : getEmbeddingModelChain();
    const dimensions = options.dimensions ?? getEmbeddingDimensions();
    const taskType: EmbeddingTaskType = options.taskType ?? "RETRIEVAL_DOCUMENT";
    const totalBatches = Math.ceil(texts.length / batchSize);
    const vectors: number[][] = [];
    let totalTokens = 0;
    let lastUsedSpec = specs[0];

    logger.info("EMBEDDING", "Starting batch embedding generation", {
        modelChain: specs.map((s) => `${s.provider}:${s.modelId}`),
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

        const { result: res, spec: usedSpec } = await runWithModelRetries(
            `embedMany batch ${batchIndex}/${totalBatches}`,
            specs,
            async (spec) => {
                const callOpts = buildEmbeddingCallOptions(spec, dimensions, taskType);
                const out = await embedMany({
                    ...callOpts,
                    values: batch,
                    maxRetries: 0,
                });

                if (!out.embeddings || out.embeddings.length !== batch.length) {
                    throw new Error("Unexpected embedding response count");
                }
                return out;
            }
        );

        lastUsedSpec = usedSpec;
        totalTokens += res.usage?.tokens ?? 0;

        for (const vector of res.embeddings) {
            vectors.push(vector);
        }

        logger.info("EMBEDDING", `Completed batch ${batchIndex}/${totalBatches}`, {
            provider: usedSpec.provider,
            model: usedSpec.modelId,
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
        provider: lastUsedSpec.provider,
        model: lastUsedSpec.modelId,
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
    const specs = options.model
        ? [parseModelSpec(options.model)]
        : getEmbeddingModelChain();
    const dimensions = options.dimensions ?? getEmbeddingDimensions();
    const taskType: EmbeddingTaskType = options.taskType ?? "RETRIEVAL_QUERY";

    logger.info("EMBEDDING", "Embedding user query", {
        modelChain: specs.map((s) => `${s.provider}:${s.modelId}`),
        dimensions,
        taskType,
        queryLength: query.length,
    });

    const { result: res, spec: usedSpec } = await runWithModelRetries(
        "embedQuery",
        specs,
        async (spec) => {
            const callOpts = buildEmbeddingCallOptions(spec, dimensions, taskType);
            return embed({
                ...callOpts,
                value: query,
                maxRetries: 0,
            });
        }
    );

    logger.info("EMBEDDING", "User query embedded", {
        provider: usedSpec.provider,
        model: usedSpec.modelId,
        vectorDimensions: res.embedding.length,
        tokens: res.usage?.tokens ?? null,
        durationMs: Date.now() - start,
    });

    return res.embedding;
}
