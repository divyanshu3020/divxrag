import { NextRequest, NextResponse } from "next/server";
import {
    createSessionToken,
    getConfiguredOwnerName,
    isAuthConfigured,
    SESSION_COOKIE_NAME,
    verifyChallengeProof,
} from "@/app/lib/auth";

export async function POST(req: NextRequest) {
    if (!isAuthConfigured()) {
        return NextResponse.json(
            { error: "Passphrase gate is not configured on the server (AUTH_PASSWORD missing)." },
            { status: 503 }
        );
    }

    const body = (await req.json().catch(() => null)) as {
        nonce?: string;
        exp?: number;
        sig?: string;
        proof?: string;
    } | null;

    const ok = await verifyChallengeProof({
        nonce: body?.nonce,
        exp: body?.exp,
        sig: body?.sig,
        proof: body?.proof,
    });

    if (!ok) {
        return NextResponse.json(
            { authenticated: false, error: "Incorrect passphrase." },
            { status: 401 }
        );
    }

    const token = await createSessionToken();
    const response = NextResponse.json({
        authenticated: true,
        ownerName: getConfiguredOwnerName(),
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
    });

    return response;
}
