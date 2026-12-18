import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { PDFParse } from "pdf-parse";
import { logger } from "@/app/lib/logger";

let workerConfigured = false;

function ensurePdfWorkerConfigured(): void {
    if (workerConfigured) return;

    const candidatePaths = [
        path.join(process.cwd(), "node_modules", "pdfjs-dist", "legacy", "build", "pdf.worker.mjs"),
        path.join(process.cwd(), "node_modules", "pdf-parse", "dist", "pdf-parse", "esm", "pdf.worker.mjs"),
    ];

    for (const candidate of candidatePaths) {
        if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) {
            const workerUrl = pathToFileURL(candidate).href;
            PDFParse.setWorker(workerUrl);
            workerConfigured = true;
            logger.debug("PDF", "Configured pdf.js workerSrc", { workerUrl });
            return;
        }
    }

    logger.warn("PDF", "Could not locate local pdf.worker.mjs; falling back to default worker resolution");
}

export interface PdfPageText {
    pageNumber: number;
    text: string;
}

export interface ExtractedPdfResult {
    text: string;
    pages: PdfPageText[];
    totalPages: number;
}

export async function extractPdfPages(
    data: Buffer | Uint8Array
): Promise<ExtractedPdfResult> {
    const start = Date.now();
    logger.info("PDF", "Starting PDF text extraction", {
        byteLength: data.byteLength,
    });

    ensurePdfWorkerConfigured();
    const parser = new PDFParse({ data });

    try {
        const result = await parser.getText();
        const rawPages = Array.isArray(result.pages) ? result.pages : [];

        const mappedPages: PdfPageText[] = rawPages.map((page, index) => ({
            pageNumber: typeof page?.num === "number" ? page.num : index + 1,
            text: typeof page?.text === "string" ? page.text.trim() : "",
        }));

        const candidatePages: PdfPageText[] =
            mappedPages.length > 0
                ? mappedPages
                : result.text
                    ? [{ pageNumber: 1, text: result.text.trim() }]
                    : [];

        const nonEmptyPages = candidatePages.filter((p) => p.text.length > 0);
        const totalPages =
            typeof result.total === "number"
                ? result.total
                : candidatePages.length;
        const fullText = result.text ?? nonEmptyPages.map((p) => p.text).join("\n\n");

        logger.info("PDF", "Completed PDF text extraction", {
            totalPages,
            nonEmptyPages: nonEmptyPages.length,
            totalCharacters: fullText.length,
            durationMs: Date.now() - start,
        });

        return {
            text: fullText,
            pages: nonEmptyPages,
            totalPages,
        };
    } catch (error) {
        logger.error("PDF", "Failed to extract text from PDF", {
            error: error instanceof Error ? error.message : String(error),
            durationMs: Date.now() - start,
        });
        throw error;
    } finally {
        await parser.destroy();
        logger.debug("PDF", "PDF parser resources released");
    }
}
