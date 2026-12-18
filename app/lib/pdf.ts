import { extractText, getDocumentProxy } from "unpdf";
import { logger } from "@/app/lib/logger";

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

    const bytes = data instanceof Uint8Array ? new Uint8Array(data) : new Uint8Array(data);
    const pdf = await getDocumentProxy(bytes);

    try {
        const { totalPages, text: pageTexts } = await extractText(pdf, {
            mergePages: false,
        });

        const mappedPages: PdfPageText[] = pageTexts.map((pageText, index) => ({
            pageNumber: index + 1,
            text: typeof pageText === "string" ? pageText.trim() : "",
        }));

        const nonEmptyPages = mappedPages.filter((p) => p.text.length > 0);
        const fullText = nonEmptyPages.map((p) => p.text).join("\n\n");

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
        await pdf.loadingTask.destroy();
        logger.debug("PDF", "PDF parser resources released");
    }
}
