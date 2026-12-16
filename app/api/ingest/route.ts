import { NextRequest, NextResponse } from "next/server";
import { extractPdfPages } from "@/app/lib/pdf";

export async function POST(request: NextRequest) {
    try {
        const formData = await request.formData();
        const file = formData.get("file");

        if (!(file instanceof File)) {
            return NextResponse.json({ error: "No file provided" }, { status: 400 });
        }

        const isPdf =
            file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
        if (!isPdf) {
            return NextResponse.json(
                { error: "Only PDF files are supported" },
                { status: 400 }
            );
        }

        const buffer = Buffer.from(await file.arrayBuffer());
        const extracted = await extractPdfPages(buffer);

        if (extracted.pages.length === 0) {
            return NextResponse.json(
                { error: "No extractable text found in PDF" },
                { status: 400 }
            );
        }

        return NextResponse.json({
            fileName: file.name,
            totalPages: extracted.totalPages,
            pagesCount: extracted.pages.length,
            pages: extracted.pages,
        });
    } catch (error) {
        console.error("PDF ingestion failed:", error);
        return NextResponse.json(
            { error: "Failed to process PDF" },
            { status: 500 }
        );
    }
}