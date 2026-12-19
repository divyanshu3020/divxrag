"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { MarkdownMessage } from "@/app/components/MarkdownMessage";
import { PdfDropzone } from "@/app/components/PdfDropzone";
import type { RagSourceCitation, RagUIMessage } from "@/app/lib/rag-types";

interface DbHealthResponse {
    connected: boolean;
    latencyMs: number;
    tablesReady: boolean;
    documentsCount: number;
    chunksCount: number;
    error?: string;
}

interface IndexedDocument {
    id: string;
    fileName: string;
    totalPages: number;
    chunksCount: number;
    createdAt: string | null;
}

function getMessageText(message: RagUIMessage): string {
    return message.parts
        .filter((part): part is { type: "text"; text: string } => part.type === "text")
        .map((part) => part.text)
        .join("");
}

function SourcesPanel({
    sources,
    retrievalDurationMs,
}: {
    sources: RagSourceCitation[];
    retrievalDurationMs?: number;
}) {
    const [open, setOpen] = useState(false);

    if (!sources || sources.length === 0) return null;

    return (
        <div className="mt-4">
            <button
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                className="text-xs font-medium text-zinc-400 transition-colors hover:text-zinc-200"
            >
                {open ? "Hide" : "View"} {sources.length} referenced passage
                {sources.length === 1 ? "" : "s"}
                {typeof retrievalDurationMs === "number" ? (
                    <span className="ml-2 font-mono text-[11px] text-zinc-500">
                        {retrievalDurationMs}ms
                    </span>
                ) : null}
            </button>

            {open && (
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                    {sources.map((src, idx) => {
                        const pct = Math.max(0, Math.min(100, src.similarity * 100));
                        return (
                            <div
                                key={`${src.id}-${idx}`}
                                className="min-w-0 rounded-xl bg-white/[0.03] p-3.5 text-xs"
                            >
                                <div className="mb-2 flex items-center justify-between gap-2">
                                    <span className="min-w-0 truncate font-medium text-zinc-200">
                                        {src.fileName}
                                        {src.pageNumber !== null ? ` · p. ${src.pageNumber}` : ""}
                                    </span>
                                    <span className="shrink-0 font-mono text-[10.5px] text-zinc-400">
                                        {pct.toFixed(0)}% match
                                    </span>
                                </div>
                                <p className="line-clamp-4 break-words leading-relaxed text-zinc-400">
                                    {src.excerpt}
                                </p>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

const DEPTH_OPTIONS = [
    { value: 3, label: "Focused", detail: "3 passages" },
    { value: 5, label: "Balanced", detail: "5 passages" },
    { value: 8, label: "Thorough", detail: "8 passages" },
] as const;

function DepthDropdown({
    value,
    onChange,
}: {
    value: number;
    onChange: (next: number) => void;
}) {
    const [open, setOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!open) return;

        const handlePointerDown = (e: MouseEvent) => {
            if (
                containerRef.current &&
                !containerRef.current.contains(e.target as Node)
            ) {
                setOpen(false);
            }
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") setOpen(false);
        };

        document.addEventListener("mousedown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("mousedown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [open]);

    const current = DEPTH_OPTIONS.find((opt) => opt.value === value) ?? DEPTH_OPTIONS[1];

    return (
        <div ref={containerRef} className="relative">
            <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={open}
                onClick={() => setOpen((prev) => !prev)}
                className="flex items-center gap-2 rounded-xl bg-white/[0.05] px-3 py-1.5 text-xs text-zinc-300 transition-colors hover:bg-white/[0.09] hover:text-white"
            >
                <span className="text-zinc-500">Depth</span>
                <span className="hidden font-medium text-zinc-100 sm:inline">
                    {current.label}
                </span>
                <span className="font-mono text-[11px] text-zinc-400">
                    {current.value}
                </span>
            </button>

            {open && (
                <div
                    role="listbox"
                    aria-label="Search depth"
                    className="absolute right-0 z-30 mt-2 w-48 origin-top-right rounded-2xl bg-[#0e131e]/95 p-1.5 shadow-2xl shadow-black/70 ring-1 ring-white/[0.08] backdrop-blur-xl"
                >
                    {DEPTH_OPTIONS.map((option) => {
                        const active = option.value === value;
                        return (
                            <button
                                key={option.value}
                                type="button"
                                role="option"
                                aria-selected={active}
                                onClick={() => {
                                    onChange(option.value);
                                    setOpen(false);
                                }}
                                className={[
                                    "flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-colors",
                                    active
                                        ? "bg-white/[0.1] text-white"
                                        : "text-zinc-300 hover:bg-white/[0.05] hover:text-white",
                                ].join(" ")}
                            >
                                <div>
                                    <p className="font-medium">{option.label}</p>
                                    <p className="text-[10.5px] text-zinc-500">
                                        {option.detail}
                                    </p>
                                </div>
                                <span
                                    className={[
                                        "font-mono text-[11px]",
                                        active ? "text-zinc-100" : "text-zinc-500",
                                    ].join(" ")}
                                >
                                    {option.value}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

const STARTER_PROMPTS = [
    "Summarize the main points of this document.",
    "List the key skills and experience mentioned.",
    "What projects, dates, or milestones stand out?",
];

export function RagWorkspace() {
    const [dbHealth, setDbHealth] = useState<DbHealthResponse | null>(null);
    const [healthLoading, setHealthLoading] = useState(true);
    const [statusExpanded, setStatusExpanded] = useState(false);
    const [documents, setDocuments] = useState<IndexedDocument[]>([]);
    const [docsLoading, setDocsLoading] = useState(true);
    const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
    const [topK, setTopK] = useState<number>(5);
    const [input, setInput] = useState("");
    const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

    const messagesEndRef = useRef<HTMLDivElement | null>(null);

    const transport = useMemo(
        () =>
            new DefaultChatTransport<RagUIMessage>({
                api: "/api/chat",
            }),
        []
    );

    const {
        messages,
        sendMessage,
        status,
        stop,
        error,
        setMessages,
        clearError,
    } = useChat<RagUIMessage>({
        transport,
    });

    const isStreaming = status === "submitted" || status === "streaming";

    const refreshHealth = useCallback(async () => {
        setHealthLoading(true);
        try {
            const res = await fetch("/api/health", { cache: "no-store" });
            const data = (await res.json()) as DbHealthResponse;
            setDbHealth(data);
        } catch (err) {
            setDbHealth({
                connected: false,
                latencyMs: 0,
                tablesReady: false,
                documentsCount: 0,
                chunksCount: 0,
                error: err instanceof Error ? err.message : "Status check failed",
            });
        } finally {
            setHealthLoading(false);
        }
    }, []);

    const refreshDocuments = useCallback(async () => {
        setDocsLoading(true);
        try {
            const res = await fetch("/api/documents", { cache: "no-store" });
            if (!res.ok) throw new Error("Failed to fetch documents");
            const data = (await res.json()) as { documents?: IndexedDocument[] };
            setDocuments(data.documents ?? []);
        } catch {
            setDocuments([]);
        } finally {
            setDocsLoading(false);
        }
    }, []);

    useEffect(() => {
        let cancelled = false;

        fetch("/api/health", { cache: "no-store" })
            .then((res) => res.json() as Promise<DbHealthResponse>)
            .then((data) => {
                if (!cancelled) setDbHealth(data);
            })
            .catch((err: unknown) => {
                if (!cancelled) {
                    setDbHealth({
                        connected: false,
                        latencyMs: 0,
                        tablesReady: false,
                        documentsCount: 0,
                        chunksCount: 0,
                        error: err instanceof Error ? err.message : "Status check failed",
                    });
                }
            })
            .finally(() => {
                if (!cancelled) setHealthLoading(false);
            });

        fetch("/api/documents", { cache: "no-store" })
            .then((res) => {
                if (!res.ok) throw new Error("Failed to fetch documents");
                return res.json() as Promise<{ documents?: IndexedDocument[] }>;
            })
            .then((data) => {
                if (!cancelled) setDocuments(data.documents ?? []);
            })
            .catch(() => {
                if (!cancelled) setDocuments([]);
            })
            .finally(() => {
                if (!cancelled) setDocsLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, status]);

    const handleIngestComplete = useCallback(() => {
        void refreshDocuments();
        void refreshHealth();
    }, [refreshDocuments, refreshHealth]);

    const handleDeleteDocument = async (id: string) => {
        try {
            const res = await fetch(`/api/documents?id=${encodeURIComponent(id)}`, {
                method: "DELETE",
            });
            if (res.ok) {
                setSelectedDocIds((prev) => prev.filter((docId) => docId !== id));
                await refreshDocuments();
                await refreshHealth();
            }
        } catch {
            // Keep UI responsive
        }
    };

    const toggleDocSelection = (id: string) => {
        setSelectedDocIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
        );
    };

    const submitQuery = async (textToSend: string) => {
        const trimmed = textToSend.trim();
        if (!trimmed || isStreaming) return;

        const selectedNames = documents
            .filter((doc) => selectedDocIds.includes(doc.id))
            .map((doc) => doc.fileName);

        clearError();
        setInput("");
        await sendMessage(
            { text: trimmed },
            {
                body: {
                    documentIds: selectedDocIds.length > 0 ? selectedDocIds : undefined,
                    topK,
                    scope: {
                        totalCount: documents.length,
                        selectedIds: selectedDocIds,
                        selectedNames,
                    },
                },
            }
        );
    };

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        await submitQuery(input);
    };

    const scopeLabel =
        selectedDocIds.length === 0
            ? `All documents (${documents.length})`
            : `${selectedDocIds.length} selected`;

    return (
        <div className="flex h-dvh w-full max-w-full overflow-hidden text-zinc-100">
            {mobileSidebarOpen && (
                <div
                    className="fixed inset-0 z-30 bg-black/65 backdrop-blur-xs lg:hidden"
                    onClick={() => setMobileSidebarOpen(false)}
                />
            )}

            {/* Sidebar */}
            <aside
                className={[
                    "fixed inset-y-0 left-0 z-40 flex w-80 max-w-[88vw] shrink-0 flex-col border-r border-white/[0.06] bg-[#090c14]/95 backdrop-blur-xl transition-transform duration-200 lg:static lg:translate-x-0 lg:bg-black/25",
                    mobileSidebarOpen ? "translate-x-0" : "-translate-x-full",
                ].join(" ")}
            >
                <div className="flex items-baseline justify-between px-5 pt-5 pb-3">
                    <div className="min-w-0">
                        <h1 className="font-serif text-xl tracking-tight text-white">
                            DivX <span className="italic text-zinc-400">Studio</span>
                        </h1>
                        <p className="mt-0.5 text-[11px] text-zinc-500">
                            Private document workspace
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => setMobileSidebarOpen(false)}
                        className="rounded-lg bg-white/[0.06] px-2.5 py-1 text-xs text-zinc-300 hover:bg-white/[0.1] hover:text-white lg:hidden"
                    >
                        Close
                    </button>
                </div>

                <div className="min-w-0 flex-1 space-y-6 overflow-x-hidden overflow-y-auto px-5 py-3">
                    {/* Workspace Status */}
                    <div className="min-w-0 rounded-xl bg-white/[0.03] px-3.5 py-2.5">
                        <div className="flex items-center justify-between gap-2">
                            <button
                                type="button"
                                onClick={() => setStatusExpanded((prev) => !prev)}
                                className="flex min-w-0 flex-1 items-center gap-2 text-left"
                            >
                                <span
                                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                        dbHealth?.connected
                                            ? dbHealth.tablesReady
                                                ? "bg-emerald-400"
                                                : "bg-amber-400"
                                            : "bg-rose-400"
                                    }`}
                                />
                                <span className="truncate text-xs text-zinc-300">
                                    {dbHealth
                                        ? dbHealth.connected
                                            ? `Online · ${dbHealth.chunksCount} passages`
                                            : "Offline"
                                        : "Connecting..."}
                                </span>
                            </button>

                            <button
                                type="button"
                                onClick={() => void refreshHealth()}
                                disabled={healthLoading}
                                className="shrink-0 text-[11px] text-zinc-500 transition-colors hover:text-zinc-200 disabled:opacity-40"
                            >
                                {healthLoading ? "..." : "Refresh"}
                            </button>
                        </div>

                        {statusExpanded && dbHealth && (
                            <div className="mt-2.5 flex items-center justify-between border-t border-white/[0.06] pt-2 font-mono text-[10.5px] text-zinc-400">
                                <span>{dbHealth.documentsCount} files</span>
                                <span>{dbHealth.latencyMs}ms</span>
                            </div>
                        )}

                        {dbHealth && !dbHealth.connected && dbHealth.error && (
                            <p className="mt-2 break-words text-[11px] leading-snug text-rose-300/90">
                                {dbHealth.error}
                            </p>
                        )}
                    </div>

                    {/* PDF Dropzone */}
                    <div className="min-w-0">
                        <p className="mb-2 text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
                            Upload
                        </p>
                        <PdfDropzone onIngestComplete={handleIngestComplete} />
                    </div>

                    {/* Document List */}
                    <div className="min-w-0">
                        <div className="mb-2 flex items-center justify-between">
                            <p className="text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
                                Library ({documents.length})
                            </p>
                            {selectedDocIds.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setSelectedDocIds([])}
                                    className="text-[11px] text-zinc-400 hover:text-white"
                                >
                                    All
                                </button>
                            )}
                        </div>

                        {docsLoading ? (
                            <p className="py-2 text-xs text-zinc-500">Loading library...</p>
                        ) : documents.length === 0 ? (
                            <p className="py-2 text-xs leading-relaxed text-zinc-500">
                                No PDFs uploaded yet.
                            </p>
                        ) : (
                            <div className="space-y-1">
                                {documents.map((doc) => {
                                    const selected = selectedDocIds.includes(doc.id);
                                    return (
                                        <div
                                            key={doc.id}
                                            className={[
                                                "group flex min-w-0 items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition-colors",
                                                selected
                                                    ? "bg-white/[0.09] text-white"
                                                    : "text-zinc-300 hover:bg-white/[0.04]",
                                            ].join(" ")}
                                        >
                                            <button
                                                type="button"
                                                onClick={() => toggleDocSelection(doc.id)}
                                                className="min-w-0 flex-1 text-left"
                                                title="Focus conversation on this PDF"
                                            >
                                                <p className="truncate font-medium">
                                                    {selected ? "● " : ""}
                                                    {doc.fileName}
                                                </p>
                                                <p className="mt-0.5 font-mono text-[10.5px] text-zinc-500">
                                                    {doc.totalPages} pages · {doc.chunksCount} passages
                                                </p>
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => void handleDeleteDocument(doc.id)}
                                                className="shrink-0 text-[11px] text-zinc-500 opacity-100 transition-opacity hover:text-rose-300 lg:opacity-0 lg:group-hover:opacity-100"
                                            >
                                                Remove
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </aside>

            {/* Main Chat Canvas */}
            <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
                {/* Header */}
                <header className="flex shrink-0 items-center justify-between gap-2.5 border-b border-white/[0.06] px-4 py-3 sm:gap-3 sm:px-8 sm:py-3.5">
                    <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                        <button
                            type="button"
                            onClick={() => setMobileSidebarOpen(true)}
                            className="shrink-0 rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.1] lg:hidden"
                        >
                            Library
                        </button>
                        <div className="min-w-0">
                            <p className="truncate text-xs text-zinc-400">
                                <span className="hidden sm:inline">Scope: </span>
                                <span className="text-zinc-200">{scopeLabel}</span>
                            </p>
                        </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
                        <DepthDropdown value={topK} onChange={setTopK} />

                        {messages.length > 0 && (
                            <button
                                type="button"
                                onClick={() => setMessages([])}
                                className="rounded-xl bg-white/[0.05] px-2.5 py-1.5 text-xs text-zinc-300 transition-colors hover:bg-white/[0.09] hover:text-white sm:px-3"
                            >
                                New chat
                            </button>
                        )}
                    </div>
                </header>

                {/* Messages */}
                <div className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-5 sm:px-10 sm:py-8">
                    <div className="mx-auto max-w-2xl space-y-6 sm:space-y-8">
                        {messages.length === 0 ? (
                            <div className="py-8 sm:py-16">
                                <h2 className="font-serif text-[28px] leading-tight font-normal tracking-tight text-white sm:text-4xl">
                                    Ask anything about{" "}
                                    <span className="italic text-zinc-400">your documents.</span>
                                </h2>
                                <p className="mt-3 max-w-lg text-sm leading-relaxed text-zinc-400">
                                    Answers are drawn directly from passages inside your uploaded
                                    PDFs, complete with page references.
                                </p>

                                {documents.length > 0 ? (
                                    <div className="mt-6 flex flex-wrap gap-2 sm:mt-7">
                                        {STARTER_PROMPTS.map((prompt) => (
                                            <button
                                                key={prompt}
                                                type="button"
                                                onClick={() => void submitQuery(prompt)}
                                                className="rounded-full bg-white/[0.04] px-3.5 py-2 text-left text-xs text-zinc-300 transition-colors hover:bg-white/[0.09] hover:text-white sm:px-4"
                                            >
                                                {prompt}
                                            </button>
                                        ))}
                                    </div>
                                ) : (
                                    <>
                                        <p className="mt-6 hidden text-xs text-zinc-500 lg:block">
                                            Upload a PDF in the sidebar to begin.
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => setMobileSidebarOpen(true)}
                                            className="mt-5 rounded-xl bg-white/[0.07] px-4 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.12] lg:hidden"
                                        >
                                            Open Library to upload a PDF
                                        </button>
                                    </>
                                )}
                            </div>
                        ) : (
                            messages.map((message) => {
                                const text = getMessageText(message);
                                const isUser = message.role === "user";

                                if (isUser) {
                                    return (
                                        <div key={message.id} className="flex justify-end">
                                            <div className="max-w-[88%] rounded-2xl bg-white/[0.08] px-4 py-2.5 text-[14px] leading-relaxed text-white sm:max-w-[82%]">
                                                <p className="break-words whitespace-pre-wrap">
                                                    {text}
                                                </p>
                                            </div>
                                        </div>
                                    );
                                }

                                return (
                                    <div key={message.id} className="min-w-0">
                                        <MarkdownMessage content={text} />

                                        {message.metadata?.sources && (
                                            <SourcesPanel
                                                sources={message.metadata.sources}
                                                retrievalDurationMs={
                                                    message.metadata.retrievalDurationMs
                                                }
                                            />
                                        )}
                                    </div>
                                );
                            })
                        )}

                        {status === "submitted" && (
                            <p className="font-serif text-base italic text-zinc-400">
                                Reading through your documents...
                            </p>
                        )}

                        {error && (
                            <div className="rounded-xl bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
                                {error.message || "Something went wrong while answering."}
                            </div>
                        )}

                        <div ref={messagesEndRef} />
                    </div>
                </div>

                {/* Composer */}
                <div className="shrink-0 px-3.5 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-10 sm:pb-5">
                    <form
                        onSubmit={handleFormSubmit}
                        className="mx-auto flex max-w-2xl items-end gap-2 rounded-2xl bg-white/[0.045] p-2 backdrop-blur-md transition-colors focus-within:bg-white/[0.065]"
                    >
                        <textarea
                            rows={1}
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter" && !e.shiftKey) {
                                    e.preventDefault();
                                    void submitQuery(input);
                                }
                            }}
                            placeholder={
                                documents.length === 0
                                    ? "Upload a PDF first, then ask a question..."
                                    : "Ask a question..."
                            }
                            className="max-h-36 min-h-10 min-w-0 flex-1 resize-none bg-transparent px-3 py-2 text-base text-zinc-100 placeholder:text-zinc-500 focus:outline-none sm:text-sm"
                        />

                        {isStreaming ? (
                            <button
                                type="button"
                                onClick={() => void stop()}
                                className="h-9 shrink-0 rounded-xl bg-rose-500/20 px-4 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-500/30"
                            >
                                Stop
                            </button>
                        ) : (
                            <button
                                type="submit"
                                disabled={!input.trim()}
                                className="h-9 shrink-0 rounded-xl bg-zinc-100 px-4 text-xs font-semibold text-zinc-950 transition-all hover:bg-white disabled:cursor-not-allowed disabled:opacity-30"
                            >
                                Send
                            </button>
                        )}
                    </form>
                </div>
            </main>
        </div>
    );
}
