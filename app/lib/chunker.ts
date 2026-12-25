import { logger } from "@/app/lib/logger";

export interface ChunkableSegment {
    pageNumber: number;
    sectionTitle?: string;
    text: string;
}

export interface ChunkMetadata {
    pageNumber: number | null;
    sectionTitle?: string;
    fileType?: "pdf" | "md";
    chunkIndex: number;
}

export interface DocumentChunk {
    content: string;
    metadata: ChunkMetadata;
}

export interface ChunkOptions {
    chunkSize?: number;
    overlap?: number;
    fileType?: "pdf" | "md";
}

function normalizeText(text: string): string {
    return text.replace(/\s+/g, " ").trim();
}

export function chunkPages(
    pages: ChunkableSegment[],
    options: ChunkOptions = {}
): DocumentChunk[] {
    const startedAt = Date.now();
    const chunkSize = Math.max(200, options.chunkSize ?? 800);
    const overlap = Math.max(0, Math.min(options.overlap ?? 120, chunkSize - 50));
    const step = chunkSize - overlap;
    const fileType = options.fileType ?? "pdf";

    logger.info("CHUNKER", "Starting page chunking", {
        pagesCount: pages.length,
        fileType,
        chunkSize,
        overlap,
    });

    const chunks: DocumentChunk[] = [];
    let globalChunkIndex = 0;

    for (const page of pages) {
        const cleanText = normalizeText(page.text);
        if (!cleanText) continue;

        let start = 0;

        while (start < cleanText.length) {
            let end = Math.min(start + chunkSize, cleanText.length);

            if (end < cleanText.length) {
                const minBreakIndex = start + Math.floor(chunkSize * 0.6);
                const lastSpace = cleanText.lastIndexOf(" ", end);
                if (lastSpace > minBreakIndex) {
                    end = lastSpace;
                }
            }

            const content = cleanText.slice(start, end).trim();
            if (content.length > 0) {
                chunks.push({
                    content,
                    metadata: {
                        pageNumber: fileType === "pdf" ? page.pageNumber : null,
                        ...(page.sectionTitle ? { sectionTitle: page.sectionTitle } : {}),
                        fileType,
                        chunkIndex: globalChunkIndex++,
                    },
                });
            }

            if (end >= cleanText.length) break;
            start = Math.max(start + step, end - overlap);
        }
    }

    const avgChunkChars =
        chunks.length > 0
            ? Math.round(
                  chunks.reduce((sum, c) => sum + c.content.length, 0) / chunks.length
              )
            : 0;

    logger.info("CHUNKER", "Completed page chunking", {
        pagesCount: pages.length,
        chunksCount: chunks.length,
        avgChunkChars,
        durationMs: Date.now() - startedAt,
    });

    return chunks;
}
