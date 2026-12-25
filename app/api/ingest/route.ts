import { NextRequest, NextResponse } from "next/server";
import { isRequestAuthenticated } from "@/app/lib/auth";
import { extractPdfPages } from "@/app/lib/pdf";
import { extractMarkdownSections } from "@/app/lib/markdown";
import { chunkPages, type ChunkableSegment } from "@/app/lib/chunker";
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

function validateUploadFile(
    file: File,
    buffer: Buffer
): { valid: boolean; fileType?: "pdf" | "md"; reason?: string } {
    const lowerName = file.name.toLowerCase();
    const isPdfExt = lowerName.endsWith(".pdf");
    const isMdExt = lowerName.endsWith(".md") || lowerName.endsWith(".markdown");

    if (buffer.byteLength === 0) {
        return {
            valid: false,
            reason: "Uploaded file is empty.",
        };
    }

    if (isPdfExt) {
        const hasValidPdfMime =
            file.type === "application/pdf" ||
            file.type === "" ||
            file.type === "application/x-pdf";

        if (!hasValidPdfMime) {
            return {
                valid: false,
                reason: "Invalid MIME type for PDF file.",
            };
        }

        const header = buffer.subarray(0, 5).toString("ascii");
        if (header !== "%PDF-") {
            return {
                valid: false,
                reason: "Invalid PDF signature. Please upload a valid PDF file.",
            };
        }

        return { valid: true, fileType: "pdf" };
    }

    if (isMdExt) {
        const hasValidMdMime =
            file.type === "" ||
            file.type === "text/markdown" ||
            file.type === "text/x-markdown" ||
            file.type === "text/plain" ||
            file.type === "application/octet-stream";

        if (!hasValidMdMime) {
            return {
                valid: false,
                reason: "Invalid MIME type for Markdown file.",
            };
        }

        return { valid: true, fileType: "md" };
    }

    return {
        valid: false,
        reason: "Only PDF (.pdf) and Markdown (.md) files are supported.",
    };
}

async function runIngestionPipeline(
    file: File,
    buffer: Buffer,
    fileType: "pdf" | "md",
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

    logger.info("INGEST", "Starting background document ingestion pipeline", {
        fileName: file.name,
        fileType,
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

    let segments: ChunkableSegment[] = [];
    let totalUnits = 0;
    const unitLabel = fileType === "md" ? "section" : "page";

    emit("extracting", `Reading ${unitLabel}s from ${file.name}...`);

    if (fileType === "md") {
        const extracted = extractMarkdownSections(buffer, file.name);
        if (extracted.sections.length === 0) {
            logger.warn("INGEST", "Markdown file contained no extractable text", {
                fileName: file.name,
            });
            throw new Error("No extractable text found in Markdown file");
        }
        segments = extracted.sections.map((s) => ({
            pageNumber: s.sectionNumber,
            sectionTitle: s.sectionTitle,
            text: s.text,
        }));
        totalUnits = extracted.totalSections;
    } else {
        const extracted = await extractPdfPages(buffer);
        if (extracted.pages.length === 0) {
            logger.warn("INGEST", "PDF contained no extractable text", {
                fileName: file.name,
                totalPages: extracted.totalPages,
            });
            throw new Error("No extractable text found in PDF");
        }
        segments = extracted.pages;
        totalUnits = extracted.totalPages;
    }

    emit(
        "extracting",
        `Read ${segments.length} ${unitLabel}(s) of ${totalUnits}`,
        {
            totalPages: totalUnits,
            pagesCount: segments.length,
        }
    );

    emit("chunking", "Organizing document passages...");
    const chunks = chunkPages(segments, { chunkSize: 800, overlap: 120, fileType });

    if (chunks.length === 0) {
        throw new Error("No passages could be extracted from document");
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
        totalPages: totalUnits,
        chunks,
        vectors,
    });

    const durationMs = Date.now() - pipelineStart;
    const summary = {
        documentId: stored.documentId,
        fileName: file.name,
        totalPages: totalUnits,
        pagesCount: segments.length,
        chunksCount: chunks.length,
        insertedChunksCount: stored.insertedChunksCount,
        durationMs,
    };

    logger.info("INGEST", "Completed background document ingestion pipeline", summary);

    emit(
        "done",
        `Ready: ${file.name} (${chunks.length} passages across ${totalUnits} ${unitLabel}${totalUnits === 1 ? "" : "s"})`,
        summary,
        "complete"
    );

    return {
        ...summary,
        stages,
    };
}

export async function POST(request: NextRequest) {
    if (!(await isRequestAuthenticated(request))) {
        return NextResponse.json({ error: "Locked. Passphrase required." }, { status: 401 });
    }

    const wantsStream =
        request.nextUrl.searchParams.get("stream") === "1" ||
        request.headers.get("accept")?.includes("application/x-ndjson");

    try {
        logger.info("INGEST", "Received document upload request", {
            streamingProgress: wantsStream,
        });

        const formData = await request.formData();
        const file = formData.get("file");

        if (!(file instanceof File)) {
            logger.warn("INGEST", "Upload rejected: missing file field");
            return NextResponse.json({ error: "No file provided" }, { status: 400 });
        }

        const buffer = Buffer.from(await file.arrayBuffer());
        const validation = validateUploadFile(file, buffer);

        if (!validation.valid || !validation.fileType) {
            logger.warn("INGEST", "Upload rejected: unsupported or invalid file", {
                fileName: file.name,
                mimeType: file.type || "unknown",
                sizeBytes: buffer.byteLength,
                reason: validation.reason,
            });
            return NextResponse.json(
                { error: validation.reason ?? "Only PDF and Markdown files are supported" },
                { status: 400 }
            );
        }

        const fileType = validation.fileType;

        if (!wantsStream) {
            const result = await runIngestionPipeline(file, buffer, fileType);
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
                    message: `Validated ${fileType.toUpperCase()} file (${file.name}, ${(buffer.byteLength / 1024).toFixed(1)} KB)`,
                    detail: { fileName: file.name, fileType, sizeBytes: buffer.byteLength },
                    timestamp: new Date().toISOString(),
                });

                try {
                    await runIngestionPipeline(file, buffer, fileType, sendEvent);
                } catch (error) {
                    const message =
                        error instanceof Error ? error.message : "Failed to process document";
                    logger.error("INGEST", "Streaming document ingestion failed", {
                        fileName: file.name,
                        fileType,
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
        const message = error instanceof Error ? error.message : "Failed to process document";
        logger.error("INGEST", "Document ingestion failed", { error: message });
        const status =
            message.includes("No extractable text") ||
            message.includes("Only PDF") ||
            message.includes("Invalid Markdown")
                ? 400
                : 500;
        return NextResponse.json({ error: message }, { status });
    }
}
