"use client";

import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
} from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { DoomsdayBackdrop } from "@/app/components/DoomsdayBackdrop";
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
    doomsday = false,
}: {
    sources: RagSourceCitation[];
    retrievalDurationMs?: number;
    doomsday?: boolean;
}) {
    const [open, setOpen] = useState(false);

    if (!sources || sources.length === 0) return null;

    return (
        <div className="mt-4">
            <button
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                className={[
                    "text-xs font-medium transition-colors",
                    doomsday
                        ? "text-emerald-400/80 hover:text-emerald-200"
                        : "text-zinc-400 hover:text-zinc-200",
                ].join(" ")}
            >
                {open ? "Hide" : "View"} {sources.length} referenced passage
                {sources.length === 1 ? "" : "s"}
                {typeof retrievalDurationMs === "number" ? (
                    <span
                        className={[
                            "ml-2 font-mono text-[11px]",
                            doomsday ? "text-emerald-500/70" : "text-zinc-500",
                        ].join(" ")}
                    >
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
                                className={[
                                    "min-w-0 rounded-xl p-3.5 text-xs",
                                    doomsday
                                        ? "bg-[#05110b]/85 ring-1 ring-emerald-500/20"
                                        : "bg-white/[0.03]",
                                ].join(" ")}
                            >
                                <div className="mb-2 flex items-center justify-between gap-2">
                                    <span
                                        className={[
                                            "min-w-0 truncate font-medium",
                                            doomsday ? "text-emerald-100" : "text-zinc-200",
                                        ].join(" ")}
                                    >
                                        {src.fileName}
                                        {src.pageNumber !== null ? ` · p. ${src.pageNumber}` : ""}
                                    </span>
                                    <span
                                        className={[
                                            "shrink-0 font-mono text-[10.5px]",
                                            doomsday ? "text-emerald-400" : "text-zinc-400",
                                        ].join(" ")}
                                    >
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
    doomsday = false,
}: {
    value: number;
    onChange: (next: number) => void;
    doomsday?: boolean;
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
                className={[
                    "flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs transition-colors sm:px-3",
                    doomsday
                        ? "bg-emerald-950/60 text-emerald-200 ring-1 ring-emerald-500/25 hover:bg-emerald-900/60 hover:text-white"
                        : "bg-white/[0.05] text-zinc-300 hover:bg-white/[0.09] hover:text-white",
                ].join(" ")}
            >
                <span className={doomsday ? "text-emerald-400/70" : "text-zinc-500"}>
                    Depth
                </span>
                <span className="hidden font-medium text-zinc-100 sm:inline">
                    {current.label}
                </span>
                <span
                    className={[
                        "font-mono text-[11px]",
                        doomsday ? "text-emerald-300" : "text-zinc-400",
                    ].join(" ")}
                >
                    {current.value}
                </span>
            </button>

            {open && (
                <div
                    role="listbox"
                    aria-label="Search depth"
                    className={[
                        "absolute right-0 z-30 mt-2 w-48 origin-top-right rounded-2xl p-1.5 shadow-2xl shadow-black/75 backdrop-blur-xl",
                        doomsday
                            ? "bg-[#040c08]/95 ring-1 ring-emerald-500/30"
                            : "bg-[#0e131e]/95 ring-1 ring-white/[0.08]",
                    ].join(" ")}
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
                                        ? doomsday
                                            ? "bg-emerald-500/20 text-emerald-100"
                                            : "bg-white/[0.1] text-white"
                                        : doomsday
                                          ? "text-zinc-300 hover:bg-emerald-500/10 hover:text-emerald-100"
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
                                        active
                                            ? doomsday
                                                ? "text-emerald-300"
                                                : "text-zinc-100"
                                            : "text-zinc-500",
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

let memoryDoomsdayTheme: boolean | null = null;

function subscribeDoomsdayTheme(callback: () => void) {
    window.addEventListener("storage", callback);
    window.addEventListener("divx-theme-change", callback);
    return () => {
        window.removeEventListener("storage", callback);
        window.removeEventListener("divx-theme-change", callback);
    };
}

function getDoomsdaySnapshot(): boolean {
    if (memoryDoomsdayTheme !== null) return memoryDoomsdayTheme;
    try {
        return window.localStorage.getItem("divx-theme") === "doomsday";
    } catch {
        return false;
    }
}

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
    const doomsday = useSyncExternalStore(
        subscribeDoomsdayTheme,
        getDoomsdaySnapshot,
        () => false
    );
    const [igniting, setIgniting] = useState(false);

    const messagesEndRef = useRef<HTMLDivElement | null>(null);
    const ignitionTimerRef = useRef<number | null>(null);

    useEffect(() => {
        if (doomsday) {
            document.documentElement.dataset.theme = "doomsday";
        } else {
            delete document.documentElement.dataset.theme;
        }
    }, [doomsday]);

    useEffect(() => {
        return () => {
            if (ignitionTimerRef.current !== null) {
                window.clearTimeout(ignitionTimerRef.current);
            }
        };
    }, []);

    const toggleDoomsdayMode = () => {
        const next = !doomsday;
        memoryDoomsdayTheme = next;
        try {
            window.localStorage.setItem("divx-theme", next ? "doomsday" : "default");
        } catch {
            // Storage may be blocked in restricted contexts
        }
        window.dispatchEvent(new Event("divx-theme-change"));

        if (next) {
            setIgniting(true);
            if (ignitionTimerRef.current !== null) {
                window.clearTimeout(ignitionTimerRef.current);
            }
            ignitionTimerRef.current = window.setTimeout(() => {
                setIgniting(false);
            }, 1180);
        } else {
            setIgniting(false);
        }
    };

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
        <div
            className={[
                "relative flex h-dvh w-full max-w-full overflow-hidden text-zinc-100",
                igniting ? "doom-thunder-shake" : "",
            ].join(" ")}
        >
            <DoomsdayBackdrop
                active={doomsday}
                hasMessages={messages.length > 0}
                isStreaming={isStreaming}
                igniting={igniting}
            />

            {mobileSidebarOpen && (
                <div
                    className="fixed inset-0 z-30 bg-black/65 backdrop-blur-xs lg:hidden"
                    onClick={() => setMobileSidebarOpen(false)}
                />
            )}

            {/* Sidebar */}
            <aside
                className={[
                    "fixed inset-y-0 left-0 z-40 flex w-80 max-w-[88vw] shrink-0 flex-col border-r backdrop-blur-xl transition-all duration-300 lg:static lg:translate-x-0",
                    doomsday
                        ? "border-emerald-500/20 bg-[#030906]/92 lg:bg-[#030a06]/65"
                        : "border-white/[0.06] bg-[#090c14]/95 lg:bg-black/25",
                    mobileSidebarOpen ? "translate-x-0" : "-translate-x-full",
                ].join(" ")}
            >
                <div className="flex items-baseline justify-between px-5 pt-5 pb-3">
                    <div className="min-w-0">
                        <h1 className="flex flex-wrap items-baseline gap-x-1.5 font-serif text-xl tracking-tight text-white">
                            <span className={doomsday ? "doom-studio-surge" : ""}>
                                DivX{" "}
                                <span
                                    className={[
                                        "italic transition-colors duration-500",
                                        doomsday ? "text-emerald-200/90" : "text-zinc-400",
                                    ].join(" ")}
                                >
                                    Studio
                                </span>
                            </span>
                            {doomsday && (
                                <span className="inline-flex items-baseline gap-1">
                                    <span className="doom-collab-x font-sans text-sm font-semibold text-emerald-300">
                                        ×
                                    </span>
                                    <span className="doom-collab-word font-display text-[15px] uppercase bg-gradient-to-r from-emerald-400 via-emerald-200 to-amber-200 bg-clip-text text-transparent drop-shadow-[0_0_14px_rgba(34,197,94,0.55)]">
                                        DOOMSDAY
                                    </span>
                                </span>
                            )}
                        </h1>
                        {doomsday && (
                            <div className="doom-collab-line mt-1 h-[1.5px] w-full rounded-full bg-gradient-to-r from-emerald-400/80 via-amber-200/60 to-transparent" />
                        )}
                        <p
                            className={[
                                "mt-1 text-[11px] transition-colors duration-500",
                                doomsday ? "text-emerald-300/65" : "text-zinc-500",
                            ].join(" ")}
                        >
                            {doomsday
                                ? "Private workspace · Doomsday edition"
                                : "Private document workspace"}
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => setMobileSidebarOpen(false)}
                        className={[
                            "rounded-lg px-2.5 py-1 text-xs transition-colors lg:hidden",
                            doomsday
                                ? "bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                                : "bg-white/[0.06] text-zinc-300 hover:bg-white/[0.1] hover:text-white",
                        ].join(" ")}
                    >
                        Close
                    </button>
                </div>

                <div className="min-w-0 flex-1 space-y-6 overflow-x-hidden overflow-y-auto px-5 py-3">
                    {/* Workspace Status */}
                    <div
                        className={[
                            "min-w-0 rounded-xl px-3.5 py-2.5 transition-colors",
                            doomsday
                                ? "bg-emerald-950/35 ring-1 ring-emerald-500/20"
                                : "bg-white/[0.03]",
                        ].join(" ")}
                    >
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
                                                ? doomsday
                                                    ? "bg-emerald-400 shadow-[0_0_10px_rgba(74,222,128,0.95)]"
                                                    : "bg-emerald-400"
                                                : "bg-amber-400"
                                            : "bg-rose-400"
                                    }`}
                                />
                                <span
                                    className={[
                                        "truncate text-xs",
                                        doomsday ? "text-emerald-100/90" : "text-zinc-300",
                                    ].join(" ")}
                                >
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
                                className={[
                                    "shrink-0 text-[11px] transition-colors disabled:opacity-40",
                                    doomsday
                                        ? "text-emerald-400/70 hover:text-emerald-200"
                                        : "text-zinc-500 hover:text-zinc-200",
                                ].join(" ")}
                            >
                                {healthLoading ? "..." : "Refresh"}
                            </button>
                        </div>

                        {statusExpanded && dbHealth && (
                            <div
                                className={[
                                    "mt-2.5 flex items-center justify-between border-t pt-2 font-mono text-[10.5px]",
                                    doomsday
                                        ? "border-emerald-500/20 text-emerald-300/75"
                                        : "border-white/[0.06] text-zinc-400",
                                ].join(" ")}
                            >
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
                        <p
                            className={[
                                "mb-2 text-[11px] font-medium tracking-wider uppercase",
                                doomsday ? "text-emerald-400/65" : "text-zinc-500",
                            ].join(" ")}
                        >
                            Upload
                        </p>
                        <PdfDropzone
                            onIngestComplete={handleIngestComplete}
                            doomsday={doomsday}
                        />
                    </div>

                    {/* Document List */}
                    <div className="min-w-0">
                        <div className="mb-2 flex items-center justify-between">
                            <p
                                className={[
                                    "text-[11px] font-medium tracking-wider uppercase",
                                    doomsday ? "text-emerald-400/65" : "text-zinc-500",
                                ].join(" ")}
                            >
                                Library ({documents.length})
                            </p>
                            {selectedDocIds.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setSelectedDocIds([])}
                                    className={[
                                        "text-[11px]",
                                        doomsday
                                            ? "text-emerald-300 hover:text-white"
                                            : "text-zinc-400 hover:text-white",
                                    ].join(" ")}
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
                                                    ? doomsday
                                                        ? "bg-emerald-500/18 text-emerald-100 ring-1 ring-emerald-400/35"
                                                        : "bg-white/[0.09] text-white"
                                                    : doomsday
                                                      ? "text-zinc-300 hover:bg-emerald-500/10"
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
                                                <p
                                                    className={[
                                                        "mt-0.5 font-mono text-[10.5px]",
                                                        doomsday
                                                            ? "text-emerald-400/60"
                                                            : "text-zinc-500",
                                                    ].join(" ")}
                                                >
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
            <main className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden">
                {/* Header */}
                <header
                    className={[
                        "flex shrink-0 items-center justify-between gap-2 border-b px-3.5 py-3 transition-colors sm:gap-3 sm:px-8 sm:py-3.5",
                        doomsday
                            ? "border-emerald-500/18 bg-[#020704]/45 backdrop-blur-md"
                            : "border-white/[0.06]",
                    ].join(" ")}
                >
                    <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                        <button
                            type="button"
                            onClick={() => setMobileSidebarOpen(true)}
                            className={[
                                "shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors lg:hidden",
                                doomsday
                                    ? "bg-emerald-500/15 text-emerald-100 ring-1 ring-emerald-500/25 hover:bg-emerald-500/25"
                                    : "bg-white/[0.06] text-zinc-200 hover:bg-white/[0.1]",
                            ].join(" ")}
                        >
                            Library
                        </button>
                        <div className="min-w-0">
                            <p
                                className={[
                                    "truncate text-xs",
                                    doomsday ? "text-emerald-400/75" : "text-zinc-400",
                                ].join(" ")}
                            >
                                <span className="hidden sm:inline">Scope: </span>
                                <span
                                    className={doomsday ? "text-emerald-100" : "text-zinc-200"}
                                >
                                    {scopeLabel}
                                </span>
                            </p>
                        </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
                        {/* Doomsday Reality Switch */}
                        <button
                            type="button"
                            onClick={toggleDoomsdayMode}
                            aria-pressed={doomsday}
                            className={[
                                "doom-shimmer-bg relative overflow-hidden rounded-xl px-2.5 py-1.5 text-xs font-semibold tracking-wider uppercase transition-all duration-300 active:scale-[0.97] sm:px-3.5",
                                doomsday
                                    ? "bg-gradient-to-r from-emerald-500 via-emerald-300 to-amber-200 text-black shadow-[0_0_24px_-4px_rgba(34,197,94,0.8)] hover:brightness-110"
                                    : "bg-gradient-to-r from-emerald-950/85 via-[#0b2719] to-emerald-900/75 text-emerald-200 ring-1 ring-emerald-500/35 hover:text-white hover:ring-emerald-400/75 hover:shadow-[0_0_22px_-4px_rgba(16,185,129,0.55)]",
                            ].join(" ")}
                        >
                            {doomsday ? (
                                <span className="font-cinzel tracking-[0.1em]">
                                    <span className="sm:hidden">Studio</span>
                                    <span className="hidden sm:inline">Exit Doomsday</span>
                                </span>
                            ) : (
                                <span className="font-cinzel tracking-[0.1em]">
                                    × Doomsday
                                </span>
                            )}
                        </button>

                        <DepthDropdown
                            value={topK}
                            onChange={setTopK}
                            doomsday={doomsday}
                        />

                        {messages.length > 0 && (
                            <button
                                type="button"
                                onClick={() => setMessages([])}
                                className={[
                                    "rounded-xl px-2.5 py-1.5 text-xs transition-colors sm:px-3",
                                    doomsday
                                        ? "bg-emerald-950/60 text-emerald-200 ring-1 ring-emerald-500/25 hover:bg-emerald-900/60 hover:text-white"
                                        : "bg-white/[0.05] text-zinc-300 hover:bg-white/[0.09] hover:text-white",
                                ].join(" ")}
                            >
                                <span className="sm:hidden">New</span>
                                <span className="hidden sm:inline">New chat</span>
                            </button>
                        )}
                    </div>
                </header>

                {/* Messages */}
                <div className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-5 sm:px-10 sm:py-8">
                    <div className="mx-auto max-w-2xl space-y-6 sm:space-y-8">
                        {messages.length === 0 ? (
                            <div className="py-8 sm:py-16">
                                {doomsday && (
                                    <div className="mb-3 inline-flex flex-col">
                                        <p className="flex items-center gap-1.5 font-mono text-[10.5px] tracking-[0.22em] text-emerald-300/85 uppercase">
                                            <span className="doom-studio-surge">DivX Studio</span>
                                            <span className="doom-collab-x text-emerald-400">
                                                ×
                                            </span>
                                            <span className="doom-collab-word font-display text-xs bg-gradient-to-r from-emerald-400 via-emerald-100 to-amber-200 bg-clip-text text-transparent">
                                                DOOMSDAY
                                            </span>
                                        </p>
                                        <div className="doom-collab-line mt-1 h-[1px] w-full rounded-full bg-gradient-to-r from-emerald-400/70 via-amber-200/50 to-transparent" />
                                    </div>
                                )}
                                <h2 className="font-serif text-[28px] leading-tight font-normal tracking-tight text-white sm:text-4xl">
                                    Ask anything about{" "}
                                    <span
                                        className={
                                            doomsday
                                                ? "doom-shimmer-bg bg-gradient-to-r from-emerald-400 via-emerald-200 to-amber-200 bg-clip-text italic text-transparent"
                                                : "italic text-zinc-400"
                                        }
                                    >
                                        your documents.
                                    </span>
                                </h2>
                                <p
                                    className={[
                                        "mt-3 max-w-lg text-sm leading-relaxed",
                                        doomsday ? "text-zinc-300/85" : "text-zinc-400",
                                    ].join(" ")}
                                >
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
                                                className={[
                                                    "rounded-full px-3.5 py-2 text-left text-xs transition-all duration-200 sm:px-4",
                                                    doomsday
                                                        ? "bg-[#05120b]/80 text-emerald-100/90 ring-1 ring-emerald-500/25 backdrop-blur-md hover:-translate-y-0.5 hover:bg-emerald-950/90 hover:text-white hover:ring-emerald-400/55 hover:shadow-[0_6px_22px_-6px_rgba(34,197,94,0.5)] active:translate-y-0"
                                                        : "bg-white/[0.04] text-zinc-300 hover:bg-white/[0.09] hover:text-white",
                                                ].join(" ")}
                                            >
                                                {prompt}
                                            </button>
                                        ))}
                                    </div>
                                ) : (
                                    <>
                                        <p
                                            className={[
                                                "mt-6 hidden text-xs lg:block",
                                                doomsday
                                                    ? "text-emerald-300/70"
                                                    : "text-zinc-500",
                                            ].join(" ")}
                                        >
                                            Upload a PDF in the sidebar to begin.
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => setMobileSidebarOpen(true)}
                                            className={[
                                                "mt-5 rounded-xl px-4 py-2 text-xs font-medium transition-colors lg:hidden",
                                                doomsday
                                                    ? "bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-400/40 hover:bg-emerald-500/30"
                                                    : "bg-white/[0.07] text-zinc-200 hover:bg-white/[0.12]",
                                            ].join(" ")}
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
                                            <div
                                                className={[
                                                    "max-w-[88%] rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed text-white sm:max-w-[82%]",
                                                    doomsday
                                                        ? "bg-gradient-to-br from-emerald-950/90 via-[#071a10]/90 to-black/90 ring-1 ring-emerald-400/25 shadow-[0_8px_28px_-12px_rgba(16,185,129,0.4)]"
                                                        : "bg-white/[0.08]",
                                                ].join(" ")}
                                            >
                                                <p className="break-words whitespace-pre-wrap">
                                                    {text}
                                                </p>
                                            </div>
                                        </div>
                                    );
                                }

                                return (
                                    <div key={message.id} className="min-w-0">
                                        <MarkdownMessage content={text} doomsday={doomsday} />

                                        {message.metadata?.sources && (
                                            <SourcesPanel
                                                sources={message.metadata.sources}
                                                retrievalDurationMs={
                                                    message.metadata.retrievalDurationMs
                                                }
                                                doomsday={doomsday}
                                            />
                                        )}
                                    </div>
                                );
                            })
                        )}

                        {status === "submitted" && (
                            <p
                                className={[
                                    "font-serif text-base italic",
                                    doomsday ? "text-emerald-300/85" : "text-zinc-400",
                                ].join(" ")}
                            >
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
                        className={[
                            "mx-auto flex max-w-2xl items-end gap-2 rounded-2xl p-2 backdrop-blur-md transition-all",
                            doomsday
                                ? "bg-[#040c08]/85 ring-1 ring-emerald-500/25 focus-within:bg-[#05120b]/90 focus-within:ring-emerald-400/55 focus-within:shadow-[0_0_32px_-8px_rgba(16,185,129,0.5)]"
                                : "bg-white/[0.045] focus-within:bg-white/[0.065]",
                        ].join(" ")}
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
                                className={[
                                    "h-9 shrink-0 rounded-xl px-4 text-xs font-semibold transition-all active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-30",
                                    doomsday
                                        ? "doom-shimmer-bg bg-gradient-to-r from-emerald-400 via-emerald-300 to-amber-200 text-black shadow-[0_0_18px_-4px_rgba(52,211,153,0.65)] hover:brightness-110"
                                        : "bg-zinc-100 text-zinc-950 hover:bg-white",
                                ].join(" ")}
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
