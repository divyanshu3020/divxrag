type LogLevel = "INFO" | "WARN" | "ERROR" | "DEBUG";

export type LogScope =
    | "DB"
    | "INGEST"
    | "PDF"
    | "CHUNKER"
    | "EMBEDDING"
    | "VECTOR-STORE"
    | "RAG"
    | "CHAT"
    | "GUARDRAIL"
    | "HEALTH"
    | "DOCUMENTS";

const ANSI = {
    reset: "\x1b[0m",
    bold: "\x1b[1m",
    dim: "\x1b[2m",
    gray: "\x1b[90m",
    red: "\x1b[31m",
    brightRed: "\x1b[91m",
    green: "\x1b[32m",
    brightGreen: "\x1b[92m",
    yellow: "\x1b[33m",
    brightYellow: "\x1b[93m",
    blue: "\x1b[34m",
    brightBlue: "\x1b[94m",
    magenta: "\x1b[35m",
    brightMagenta: "\x1b[95m",
    cyan: "\x1b[36m",
    brightCyan: "\x1b[96m",
    white: "\x1b[97m",
} as const;

const isWorkersRuntime =
    typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
const useColor = !isWorkersRuntime && process.env.NO_COLOR === undefined;

function paint(code: string, text: string): string {
    return useColor ? `${code}${text}${ANSI.reset}` : text;
}

const LEVEL_STYLES: Record<LogLevel, { label: string; color: string }> = {
    INFO: { label: "INFO ", color: `${ANSI.bold}${ANSI.brightGreen}` },
    WARN: { label: "WARN ", color: `${ANSI.bold}${ANSI.brightYellow}` },
    ERROR: { label: "ERROR", color: `${ANSI.bold}${ANSI.brightRed}` },
    DEBUG: { label: "DEBUG", color: `${ANSI.gray}` },
};

const SCOPE_COLORS: Record<LogScope, string> = {
    DB: ANSI.cyan,
    HEALTH: ANSI.brightCyan,
    INGEST: ANSI.brightBlue,
    PDF: ANSI.magenta,
    CHUNKER: ANSI.brightMagenta,
    EMBEDDING: ANSI.brightYellow,
    "VECTOR-STORE": ANSI.blue,
    RAG: ANSI.brightGreen,
    CHAT: ANSI.green,
    GUARDRAIL: ANSI.red,
    DOCUMENTS: ANSI.cyan,
};

function formatTime(): string {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const ss = String(now.getSeconds()).padStart(2, "0");
    const ms = String(now.getMilliseconds()).padStart(3, "0");
    return `${hh}:${mm}:${ss}.${ms}`;
}

function formatMetaValue(key: string, value: unknown): string {
    if (value === null || value === undefined) {
        return paint(ANSI.gray, String(value));
    }

    if (key === "error") {
        return paint(ANSI.brightRed, String(value));
    }

    if ((key === "durationMs" || key === "latencyMs") && typeof value === "number") {
        const color = value > 2000 ? ANSI.yellow : ANSI.brightCyan;
        return paint(color, `${value}ms`);
    }

    if (typeof value === "boolean") {
        return paint(value ? ANSI.green : ANSI.yellow, String(value));
    }

    if (typeof value === "number") {
        return paint(ANSI.brightCyan, String(value));
    }

    if (typeof value === "string") {
        return paint(ANSI.white, value);
    }

    try {
        return paint(ANSI.gray, JSON.stringify(value));
    } catch {
        return paint(ANSI.gray, "[unserializable]");
    }
}

function formatMeta(meta?: Record<string, unknown>): string {
    if (!meta) return "";
    const entries = Object.entries(meta).filter(([, v]) => v !== undefined);
    if (entries.length === 0) return "";

    const hasComplexValue = entries.some(
        ([, v]) => typeof v === "object" && v !== null
    );

    if (entries.length <= 3 && !hasComplexValue) {
        const inline = entries
            .map(([k, v]) => `${paint(ANSI.gray, `${k}=`)}${formatMetaValue(k, v)}`)
            .join(paint(ANSI.gray, " · "));
        return `  ${paint(ANSI.gray, "|")} ${inline}`;
    }

    const lines = entries.map(
        ([k, v]) => `    ${paint(ANSI.gray, `${k}:`)} ${formatMetaValue(k, v)}`
    );
    return `\n${lines.join("\n")}`;
}

function writeLog(
    level: LogLevel,
    scope: LogScope,
    message: string,
    meta?: Record<string, unknown>
): void {
    const timePart = paint(ANSI.gray, formatTime());
    const levelCfg = LEVEL_STYLES[level];
    const levelPart = paint(levelCfg.color, levelCfg.label);
    const scopePadded = scope.padEnd(12, " ");
    const scopePart = paint(`${ANSI.bold}${SCOPE_COLORS[scope]}`, `[${scopePadded}]`);

    const msgColor =
        level === "ERROR"
            ? `${ANSI.bold}${ANSI.brightRed}`
            : level === "WARN"
              ? ANSI.yellow
              : level === "DEBUG"
                ? ANSI.gray
                : ANSI.white;

    const line = `${timePart} ${levelPart} ${scopePart} ${paint(msgColor, message)}${formatMeta(meta)}`;

    if (level === "ERROR") {
        console.error(line);
    } else if (level === "WARN") {
        console.warn(line);
    } else {
        console.log(line);
    }
}

export const logger = {
    info: (scope: LogScope, message: string, meta?: Record<string, unknown>) =>
        writeLog("INFO", scope, message, meta),
    warn: (scope: LogScope, message: string, meta?: Record<string, unknown>) =>
        writeLog("WARN", scope, message, meta),
    error: (scope: LogScope, message: string, meta?: Record<string, unknown>) =>
        writeLog("ERROR", scope, message, meta),
    debug: (scope: LogScope, message: string, meta?: Record<string, unknown>) =>
        writeLog("DEBUG", scope, message, meta),
};
