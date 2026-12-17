import { google } from "@ai-sdk/google";
import {
    convertToModelMessages,
    createUIMessageStreamResponse,
    streamText,
    toUIMessageStream,
    type ToolSet,
} from "ai";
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
            "You are DivX RAG, an accurate and helpful PDF document assistant.",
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
        "You are DivX RAG, a precise AI assistant that answers questions using retrieved excerpts from the user's uploaded PDF documents.",
        "Guidelines:",
        "1. Ground your answer strictly in the provided PDF context below whenever answering questions about the documents.",
        "2. Cite supporting sources inline using the format `[fileName, p. X]` (or `[Source N]`) so the user can verify where each fact came from.",
        "3. If the provided context does not contain enough information to fully answer the question, state clearly what is missing instead of guessing or inventing details.",
        "4. Be concise, well-structured, and clear.",
        "",
        "Retrieved PDF Context:",
        contextBlock,
    ].join("\n");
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

        // 1. Embed user query (1536-dim via Google Gemini)
        const queryVector = await embedQuery(userQuery, {
            model: "gemini-embedding-001",
            dimensions: 1536,
            taskType: "RETRIEVAL_QUERY",
        });

        // 2. Top-K similarity search in pgvector
        const similarChunks = await searchSimilarChunks({
            queryVector,
            topK,
            documentIds,
        });

        const retrievalDurationMs = Date.now() - requestStart;

        // 3. Build grounded system prompt
        const systemPrompt = buildRagSystemPrompt(similarChunks);
        const chatModelId = process.env.GOOGLE_CHAT_MODEL || "gemma-3-12b-it";

        logger.info("RAG", "Prepared system prompt and starting LLM stream", {
            provider: "google",
            model: chatModelId,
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

        // 4. Stream AI response using ai + @ai-sdk/google
        const result = streamText({
            model: google(chatModelId),
            system: systemPrompt,
            messages: await convertToModelMessages(messages),
            onFinish: ({ finishReason, usage }) => {
                logger.info("CHAT", "Completed AI response stream", {
                    model: chatModelId,
                    finishReason,
                    usage,
                    totalDurationMs: Date.now() - requestStart,
                });
            },
            onError: ({ error }) => {
                logger.error("CHAT", "Error during AI response stream", {
                    model: chatModelId,
                    error: error instanceof Error ? error.message : String(error),
                });
            },
        });

        return createUIMessageStreamResponse({
            stream: toUIMessageStream<ToolSet, RagUIMessage>({
                stream: result.stream,
                messageMetadata: ({ part }) => {
                    if (part.type === "start") {
                        return {
                            sources: citations,
                            topK,
                            model: chatModelId,
                            retrievalDurationMs,
                        };
                    }
                    return undefined;
                },
            }),
        });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to process chat";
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
