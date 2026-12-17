import { NextResponse } from "next/server";
import { connection } from "next/server";
import { checkDbStatus } from "@/app/lib/db";
import { logger } from "@/app/lib/logger";

export async function GET() {
    await connection();
    logger.info("HEALTH", "GET /api/health requested");
    const status = await checkDbStatus();

    return NextResponse.json(status, {
        status: status.connected ? 200 : 503,
    });
}
