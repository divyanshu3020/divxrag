import { NextRequest, NextResponse } from "next/server";
import {
    getConfiguredOwnerName,
    isAuthConfigured,
    isRequestAuthenticated,
} from "@/app/lib/auth";

export async function GET(req: NextRequest) {
    const configured = isAuthConfigured();
    const authenticated = configured ? await isRequestAuthenticated(req) : false;

    return NextResponse.json({
        configured,
        authenticated,
        ownerName: authenticated ? getConfiguredOwnerName() : null,
    });
}
