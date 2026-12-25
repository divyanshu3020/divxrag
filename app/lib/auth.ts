import type { NextRequest } from "next/server";

export const SESSION_COOKIE_NAME = "divx_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

const encoder = new TextEncoder();

function getConfiguredPassword(): string {
    return (process.env.AUTH_PASSWORD ?? "").trim();
}

export function getConfiguredOwnerName(): string | null {
    const name = (process.env.AUTH_USERNAME ?? "").trim();
    return name.length > 0 ? name : null;
}

export function isAuthConfigured(): boolean {
    return getConfiguredPassword().length > 0;
}

function getSigningSecret(): string {
    const explicit = (process.env.AUTH_SECRET ?? "").trim();
    if (explicit.length > 0) return explicit;
    return `divx-fallback-secret:${getConfiguredPassword()}`;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
    return crypto.subtle.importKey(
        "raw",
        encoder.encode(secret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign", "verify"]
    );
}

function toBase64Url(bytes: Uint8Array): string {
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array | null {
    try {
        const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (str.length % 4)) % 4);
        const binary = atob(padded);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return bytes;
    } catch {
        return null;
    }
}

async function sha256Bytes(value: string): Promise<Uint8Array> {
    const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
    return new Uint8Array(digest);
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) {
        diff |= a[i] ^ b[i];
    }
    return diff === 0;
}

export async function verifyPassphrase(candidate: string): Promise<boolean> {
    const expected = getConfiguredPassword();
    if (!expected || !candidate) return false;

    const [a, b] = await Promise.all([
        sha256Bytes(candidate),
        sha256Bytes(expected),
    ]);
    return constantTimeEqual(a, b);
}

const CHALLENGE_TTL_MS = 1000 * 60 * 2; // 2 minutes

export interface AuthChallenge {
    nonce: string;
    exp: number;
    sig: string;
}

export async function createAuthChallenge(): Promise<AuthChallenge> {
    const randomBytes = new Uint8Array(24);
    crypto.getRandomValues(randomBytes);
    const nonce = toBase64Url(randomBytes);
    const exp = Date.now() + CHALLENGE_TTL_MS;
    const key = await importHmacKey(getSigningSecret());
    const sigBytes = await crypto.subtle.sign(
        "HMAC",
        key,
        encoder.encode(`${nonce}.${exp}`)
    );
    return {
        nonce,
        exp,
        sig: toBase64Url(new Uint8Array(sigBytes)),
    };
}

export async function verifyChallengeProof(input: {
    nonce?: string;
    exp?: number;
    sig?: string;
    proof?: string;
}): Promise<boolean> {
    const expectedPassword = getConfiguredPassword();
    if (
        !expectedPassword ||
        typeof input.nonce !== "string" ||
        typeof input.exp !== "number" ||
        typeof input.sig !== "string" ||
        typeof input.proof !== "string"
    ) {
        return false;
    }

    if (Date.now() > input.exp) {
        return false;
    }

    const sigBytes = fromBase64Url(input.sig);
    const proofBytes = fromBase64Url(input.proof);
    if (!sigBytes || !proofBytes) {
        return false;
    }

    try {
        const serverKey = await importHmacKey(getSigningSecret());
        const validChallenge = await crypto.subtle.verify(
            "HMAC",
            serverKey,
            sigBytes.buffer.slice(
                sigBytes.byteOffset,
                sigBytes.byteOffset + sigBytes.byteLength
            ) as ArrayBuffer,
            encoder.encode(`${input.nonce}.${input.exp}`)
        );
        if (!validChallenge) return false;

        const passwordHash = await sha256Bytes(expectedPassword);
        const proofKey = await crypto.subtle.importKey(
            "raw",
            passwordHash.buffer.slice(
                passwordHash.byteOffset,
                passwordHash.byteOffset + passwordHash.byteLength
            ) as ArrayBuffer,
            { name: "HMAC", hash: "SHA-256" },
            false,
            ["sign"]
        );
        const expectedProof = new Uint8Array(
            await crypto.subtle.sign("HMAC", proofKey, encoder.encode(input.nonce))
        );

        return constantTimeEqual(proofBytes, expectedProof);
    } catch {
        return false;
    }
}

export async function createSessionToken(): Promise<string> {
    const exp = Date.now() + SESSION_TTL_MS;
    const payload = JSON.stringify({
        sub: getConfiguredOwnerName() ?? "owner",
        exp,
    });
    const payloadB64 = toBase64Url(encoder.encode(payload));
    const key = await importHmacKey(getSigningSecret());
    const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payloadB64));
    const sigB64 = toBase64Url(new Uint8Array(sig));
    return `${payloadB64}.${sigB64}`;
}

export async function verifySessionToken(token: string | undefined | null): Promise<boolean> {
    if (!token || !isAuthConfigured()) return false;
    const dotIdx = token.indexOf(".");
    if (dotIdx <= 0) return false;

    const payloadB64 = token.slice(0, dotIdx);
    const sigB64 = token.slice(dotIdx + 1);
    const sigBytes = fromBase64Url(sigB64);
    if (!sigBytes) return false;

    try {
        const key = await importHmacKey(getSigningSecret());
        const validSig = await crypto.subtle.verify(
            "HMAC",
            key,
            sigBytes.buffer.slice(sigBytes.byteOffset, sigBytes.byteOffset + sigBytes.byteLength) as ArrayBuffer,
            encoder.encode(payloadB64)
        );
        if (!validSig) return false;

        const payloadBytes = fromBase64Url(payloadB64);
        if (!payloadBytes) return false;

        const parsed = JSON.parse(new TextDecoder().decode(payloadBytes)) as {
            exp?: number;
        };
        if (typeof parsed.exp !== "number" || Date.now() > parsed.exp) {
            return false;
        }

        return true;
    } catch {
        return false;
    }
}

function parseCookieValue(cookieHeader: string | null, name: string): string | undefined {
    if (!cookieHeader) return undefined;
    const parts = cookieHeader.split(";");
    for (const part of parts) {
        const [k, ...rest] = part.trim().split("=");
        if (k === name) {
            return decodeURIComponent(rest.join("="));
        }
    }
    return undefined;
}

export async function isRequestAuthenticated(req: Request | NextRequest): Promise<boolean> {
    if ("cookies" in req && typeof req.cookies?.get === "function") {
        const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
        return verifySessionToken(token);
    }
    const token = parseCookieValue(req.headers.get("cookie"), SESSION_COOKIE_NAME);
    return verifySessionToken(token);
}
