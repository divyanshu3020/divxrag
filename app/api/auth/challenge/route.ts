import { NextResponse } from "next/server";
import { createAuthChallenge, isAuthConfigured } from "@/app/lib/auth";

export async function GET() {
    if (!isAuthConfigured()) {
        return NextResponse.json(
            { error: "Passphrase gate is not configured on the server." },
            { status: 503 }
        );
    }

    const challenge = await createAuthChallenge();
    return NextResponse.json(challenge, {
        headers: {
            "Cache-Control": "no-store",
        },
    });
}
