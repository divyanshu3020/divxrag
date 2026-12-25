"use client";

import { useRef, useState } from "react";
import type { WorkspaceTheme } from "@/app/lib/rag-types";

export interface IngestProgressItem {
    stage: string;
    message: string;
    timestamp: string;
    type: "progress" | "complete" | "error";
}

export interface IngestCompleteData {
    documentId: string;
    fileName: string;
    totalPages: number;
    pagesCount: number;
    chunksCount: number;
    insertedChunksCount: number;
    durationMs: number;
}

interface PdfDropzoneProps {
    onIngestComplete: (result: IngestCompleteData) => void;
    theme?: WorkspaceTheme;
}

const DROPZONE_THEME_STYLES: Record<
    WorkspaceTheme,
    {
        idle: string;
        valid: string;
        browse: string;
        sublabel: string;
        statusCard: string;
        progressBar: string;
    }
> = {
    default: {
        idle: "border-white/15 bg-white/[0.02] hover:border-white/30 hover:bg-white/[0.04]",
        valid: "border-slate-300/60 bg-white/[0.07]",
        browse: "decoration-zinc-500",
        sublabel: "text-zinc-500",
        statusCard: "bg-white/[0.03]",
        progressBar: "bg-slate-300",
    },
    doomsday: {
        idle: "border-emerald-500/30 bg-emerald-950/20 hover:border-emerald-400/60 hover:bg-emerald-950/35 hover:shadow-[0_0_24px_-10px_rgba(16,185,129,0.45)]",
        valid: "border-emerald-300/70 bg-emerald-500/15 shadow-[0_0_24px_-6px_rgba(34,197,94,0.5)]",
        browse: "text-emerald-300 decoration-emerald-400/60",
        sublabel: "text-emerald-400/65",
        statusCard: "bg-emerald-950/35 ring-1 ring-emerald-500/20",
        progressBar: "bg-gradient-to-r from-emerald-500 via-emerald-300 to-amber-300",
    },
    fantastic: {
        idle: "border-sky-400/30 bg-sky-950/20 hover:border-sky-300/65 hover:bg-sky-950/35 hover:shadow-[0_0_24px_-10px_rgba(56,189,248,0.45)]",
        valid: "border-sky-300/75 bg-sky-500/15 shadow-[0_0_24px_-6px_rgba(56,189,248,0.5)]",
        browse: "text-sky-300 decoration-amber-200/65",
        sublabel: "text-sky-300/65",
        statusCard: "bg-sky-950/35 ring-1 ring-sky-400/25",
        progressBar: "bg-gradient-to-r from-sky-400 via-cyan-200 to-amber-200",
    },
};

function validateDocumentFile(file: File): string | null {
    const lowerName = file.name.toLowerCase();
    const isPdfExt = lowerName.endsWith(".pdf");
    const isMdExt = lowerName.endsWith(".md") || lowerName.endsWith(".markdown");

    if (!isPdfExt && !isMdExt) {
        return `Rejected "${file.name}": Only PDF (.pdf) and Markdown (.md) files are allowed.`;
    }

    if (isPdfExt) {
        const isPdfMime =
            file.type === "application/pdf" ||
            file.type === "" ||
            file.type === "application/x-pdf";
        if (!isPdfMime) {
            return `Rejected "${file.name}": Invalid PDF MIME type.`;
        }
    }

    if (isMdExt) {
        const isMdMime =
            file.type === "" ||
            file.type === "text/markdown" ||
            file.type === "text/x-markdown" ||
            file.type === "text/plain" ||
            file.type === "application/octet-stream";
        if (!isMdMime) {
            return `Rejected "${file.name}": Invalid Markdown MIME type.`;
        }
    }

    if (file.size === 0) {
        return `Rejected "${file.name}": File is empty.`;
    }
    return null;
}

const STAGE_ORDER = [
    { key: "validating", label: "Checking file" },
    { key: "db_check", label: "Preparing workspace" },
    { key: "extracting", label: "Reading content" },
    { key: "chunking", label: "Organizing passages" },
    { key: "embedding", label: "Indexing content" },
    { key: "storing", label: "Saving to library" },
] as const;

export function PdfDropzone({
    onIngestComplete,
    theme = "default",
}: PdfDropzoneProps) {
    const themeStyles = DROPZONE_THEME_STYLES[theme];
    const inputRef = useRef<HTMLInputElement | null>(null);
    const [dragState, setDragState] = useState<"idle" | "valid" | "invalid">("idle");
    const [isUploading, setIsUploading] = useState(false);
    const [activeFileName, setActiveFileName] = useState<string | null>(null);
    const [currentStage, setCurrentStage] = useState<string | null>(null);
    const [logs, setLogs] = useState<IngestProgressItem[]>([]);
    const [showLogs, setShowLogs] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [lastSuccess, setLastSuccess] = useState<IngestCompleteData | null>(null);

    const uploadSinglePdf = async (file: File) => {
        setIsUploading(true);
        setActiveFileName(file.name);
        setCurrentStage("validating");
        setErrorMsg(null);
        setLastSuccess(null);
        setLogs([
            {
                stage: "validating",
                message: `Uploading "${file.name}" (${(file.size / 1024).toFixed(1)} KB)...`,
                timestamp: new Date().toISOString(),
                type: "progress",
            },
        ]);

        try {
            const formData = new FormData();
            formData.append("file", file);

            const response = await fetch("/api/ingest?stream=1", {
                method: "POST",
                headers: {
                    Accept: "application/x-ndjson",
                },
                body: formData,
            });

            if (!response.ok) {
                const errJson = (await response.json().catch(() => null)) as {
                    error?: string;
                } | null;
                throw new Error(errJson?.error ?? `Upload failed (${response.status})`);
            }

            if (!response.body) {
                throw new Error("Empty response stream from upload endpoint");
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";

            const processNdjsonLine = (rawLine: string) => {
                const trimmed = rawLine.trim();
                if (!trimmed) return;

                const event = JSON.parse(trimmed) as {
                    type: "progress" | "complete" | "error";
                    stage: string;
                    message: string;
                    detail?: IngestCompleteData;
                    timestamp: string;
                };

                setCurrentStage(event.stage);
                setLogs((prev) => [
                    ...prev,
                    {
                        stage: event.stage,
                        message: event.message,
                        timestamp: event.timestamp,
                        type: event.type,
                    },
                ]);

                if (event.type === "error") {
                    throw new Error(event.message);
                }

                if (event.type === "complete" && event.detail) {
                    setLastSuccess(event.detail);
                    onIngestComplete(event.detail);
                }
            };

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split("\n");
                buffer = lines.pop() ?? "";

                for (const line of lines) {
                    processNdjsonLine(line);
                }
            }

            if (buffer.trim()) {
                processNdjsonLine(buffer);
            }
        } catch (err) {
            const message = err instanceof Error ? err.message : "Failed to process document";
            setErrorMsg(message);
            setCurrentStage("failed");
        } finally {
            setIsUploading(false);
        }
    };

    const handleFiles = async (fileList: FileList | null) => {
        if (!fileList || fileList.length === 0 || isUploading) return;

        const files = Array.from(fileList);
        for (const file of files) {
            const validationError = validateDocumentFile(file);
            if (validationError) {
                setErrorMsg(validationError);
                return;
            }
        }

        for (const file of files) {
            await uploadSinglePdf(file);
        }
    };

    const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();

        if (isUploading) return;

        const allowedTypes = new Set([
            "",
            "application/pdf",
            "application/x-pdf",
            "text/markdown",
            "text/x-markdown",
            "text/plain",
            "application/octet-stream",
        ]);
        const items = Array.from(e.dataTransfer.items ?? []);
        const hasUnsupportedItem = items.some(
            (item) => item.kind === "file" && !allowedTypes.has(item.type)
        );

        setDragState(hasUnsupportedItem ? "invalid" : "valid");
    };

    const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setDragState("idle");
    };

    const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setDragState("idle");
        await handleFiles(e.dataTransfer.files);
    };

    const currentStageIdx = STAGE_ORDER.findIndex((s) => s.key === currentStage);
    const progressPct =
        currentStage === "done"
            ? 100
            : currentStageIdx >= 0
              ? Math.round(((currentStageIdx + 1) / STAGE_ORDER.length) * 90)
              : 0;
    const latestLog = logs[logs.length - 1];

    return (
        <div className="min-w-0 space-y-2.5">
            <div
                role="button"
                tabIndex={0}
                onClick={() => !isUploading && inputRef.current?.click()}
                onKeyDown={(e) => {
                    if ((e.key === "Enter" || e.key === " ") && !isUploading) {
                        e.preventDefault();
                        inputRef.current?.click();
                    }
                }}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={[
                    "rounded-2xl border border-dashed px-4 py-5 text-center transition-all duration-200 select-none",
                    isUploading ? "cursor-wait opacity-85" : "cursor-pointer",
                    dragState === "valid"
                        ? themeStyles.valid
                        : dragState === "invalid"
                          ? "border-rose-400/60 bg-rose-500/10"
                          : themeStyles.idle,
                ].join(" ")}
            >
                <input
                    ref={inputRef}
                    type="file"
                    accept="application/pdf,.pdf,text/markdown,text/plain,.md,.markdown"
                    multiple
                    disabled={isUploading}
                    className="hidden"
                    onChange={(e) => {
                        void handleFiles(e.target.files);
                        e.target.value = "";
                    }}
                />

                {dragState === "invalid" ? (
                    <div className="min-w-0">
                        <p className="text-xs font-medium text-rose-300">
                            Only PDF &amp; Markdown files are accepted
                        </p>
                        <p className="mt-1 text-[11px] text-rose-300/70">
                            Other file types will be rejected
                        </p>
                    </div>
                ) : isUploading ? (
                    <div className="w-full min-w-0">
                        <p className="truncate text-xs font-medium text-zinc-100">
                            Processing {activeFileName}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-300">
                            {STAGE_ORDER[Math.max(0, currentStageIdx)]?.label ?? "Working"}...
                        </p>
                    </div>
                ) : (
                    <div>
                        <p className="font-serif text-[16px] text-zinc-100">
                            Drop a file here, or{" "}
                            <span
                                className={[
                                    "italic underline underline-offset-3 transition-colors",
                                    themeStyles.browse,
                                ].join(" ")}
                            >
                                browse
                            </span>
                        </p>
                        <p
                            className={[
                                "mt-1 font-mono text-[10px] tracking-widest uppercase transition-colors",
                                themeStyles.sublabel,
                            ].join(" ")}
                        >
                            PDF &amp; Markdown (.pdf, .md)
                        </p>
                    </div>
                )}
            </div>

            {errorMsg && (
                <div className="flex items-start justify-between gap-2 rounded-xl bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200">
                    <span className="min-w-0 flex-1 break-words leading-relaxed">
                        {errorMsg}
                    </span>
                    <button
                        type="button"
                        onClick={() => setErrorMsg(null)}
                        className="shrink-0 text-[11px] text-rose-300/80 hover:text-rose-100"
                    >
                        Dismiss
                    </button>
                </div>
            )}

            {(isUploading || lastSuccess || logs.length > 0) && (
                <div
                    className={[
                        "min-w-0 rounded-xl px-3 py-2.5 text-xs",
                        themeStyles.statusCard,
                    ].join(" ")}
                >
                    <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate font-medium text-zinc-200">
                            {lastSuccess
                                ? `Added ${lastSuccess.chunksCount} passages`
                                : isUploading
                                  ? "Preparing document"
                                  : "Status"}
                        </span>

                        {lastSuccess ? (
                            <span className="shrink-0 font-mono text-[10.5px] text-emerald-300">
                                {(lastSuccess.durationMs / 1000).toFixed(1)}s
                            </span>
                        ) : (
                            <span className="shrink-0 font-mono text-[10.5px] text-slate-300">
                                {progressPct}%
                            </span>
                        )}
                    </div>

                    <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                            style={{ width: `${progressPct}%` }}
                            className={[
                                "h-full rounded-full transition-all duration-300",
                                currentStage === "failed"
                                    ? "bg-rose-400"
                                    : currentStage === "done"
                                      ? "bg-emerald-400"
                                      : themeStyles.progressBar,
                            ].join(" ")}
                        />
                    </div>

                    {latestLog && (
                        <div className="mt-2 flex items-center justify-between gap-2">
                            <p className="min-w-0 flex-1 truncate text-[11px] text-zinc-400">
                                {latestLog.message}
                            </p>
                            <button
                                type="button"
                                onClick={() => setShowLogs((prev) => !prev)}
                                className="shrink-0 text-[11px] font-medium text-zinc-400 transition-colors hover:text-zinc-200"
                            >
                                {showLogs ? "Hide log" : "Details"}
                            </button>
                        </div>
                    )}

                    {showLogs && (
                        <div className="mt-2 max-h-28 space-y-1 overflow-x-hidden overflow-y-auto rounded-lg bg-black/30 p-2 font-mono text-[10.5px]">
                            {logs.map((item, idx) => (
                                <div
                                    key={`${item.timestamp}-${idx}`}
                                    className={[
                                        "break-words leading-snug",
                                        item.type === "error"
                                            ? "text-rose-300"
                                            : item.type === "complete"
                                              ? "text-emerald-300"
                                              : "text-zinc-400",
                                    ].join(" ")}
                                >
                                    <span className="text-zinc-600">
                                        {new Date(item.timestamp).toLocaleTimeString()}
                                    </span>{" "}
                                    {item.message}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
