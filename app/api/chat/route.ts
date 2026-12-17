import {
    convertToModelMessages,
    createUIMessageStream,
    createUIMessageStreamResponse,
    streamText,
    toUIMessageStream,
    type InferUIMessageChunk,
    type ToolSet,
} from "ai";
import {
    computeRetryDelayMs,
    getChatModelChain,
    getRetryConfig,
    instantiateLanguageModel,
    sleep,
} from "@/app/lib/ai-models";
import { embedQuery } from "@/app/lib/embedding";
import { logger } from "@/app/lib/logger";
import type { RagSourceCitation, RagUIMessage } from "@/app/lib/rag-types";
import { searchSimilarChunks, type SimilarChunkResult } from "@/app/lib/vector-store";

interface ChatRequestBody {
    messages: RagUIMessage[];
    documentIds?: string[];
    topK?: number;
}

function extractLastUserQuery(messages: RagUIMessage[]): string {
    for (let i = messages.length - 1; i >= 0; i--) {
        const msg = messages[i];
        if (msg.role !== "user") continue;

        const textParts = msg.parts
            .filter((part): part is { type: "text"; text: string } => part.type === "text")
            .map((part) => part.text.trim())
            .filter(Boolean);

        if (textParts.length > 0) {
            return textParts.join("\n");
        }
    }
    return "";
}

function buildRagSystemPrompt(chunks: SimilarChunkResult[]): string {
    if (chunks.length === 0) {
        return [
            "You are DivX Studio, an accurate and helpful PDF document assistant.",
            "No matching excerpts were found in the uploaded PDF documents for the user's question.",
            "Inform the user clearly that no relevant context was retrieved from their indexed PDFs (or suggest uploading a PDF if none are indexed yet), and do not fabricate document facts.",
        ].join("\n\n");
    }

    const contextBlock = chunks
        .map((chunk, index) => {
            const pageLabel = chunk.pageNumber !== null ? `Page ${chunk.pageNumber}` : "Page unknown";
            const similarityPct = (chunk.similarity * 100).toFixed(1);
            return [
                `[Source ${index + 1} | ${chunk.fileName} | ${pageLabel} | Chunk #${chunk.chunkIndex} | Similarity: ${similarityPct}%]`,
                chunk.content,
            ].join("\n");
        })
        .join("\n\n---\n\n");

    return [
        "You are DivX Studio, a precise AI assistant that answers questions using retrieved excerpts from the user's uploaded PDF documents.",
        "Guidelines:",
        "1. Ground your answer strictly in the provided PDF context below whenever answering questions about the documents.",
        "2. Cite supporting sources inline using the format `[fileName, p. X]` so the user can verify where each fact came from.",
        "3. If the provided context does not contain enough information to fully answer the question, state clearly what is missing instead of guessing or inventing details.",
        "4. Be concise, well-structured, and clear using clean Markdown.",
        "",
        "Retrieved PDF Context:",
        contextBlock,
    ].join("\n");
}

function formatErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

export async function POST(req: Request) {
    const requestStart = Date.now();

    try {
        const body = (await req.json()) as ChatRequestBody;
        const messages = Array.isArray(body.messages) ? body.messages : [];
        const documentIds =
            Array.isArray(body.documentIds) && body.documentIds.length > 0
                ? body.documentIds
                : undefined;
        const topK =
            typeof body.topK === "number" && Number.isFinite(body.topK)
                ? Math.max(1, Math.min(Math.round(body.topK), 12))
                : 5;

        if (messages.length === 0) {
            return new Response(JSON.stringify({ error: "Messages are required" }), {
                status: 400,
                headers: { "Content-Type": "application/json" },
            });
        }

        const userQuery = extractLastUserQuery(messages);
        if (!userQuery) {
            return new Response(JSON.stringify({ error: "User query text is required" }), {
                status: 400,
                headers: { "Content-Type": "application/json" },
            });
        }

        logger.info("CHAT", "Received RAG chat request", {
            messagesCount: messages.length,
            queryPreview: userQuery.slice(0, 120),
            topK,
            documentIds: documentIds ?? "all",
        });

        // 1. Embed user query using env-configured embedding model chain
        const queryVector = await embedQuery(userQuery, {
            taskType: "RETRIEVAL_QUERY",
        });

        // 2. Top-K similarity search in pgvector
        const similarChunks = await searchSimilarChunks({
            queryVector,
            topK,
            documentIds,
        });

        const retrievalDurationMs = Date.now() - requestStart;

        // 3. Build grounded system prompt & model chain
        const systemPrompt = buildRagSystemPrompt(similarChunks);
        const modelMessages = await convertToModelMessages(messages);
        const modelChain = getChatModelChain();
        const { attemptsPerModel, baseDelayMs } = getRetryConfig();

        logger.info("RAG", "Prepared system prompt and model retry chain", {
            modelChain: modelChain.map((m) => `${m.provider}:${m.modelId}`),
            attemptsPerModel,
            retrievedChunks: similarChunks.length,
            systemPromptChars: systemPrompt.length,
            retrievalDurationMs,
        });

        const citations: RagSourceCitation[] = similarChunks.map((chunk) => ({
            id: chunk.id,
            documentId: chunk.documentId,
            fileName: chunk.fileName,
            pageNumber: chunk.pageNumber,
            chunkIndex: chunk.chunkIndex,
            similarity: Number(chunk.similarity.toFixed(4)),
            excerpt:
                chunk.content.length > 260
                    ? `${chunk.content.slice(0, 260).trim()}...`
                    : chunk.content,
        }));

        // 4. Stream AI response with automatic per-model retries + multi-model fallback
        const stream = createUIMessageStream<RagUIMessage>({
            execute: async ({ writer }) => {
                let lastError: unknown;

                for (let modelIdx = 0; modelIdx < modelChain.length; modelIdx++) {
                    const spec = modelChain[modelIdx];

                    for (let attempt = 1; attempt <= attemptsPerModel; attempt++) {
                        let streamedTextStarted = false;
                        let streamError: unknown = null;
                        const preTextBuffer: InferUIMessageChunk<RagUIMessage>[] = [];

                        logger.info("CHAT", "Attempting LLM stream", {
                            provider: spec.provider,
                            model: spec.modelId,
                            attempt,
                            attemptsPerModel,
                            modelIndex: modelIdx + 1,
                            totalModels: modelChain.length,
                        });

                        try {
                            const result = streamText({
                                model: instantiateLanguageModel(spec),
                                system: systemPrompt,
                                messages: modelMessages,
                                maxRetries: 0,
                                onFinish: ({ finishReason, usage }) => {
                                    if (finishReason !== "error") {
                                        logger.info("CHAT", "Completed AI response stream", {
                                            provider: spec.provider,
                                            model: spec.modelId,
                                            attempt,
                                            finishReason,
                                            usage,
                                            totalDurationMs: Date.now() - requestStart,
                                        });
                                    }
                                },
                                onError: ({ error }) => {
                                    streamError = error;
                                    logger.warn("CHAT", "Stream error from model", {
                                        provider: spec.provider,
                                        model: spec.modelId,
                                        attempt,
                                        error: formatErrorMessage(error),
                                    });
                                },
                            });

                            const uiStream = toUIMessageStream<ToolSet, RagUIMessage>({
                                stream: result.stream,
                                sendStart: true,
                                sendFinish: true,
                                onError: (err) => {
                                    streamError = err;
                                    return formatErrorMessage(err);
                                },
                                messageMetadata: ({ part }) => {
                                    if (part.type === "start") {
                                        return {
                                            sources: citations,
                                            topK,
                                            model: spec.modelId,
                                            retrievalDurationMs,
                                        };
                                    }
                                    return undefined;
                                },
                            });

                            const reader = uiStream.getReader();

                            while (true) {
                                const { done, value } = await reader.read();
                                if (done) break;

                                if (value.type === "error") {
                                    streamError = new Error(value.errorText);
                                    if (!streamedTextStarted) {
                                        await reader.cancel();
                                        throw streamError;
                                    }
                                    writer.write(value);
                                    return;
                                }

                                if (!streamedTextStarted) {
                                    if (value.type === "text-delta" && value.delta.length > 0) {
                                        streamedTextStarted = true;
                                        for (const buffered of preTextBuffer) {
                                            writer.write(buffered);
                                        }
                                        preTextBuffer.length = 0;
                                        writer.write(value);
                                    } else {
                                        preTextBuffer.push(value);
                                    }
                                } else {
                                    writer.write(value);
                                }
                            }

                            if (streamError && !streamedTextStarted) {
                                throw streamError;
                            }

                            // If stream finished cleanly without text-delta (rare), flush any buffered chunks
                            if (!streamedTextStarted && preTextBuffer.length > 0) {
                                for (const buffered of preTextBuffer) {
                                    writer.write(buffered);
                                }
                            }

                            return;
                        } catch (err) {
                            lastError = err;

                            // Once text deltas were already sent to the client, do not replay another model
                            if (streamedTextStarted) {
                                throw err;
                            }

                            const hasMoreAttempts = attempt < attemptsPerModel;
                            const hasNextModel = modelIdx < modelChain.length - 1;

                            logger.warn("CHAT", "Model failed before response started", {
                                provider: spec.provider,
                                model: spec.modelId,
                                attempt,
                                attemptsPerModel,
                                nextAction: hasMoreAttempts
                                    ? "retry_same_model"
                                    : hasNextModel
                                      ? `fallback_to_${modelChain[modelIdx + 1].modelId}`
                                      : "fail_request",
                                error: formatErrorMessage(err),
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
                    : new Error("All configured AI models failed to generate a response");
            },
            onError: (err) => {
                const msg = formatErrorMessage(err);
                logger.error("CHAT", "All chat model retries and fallbacks exhausted", {
                    error: msg,
                    totalDurationMs: Date.now() - requestStart,
                });
                return msg;
            },
        });

        return createUIMessageStreamResponse({ stream });
    } catch (error) {
        const message = formatErrorMessage(error);
        logger.error("CHAT", "RAG chat request failed", {
            error: message,
            durationMs: Date.now() - requestStart,
        });
        return new Response(JSON.stringify({ error: message }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
        });
    }
}
