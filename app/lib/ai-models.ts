import { google } from "@ai-sdk/google";
import { openai } from "@ai-sdk/openai";
import type { EmbeddingModel, LanguageModel } from "ai";

export type AiProviderName = "google" | "openai";

export interface ResolvedModelSpec {
    raw: string;
    provider: AiProviderName;
    modelId: string;
}

export interface RetryConfig {
    attemptsPerModel: number;
    baseDelayMs: number;
}

const DEFAULT_CHAT_PRIMARY = "gemma-3-12b-it";
const DEFAULT_CHAT_FALLBACKS = [
    "gemma-3-27b-it",
    "gemma-3-4b-it",
    "gemini-3.1-flash-lite-preview",
    "gemini-3.5-flash-lite",
];

const DEFAULT_EMBEDDING_PRIMARY = "gemini-embedding-001";
const DEFAULT_EMBEDDING_DIMENSIONS = 1536;

function parseCsvEnv(value: string | undefined): string[] {
    if (!value) return [];
    return value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
}

function parsePositiveInt(value: string | undefined, fallback: number, min = 1, max = 10): number {
    if (!value) return fallback;
    const parsed = Number.parseInt(value, 10);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.max(min, Math.min(parsed, max));
}

export function parseModelSpec(spec: string): ResolvedModelSpec {
    const trimmed = spec.trim();

    if (trimmed.startsWith("openai:")) {
        return { raw: trimmed, provider: "openai", modelId: trimmed.slice("openai:".length) };
    }
    if (trimmed.startsWith("google:")) {
        return { raw: trimmed, provider: "google", modelId: trimmed.slice("google:".length) };
    }

    if (
        trimmed.startsWith("gpt-") ||
        trimmed.startsWith("o1") ||
        trimmed.startsWith("o3") ||
        trimmed.startsWith("o4") ||
        trimmed.startsWith("text-embedding-")
    ) {
        return { raw: trimmed, provider: "openai", modelId: trimmed };
    }

    return { raw: trimmed, provider: "google", modelId: trimmed };
}

function dedupeSpecs(specs: string[]): ResolvedModelSpec[] {
    const seen = new Set<string>();
    const result: ResolvedModelSpec[] = [];

    for (const raw of specs) {
        const parsed = parseModelSpec(raw);
        const key = `${parsed.provider}:${parsed.modelId}`;
        if (!parsed.modelId || seen.has(key)) continue;
        seen.add(key);
        result.push(parsed);
    }

    return result;
}

export function getChatModelChain(): ResolvedModelSpec[] {
    // Allow full override via CHAT_MODELS or GOOGLE_CHAT_MODELS if provided
    const fullList = parseCsvEnv(process.env.CHAT_MODELS ?? process.env.GOOGLE_CHAT_MODELS);
    if (fullList.length > 0) {
        return dedupeSpecs(fullList);
    }

    const primary = process.env.GOOGLE_CHAT_MODEL?.trim() || DEFAULT_CHAT_PRIMARY;
    const envFallbacks =
        process.env.GOOGLE_CHAT_FALLBACK_MODELS !== undefined
            ? parseCsvEnv(process.env.GOOGLE_CHAT_FALLBACK_MODELS)
            : DEFAULT_CHAT_FALLBACKS;

    return dedupeSpecs([primary, ...envFallbacks]);
}

export function getEmbeddingModelChain(): ResolvedModelSpec[] {
    const fullList = parseCsvEnv(
        process.env.EMBEDDING_MODELS ?? process.env.GOOGLE_EMBEDDING_MODELS
    );
    if (fullList.length > 0) {
        return dedupeSpecs(fullList);
    }

    const primary = process.env.GOOGLE_EMBEDDING_MODEL?.trim() || DEFAULT_EMBEDDING_PRIMARY;
    const envFallbacks = parseCsvEnv(process.env.GOOGLE_EMBEDDING_FALLBACK_MODELS);

    return dedupeSpecs([primary, ...envFallbacks]);
}

export function getEmbeddingDimensions(): number {
    return parsePositiveInt(
        process.env.EMBEDDING_DIMENSIONS,
        DEFAULT_EMBEDDING_DIMENSIONS,
        128,
        3072
    );
}

export function getRetryConfig(): RetryConfig {
    return {
        attemptsPerModel: parsePositiveInt(
            process.env.AI_RETRY_ATTEMPTS_PER_MODEL,
            2,
            1,
            5
        ),
        baseDelayMs: parsePositiveInt(
            process.env.AI_RETRY_DELAY_MS,
            800,
            100,
            15000
        ),
    };
}

export function instantiateLanguageModel(spec: ResolvedModelSpec): LanguageModel {
    if (spec.provider === "openai") {
        return openai(spec.modelId);
    }
    return google(spec.modelId);
}

export function instantiateEmbeddingModel(spec: ResolvedModelSpec): EmbeddingModel {
    if (spec.provider === "openai") {
        return openai.embedding(spec.modelId);
    }
    return google.embedding(spec.modelId);
}

export function computeRetryDelayMs(attemptNumber: number, baseDelayMs: number): number {
    const exponential = baseDelayMs * Math.pow(2, Math.max(0, attemptNumber - 1));
    const jitter = Math.floor(Math.random() * 200);
    return exponential + jitter;
}

export function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
