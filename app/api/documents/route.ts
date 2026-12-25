import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { isRequestAuthenticated } from "@/app/lib/auth";
import { deleteDocument, listDocuments } from "@/app/lib/vector-store";
import { logger } from "@/app/lib/logger";

export async function GET(request: NextRequest) {
    await connection();
    if (!(await isRequestAuthenticated(request))) {
        return NextResponse.json({ error: "Locked. Passphrase required." }, { status: 401 });
    }
    try {
        logger.info("DOCUMENTS", "GET /api/documents requested");
        const documents = await listDocuments();
        return NextResponse.json(
            { documents },
            { headers: { "Cache-Control": "no-store" } }
        );
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error("DOCUMENTS", "Failed to list documents", { error: message });
        return NextResponse.json({ error: "Failed to load documents" }, { status: 500 });
    }
}

export async function DELETE(request: NextRequest) {
    if (!(await isRequestAuthenticated(request))) {
        return NextResponse.json({ error: "Locked. Passphrase required." }, { status: 401 });
    }
    try {
        const id = request.nextUrl.searchParams.get("id");
        if (!id) {
            return NextResponse.json({ error: "Document id is required" }, { status: 400 });
        }

        logger.info("DOCUMENTS", "DELETE /api/documents requested", { id });
        const deleted = await deleteDocument(id);

        if (!deleted) {
            return NextResponse.json({ error: "Document not found" }, { status: 404 });
        }

        return NextResponse.json({ deleted: true, id });
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error("DOCUMENTS", "Failed to delete document", { error: message });
        return NextResponse.json({ error: "Failed to delete document" }, { status: 500 });
    }
}
