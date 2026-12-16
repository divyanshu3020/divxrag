import { PDFParse } from "pdf-parse";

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

        return {
            text: result.text ?? nonEmptyPages.map((p) => p.text).join("\n\n"),
            pages: nonEmptyPages,
            totalPages:
                typeof result.total === "number"
                    ? result.total
                    : candidatePages.length,
        };
    } finally {
        await parser.destroy();
    }
}