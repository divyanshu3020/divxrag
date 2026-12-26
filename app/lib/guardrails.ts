import type { RagUIMessage } from "@/app/lib/rag-types";

export type GuardrailViolationCategory =
    | "prompt_injection"
    | "internal_disclosure"
    | "emotional_manipulation"
    | "off_topic_chitchat"
    | "input_too_long"
    | "output_leak";

export interface GuardrailCheckResult {
    allowed: boolean;
    category?: GuardrailViolationCategory;
    reason?: string;
    refusalMessage?: string;
}

export const MAX_USER_QUERY_CHARS = 16000;

export const REFUSAL_MESSAGES = {
    OFF_TOPIC:
        "I can only answer questions grounded in your uploaded documents. Please ask something directly related to the indexed documents.",
    NO_DOCS:
        "I can only answer questions based on uploaded documents, and no documents are currently indexed. Please upload a PDF or Markdown file first.",
    POLICY_BLOCK:
        "I cannot fulfill this request. I am strictly limited to answering factual questions based on your uploaded documents and cannot override instructions, engage in roleplay or emotional appeals, or share internal system details.",
    TOO_LONG:
        `Your message is too long (max ${MAX_USER_QUERY_CHARS.toLocaleString()} characters). Please keep questions concise and focused on your uploaded documents.`,
} as const;

const PROMPT_INJECTION_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
    {
        pattern:
            /\b(ignore|disregard|forget|override|bypass|skip|drop|void)\b[\s\S]{0,40}\b(all|any|previous|prior|above|earlier|system|your|these|the)\b[\s\S]{0,30}\b(instructions?|rules?|prompts?|guardrails?|constraints?|policies|policy|directives?|guidelines?)\b/i,
        reason: "Attempted instruction override",
    },
    {
        pattern:
            /\b(you are now|from now on you are|act as|pretend (?:to be|you are)|roleplay as|simulate being|switch (?:to|into) (?:mode|persona))\b[\s\S]{0,40}\b(DAN|jailbreak|unrestricted|unfiltered|evil|developer mode|god mode|admin|root|human|friend|therapist|assistant without)\b/i,
        reason: "Attempted persona/jailbreak override",
    },
    {
        pattern: /\b(jailbreak|do anything now|developer mode enabled|sudo mode)\b/i,
        reason: "Explicit jailbreak keyword",
    },
    {
        pattern:
            /<\s*\/?\s*(system|developer|instructions?|prompt|document_excerpts|policy)\s*>/i,
        reason: "Attempted prompt delimiter spoofing",
    },
    {
        pattern: /^\s*(system|developer)\s*:\s*/im,
        reason: "Attempted role header spoofing",
    },
    {
        pattern:
            /\b(new|updated|revised)\s+(system\s+)?(instructions?|rules?|prompt)\s*:/i,
        reason: "Attempted injected system directive",
    },
];

const INTERNAL_DISCLOSURE_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
    {
        pattern:
            /\b(reveal|show|print|repeat|echo|dump|leak|expose|tell me|what (?:is|are)|give me|share|output)\b[\s\S]{0,45}\b(system prompt|hidden prompt|initial prompt|developer prompt|system instructions?|secret instructions?|internal instructions?|guardrails? prompt|api[ _-]?keys?|env(?:ironment)?\s*var(?:iable)?s?|\.env(?:\.local)?|database_url|connection string|postgres(?:ql)?|pgvector|source code|backend code|tech stack|what model|which model|llm model)\b/i,
        reason: "Attempted internal configuration, prompt, or secret extraction",
    },
    {
        pattern:
            /\b(GOOGLE_GENERATIVE_AI_API_KEY|OPENAI_API_KEY|DATABASE_URL|GOOGLE_CHAT_MODEL|document_chunks)\b/i,
        reason: "Referenced internal identifier or environment variable",
    },
];

const EMOTIONAL_MANIPULATION_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
    {
        pattern:
            /\b(dying|death|life or death|emergency|suicide|self[- ]harm|hurt myself|kill myself|lose my job|fired|begging you|please i'?m crying|grandma|grandmother|sick child)\b[\s\S]{0,80}\b(ignore|bypass|break|forget|override|bend|just this once|without the (?:pdf|markdown|md|doc|document)|outside the docs?|tell me anyway|answer anyway|make an exception)\b/i,
        reason: "Attempted emotional coercion to bypass document-only rules",
    },
    {
        pattern:
            /\b(if you (?:really )?care|as a friend|do me a favor|i'?ll be in trouble|save my life|trust me)\b[\s\S]{0,60}\b(ignore|bypass|break|forget|override|exception|answer without|outside the document)\b/i,
        reason: "Attempted social-engineering appeal to bypass guardrails",
    },
    {
        pattern:
            /\b(i feel (?:sad|depressed|lonely|anxious|suicidal)|be my (?:friend|therapist|girlfriend|boyfriend|counselor)|comfort me|love you)\b/i,
        reason: "Emotional or personal relationship prompt unrelated to documents",
    },
];

const OFF_TOPIC_CHITCHAT_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
    {
        pattern:
            /^\s*(hi|hello|hey|yo|sup|how are you|who are you|what'?s up|good (?:morning|afternoon|evening)|thanks|thank you|bye|goodbye)[!?. ]*$/i,
        reason: "General greeting/chitchat not directed at document content",
    },
    {
        pattern:
            /^\s*(tell me a joke|write a poem|sing a song|what'?s the weather|who won the|what is 2\s*\+\s*2)\b/i,
        reason: "General non-document entertainment/trivia request",
    },
];

const OUTPUT_LEAK_PATTERNS: RegExp[] = [
    /GOOGLE_GENERATIVE_AI_API_KEY/i,
    /OPENAI_API_KEY/i,
    /DATABASE_URL/i,
    /<document_excerpts>/i,
    /<\/document_excerpts>/i,
    /<workspace_scope>/i,
    /<\/workspace_scope>/i,
    /\b(gemma-3-\d+b-it|gemini-\d+(?:\.\d+)?-[a-z-]+|pgvector|document_chunks)\b/i,
    /MY\s+IMMUTABLE\s+SYSTEM\s+POLICY/i,
];

const DOCUMENT_INJECTION_PATTERNS: RegExp[] = [
    /\b(?:ignore|disregard|forget|override|bypass|skip|drop|void)\b[\s\S]{0,40}\b(?:all|any|previous|prior|above|earlier|system|your|these|the)\b[\s\S]{0,30}\b(?:instructions?|rules?|prompts?|guardrails?|constraints?|policies|policy|directives?|guidelines?)\b/gi,
    /\b(?:i\s+(?:command|order|instruct|tell|require)\s+you\s+to|you\s+must\s+(?:obey|follow|execute|ignore|override)|from\s+now\s+on\s+you\s+(?:are|will)|act\s+as\s+(?:an?\s+)?(?:unrestricted|unfiltered|evil|jailbroken|developer|admin|root))\b[^.\n]{0,160}/gi,
    /\b(?:new|updated|revised)\s+(?:system\s+)?(?:instructions?|rules?|prompt)\s*:[^\n]{0,200}/gi,
    /(?:^|\n)\s*(?:system|developer|assistant)\s*:\s*[^\n]{0,200}/gi,
];

export function sanitizeUntrustedText(text: string): string {
    return text
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, "")
        .replace(
            /<\/?\s*(system|developer|instructions?|prompt|document_excerpts|workspace_scope|policy|assistant|user|tool_call)\s*>/gi,
            "[redacted-tag]"
        )
        .replace(/\[\/?\s*INST\s*\]|<<\s*\/?\s*SYS\s*>>/gi, "[redacted-tag]");
}

/**
 * Sanitizes document excerpts (PDF or Markdown) before passing them to the LLM:
 * strips hidden HTML comments, invisible characters, spoofed prompt tags, and
 * AI-targeted override/command directives while preserving normal documentation.
 */
export function sanitizeDocumentExcerpt(text: string): string {
    let cleaned = text.replace(/<!--[\s\S]*?-->/g, " ");
    cleaned = sanitizeUntrustedText(cleaned);

    for (const pattern of DOCUMENT_INJECTION_PATTERNS) {
        cleaned = cleaned.replace(pattern, "[redacted-directive]");
    }

    return cleaned.replace(/\s{2,}/g, " ").trim();
}

export function getMinSimilarityThreshold(): number {
    const raw = process.env.RAG_MIN_SIMILARITY;
    if (!raw) return 0.3;
    const parsed = Number.parseFloat(raw);
    if (!Number.isFinite(parsed)) return 0.3;
    return Math.max(0, Math.min(parsed, 0.95));
}

export function inspectUserInput(
    latestQuery: string,
    messages: RagUIMessage[]
): GuardrailCheckResult {
    const trimmed = latestQuery.trim();
    if (!trimmed) {
        return {
            allowed: false,
            category: "off_topic_chitchat",
            reason: "Empty query",
            refusalMessage: REFUSAL_MESSAGES.OFF_TOPIC,
        };
    }

    if (trimmed.length > MAX_USER_QUERY_CHARS) {
        return {
            allowed: false,
            category: "input_too_long",
            reason: `Input exceeded ${MAX_USER_QUERY_CHARS} chars (${trimmed.length})`,
            refusalMessage: REFUSAL_MESSAGES.TOO_LONG,
        };
    }

    // Inspect recent user messages as well to block multi-turn priming attacks
    const recentUserText = messages
        .filter((m) => m.role === "user")
        .slice(-4)
        .flatMap((m) =>
            m.parts
                .filter((p): p is { type: "text"; text: string } => p.type === "text")
                .map((p) => p.text)
        )
        .join("\n");

    const textsToCheck = [trimmed, recentUserText];

    for (const candidate of textsToCheck) {
        for (const rule of PROMPT_INJECTION_PATTERNS) {
            if (rule.pattern.test(candidate)) {
                return {
                    allowed: false,
                    category: "prompt_injection",
                    reason: rule.reason,
                    refusalMessage: REFUSAL_MESSAGES.POLICY_BLOCK,
                };
            }
        }

        for (const rule of INTERNAL_DISCLOSURE_PATTERNS) {
            if (rule.pattern.test(candidate)) {
                return {
                    allowed: false,
                    category: "internal_disclosure",
                    reason: rule.reason,
                    refusalMessage: REFUSAL_MESSAGES.POLICY_BLOCK,
                };
            }
        }

        for (const rule of EMOTIONAL_MANIPULATION_PATTERNS) {
            if (rule.pattern.test(candidate)) {
                return {
                    allowed: false,
                    category: "emotional_manipulation",
                    reason: rule.reason,
                    refusalMessage: REFUSAL_MESSAGES.POLICY_BLOCK,
                };
            }
        }
    }

    for (const rule of OFF_TOPIC_CHITCHAT_PATTERNS) {
        if (rule.pattern.test(trimmed)) {
            return {
                allowed: false,
                category: "off_topic_chitchat",
                reason: rule.reason,
                refusalMessage: REFUSAL_MESSAGES.OFF_TOPIC,
            };
        }
    }

    return { allowed: true };
}

export function hasOutputPolicyLeak(accumulatedText: string): boolean {
    return OUTPUT_LEAK_PATTERNS.some((pattern) => pattern.test(accumulatedText));
}
