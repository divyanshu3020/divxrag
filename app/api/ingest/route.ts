import { NextRequest, NextResponse } from "next/server";
import { extractPdfPages } from "@/app/lib/pdf";
import { chunkPages } from "@/app/lib/chunker";
import { embedTexts } from "@/app/lib/embedding";
import { storeDocumentWithChunks } from "@/app/lib/vector-store";
import { checkDbStatus } from "@/app/lib/db";
import { logger } from "@/app/lib/logger";

export interface IngestStageEvent {
    type: "progress" | "complete" | "error";
    stage:
        | "validating"
        | "db_check"
        | "extracting"
        | "chunking"
        | "embedding"
        | "storing"
        | "done"
        | "failed";
    message: string;
    detail?: Record<string, unknown>;
    timestamp: string;
}

function isStrictPdfFile(file: File, buffer: Buffer): { valid: boolean; reason?: string } {
    const hasPdfExtension = file.name.toLowerCase().endsWith(".pdf");
    const hasValidMime =
        file.type === "application/pdf" || file.type === "" || file.type === "application/x-pdf";

    if (!hasPdfExtension || !hasValidMime) {
        return {
            valid: false,
            reason: "Only PDF files (.pdf) are supported",
        };
    }

    const header = buffer.subarray(0, 5).toString("ascii");
    if (header !== "%PDF-") {
        return {
            valid: false,
            reason: "Invalid PDF signature. Please upload a valid PDF file.",
        };
    }

    return { valid: true };
}

async function runIngestionPipeline(
    file: File,
    buffer: Buffer,
    onProgress?: (event: IngestStageEvent) => void
) {
    const pipelineStart = Date.now();
    const stages: IngestStageEvent[] = [];

    const emit = (
        stage: IngestStageEvent["stage"],
        message: string,
        detail?: Record<string, unknown>,
        type: IngestStageEvent["type"] = "progress"
    ) => {
        const event: IngestStageEvent = {
            type,
            stage,
            message,
            detail,
            timestamp: new Date().toISOString(),
        };
        stages.push(event);
        onProgress?.(event);
    };

    logger.info("INGEST", "Starting background PDF ingestion pipeline", {
        fileName: file.name,
        fileSizeBytes: buffer.byteLength,
        mimeType: file.type || "unknown",
    });

    emit("db_check", "Connecting to document workspace...");
    const dbStatus = await checkDbStatus();
    if (!dbStatus.connected) {
        throw new Error(`Document storage unavailable: ${dbStatus.error ?? "unknown error"}`);
    }
    if (!dbStatus.tablesReady) {
        throw new Error("Document storage is not initialized yet.");
    }
    emit("db_check", `Workspace ready (${dbStatus.latencyMs}ms)`, {
        latencyMs: dbStatus.latencyMs,
    });

    emit("extracting", `Reading pages from ${file.name}...`);
    const extracted = await extractPdfPages(buffer);

    if (extracted.pages.length === 0) {
        logger.warn("INGEST", "PDF contained no extractable text", {
            fileName: file.name,
            totalPages: extracted.totalPages,
        });
        throw new Error("No extractable text found in PDF");
    }

    emit(
        "extracting",
        `Read ${extracted.pages.length} page(s) of ${extracted.totalPages}`,
        {
            totalPages: extracted.totalPages,
            pagesCount: extracted.pages.length,
        }
    );

    emit("chunking", "Organizing document passages...");
    const chunks = chunkPages(extracted.pages, { chunkSize: 800, overlap: 120 });

    if (chunks.length === 0) {
        throw new Error("No passages could be extracted from PDF");
    }

    emit("chunking", `Prepared ${chunks.length} passage(s)`, {
        chunksCount: chunks.length,
    });

    emit("embedding", `Indexing ${chunks.length} passage(s)...`, {
        chunksCount: chunks.length,
    });

    const vectors = await embedTexts(
        chunks.map((c) => c.content),
        {
            batchSize: 50,
            model: "gemini-embedding-001",
            dimensions: 1536,
            taskType: "RETRIEVAL_DOCUMENT",
            onBatchProgress: ({ batchIndex, totalBatches, embeddedCount, totalCount }) => {
                emit(
                    "embedding",
                    `Indexed batch ${batchIndex}/${totalBatches} (${embeddedCount}/${totalCount} passages)`,
                    { batchIndex, totalBatches, embeddedCount, totalCount }
                );
            },
        }
    );

    emit("storing", `Saving ${chunks.length} passages to library...`);
    const stored = await storeDocumentWithChunks({
        fileName: file.name,
        totalPages: extracted.totalPages,
        chunks,
        vectors,
    });

    const durationMs = Date.now() - pipelineStart;
    const summary = {
        documentId: stored.documentId,
        fileName: file.name,
        totalPages: extracted.totalPages,
        pagesCount: extracted.pages.length,
        chunksCount: chunks.length,
        insertedChunksCount: stored.insertedChunksCount,
        durationMs,
    };

    logger.info("INGEST", "Completed background PDF ingestion pipeline", summary);

    emit(
        "done",
        `Ready: ${file.name} (${chunks.length} passages across ${extracted.totalPages} pages)`,
        summary,
        "complete"
    );

    return {
        ...summary,
        stages,
    };
}

export async function POST(request: NextRequest) {
    const wantsStream =
        request.nextUrl.searchParams.get("stream") === "1" ||
        request.headers.get("accept")?.includes("application/x-ndjson");

    try {
        logger.info("INGEST", "Received PDF upload request", {
            streamingProgress: wantsStream,
        });

        const formData = await request.formData();
        const file = formData.get("file");

        if (!(file instanceof File)) {
            logger.warn("INGEST", "Upload rejected: missing file field");
            return NextResponse.json({ error: "No file provided" }, { status: 400 });
        }

        const buffer = Buffer.from(await file.arrayBuffer());
        const validation = isStrictPdfFile(file, buffer);

        if (!validation.valid) {
            logger.warn("INGEST", "Upload rejected: invalid non-PDF file", {
                fileName: file.name,
                mimeType: file.type || "unknown",
                sizeBytes: buffer.byteLength,
                reason: validation.reason,
            });
            return NextResponse.json(
                { error: validation.reason ?? "Only PDF files are supported" },
                { status: 400 }
            );
        }

        if (!wantsStream) {
            const result = await runIngestionPipeline(file, buffer);
            return NextResponse.json(result);
        }

        const encoder = new TextEncoder();
        const stream = new ReadableStream({
            async start(controller) {
                const sendEvent = (event: IngestStageEvent) => {
                    controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
                };

                sendEvent({
                    type: "progress",
                    stage: "validating",
                    message: `Validated PDF file (${file.name}, ${(buffer.byteLength / 1024).toFixed(1)} KB)`,
                    detail: { fileName: file.name, sizeBytes: buffer.byteLength },
                    timestamp: new Date().toISOString(),
                });

                try {
                    await runIngestionPipeline(file, buffer, sendEvent);
                } catch (error) {
                    const message =
                        error instanceof Error ? error.message : "Failed to process PDF";
                    logger.error("INGEST", "Streaming PDF ingestion failed", {
                        fileName: file.name,
                        error: message,
                    });
                    sendEvent({
                        type: "error",
                        stage: "failed",
                        message,
                        timestamp: new Date().toISOString(),
                    });
                } finally {
                    controller.close();
                }
            },
        });

        return new Response(stream, {
            headers: {
                "Content-Type": "application/x-ndjson; charset=utf-8",
                "Cache-Control": "no-cache, no-transform",
            },
        });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to process PDF";
        logger.error("INGEST", "PDF ingestion failed", { error: message });
        const status =
            message.includes("No extractable text") || message.includes("Only PDF") ? 400 : 500;
        return NextResponse.json({ error: message }, { status });
    }
}
