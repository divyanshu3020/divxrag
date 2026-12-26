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
import { Check, ChevronDown, ChevronUp, Copy, FileText } from "lucide-react";
import { DoomsdayBackdrop } from "@/app/components/DoomsdayBackdrop";
import {
    FantasticBackdrop,
    FourEmblemIcon,
} from "@/app/components/FantasticBackdrop";
import { MarkdownMessage } from "@/app/components/MarkdownMessage";
import { PdfDropzone, type IngestCompleteData } from "@/app/components/PdfDropzone";
import { SpoilerSparkles } from "@/app/components/SpoilerSparkles";
import { MAX_USER_QUERY_CHARS } from "@/app/lib/guardrails";
import type {
    RagSourceCitation,
    RagUIMessage,
    WorkspaceTheme,
} from "@/app/lib/rag-types";

const WORKSPACE_THEME_STYLES: Record<
    WorkspaceTheme,
    {
        sidebar: string;
        closeBtn: string;
        statusCard: string;
        statusDotGlow: string;
        statusText: string;
        refreshBtn: string;
        statusDivider: string;
        sectionLabel: string;
        allBtn: string;
        docSelected: string;
        docIdle: string;
        docMeta: string;
        header: string;
        mobileLibBtn: string;
        scopeMuted: string;
        scopeValue: string;
        depthTrigger: string;
        depthLabelMuted: string;
        depthNumber: string;
        depthMenu: string;
        depthOptionActive: string;
        depthOptionIdle: string;
        newChatBtn: string;
        heroLead: string;
        heroAccent: string;
        starterChip: string;
        emptyHint: string;
        mobileUploadBtn: string;
        userBubble: string;
        sourcesToggle: string;
        sourcesTime: string;
        sourceCard: string;
        sourceTitle: string;
        sourceMatch: string;
        thinking: string;
        composer: string;
        sendBtn: string;
    }
> = {
    default: {
        sidebar: "border-white/[0.06] bg-[#090c14]/95 lg:bg-black/25",
        closeBtn: "bg-white/[0.06] text-zinc-300 hover:bg-white/[0.1] hover:text-white",
        statusCard: "bg-white/[0.03]",
        statusDotGlow: "",
        statusText: "text-zinc-300",
        refreshBtn: "text-zinc-500 hover:text-zinc-200",
        statusDivider: "border-white/[0.06] text-zinc-400",
        sectionLabel: "text-zinc-500",
        allBtn: "text-zinc-400 hover:text-white",
        docSelected: "bg-white/[0.09] text-white",
        docIdle: "text-zinc-300 hover:bg-white/[0.04]",
        docMeta: "text-zinc-500",
        header: "border-white/[0.06]",
        mobileLibBtn: "bg-white/[0.06] text-zinc-200 hover:bg-white/[0.1]",
        scopeMuted: "text-zinc-400",
        scopeValue: "text-zinc-200",
        depthTrigger: "bg-white/[0.05] text-zinc-300 hover:bg-white/[0.09] hover:text-white",
        depthLabelMuted: "text-zinc-500",
        depthNumber: "text-zinc-400",
        depthMenu: "bg-[#0e131e]/95 ring-1 ring-white/[0.08]",
        depthOptionActive: "bg-white/[0.1] text-white",
        depthOptionIdle: "text-zinc-300 hover:bg-white/[0.05] hover:text-white",
        newChatBtn: "bg-white/[0.05] text-zinc-300 hover:bg-white/[0.09] hover:text-white",
        heroLead: "text-zinc-400",
        heroAccent: "italic text-zinc-400",
        starterChip: "bg-white/[0.04] text-zinc-300 hover:bg-white/[0.09] hover:text-white",
        emptyHint: "text-zinc-500",
        mobileUploadBtn: "bg-white/[0.07] text-zinc-200 hover:bg-white/[0.12]",
        userBubble: "bg-white/[0.08] ring-1 ring-white/[0.08]",
        sourcesToggle: "text-zinc-400 hover:text-zinc-200",
        sourcesTime: "text-zinc-500",
        sourceCard: "bg-white/[0.03]",
        sourceTitle: "text-zinc-200",
        sourceMatch: "text-zinc-400",
        thinking: "text-zinc-400",
        composer: "bg-white/[0.045] focus-within:bg-white/[0.065]",
        sendBtn: "bg-zinc-100 text-zinc-950 hover:bg-white",
    },
    doomsday: {
        sidebar: "border-emerald-500/20 bg-[#030906]/92 lg:bg-[#030a06]/65",
        closeBtn: "bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25",
        statusCard: "bg-emerald-950/35 ring-1 ring-emerald-500/20",
        statusDotGlow: "shadow-[0_0_10px_rgba(74,222,128,0.95)]",
        statusText: "text-emerald-100/90",
        refreshBtn: "text-emerald-400/70 hover:text-emerald-200",
        statusDivider: "border-emerald-500/20 text-emerald-300/75",
        sectionLabel: "text-emerald-400/65",
        allBtn: "text-emerald-300 hover:text-white",
        docSelected: "bg-emerald-500/18 text-emerald-100 ring-1 ring-emerald-400/35",
        docIdle: "text-zinc-300 hover:bg-emerald-500/10",
        docMeta: "text-emerald-400/60",
        header: "border-emerald-500/18 bg-[#020704]/45 backdrop-blur-md",
        mobileLibBtn: "bg-emerald-500/15 text-emerald-100 ring-1 ring-emerald-500/25 hover:bg-emerald-500/25",
        scopeMuted: "text-emerald-400/75",
        scopeValue: "text-emerald-100",
        depthTrigger: "bg-emerald-950/60 text-emerald-200 ring-1 ring-emerald-500/25 hover:bg-emerald-900/60 hover:text-white",
        depthLabelMuted: "text-emerald-400/70",
        depthNumber: "text-emerald-300",
        depthMenu: "bg-[#040c08]/95 ring-1 ring-emerald-500/30",
        depthOptionActive: "bg-emerald-500/20 text-emerald-100",
        depthOptionIdle: "text-zinc-300 hover:bg-emerald-500/10 hover:text-emerald-100",
        newChatBtn: "bg-emerald-950/60 text-emerald-200 ring-1 ring-emerald-500/25 hover:bg-emerald-900/60 hover:text-white",
        heroLead: "text-zinc-300/85",
        heroAccent: "doom-shimmer-bg bg-gradient-to-r from-emerald-400 via-emerald-200 to-amber-200 bg-clip-text italic text-transparent",
        starterChip: "bg-[#05120b]/80 text-emerald-100/90 ring-1 ring-emerald-500/25 backdrop-blur-md hover:-translate-y-0.5 hover:bg-emerald-950/90 hover:text-white hover:ring-emerald-400/55 hover:shadow-[0_6px_22px_-6px_rgba(34,197,94,0.5)] active:translate-y-0",
        emptyHint: "text-emerald-300/70",
        mobileUploadBtn: "bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-400/40 hover:bg-emerald-500/30",
        userBubble: "bg-[#061810]/85 ring-1 ring-emerald-400/25 shadow-[0_8px_24px_-12px_rgba(16,185,129,0.3)]",
        sourcesToggle: "text-emerald-400/80 hover:text-emerald-200",
        sourcesTime: "text-emerald-500/70",
        sourceCard: "bg-[#05110b]/85 ring-1 ring-emerald-500/20",
        sourceTitle: "text-emerald-100",
        sourceMatch: "text-emerald-400",
        thinking: "text-emerald-300/85",
        composer: "bg-[#040c08]/85 ring-1 ring-emerald-500/25 focus-within:bg-[#05120b]/90 focus-within:ring-emerald-400/55 focus-within:shadow-[0_0_32px_-8px_rgba(16,185,129,0.5)]",
        sendBtn: "doom-shimmer-bg bg-gradient-to-r from-emerald-400 via-emerald-300 to-amber-200 text-black shadow-[0_0_18px_-4px_rgba(52,211,153,0.65)] hover:brightness-110",
    },
    fantastic: {
        sidebar: "border-sky-400/20 bg-[#030916]/92 lg:bg-[#040b19]/65",
        closeBtn: "bg-sky-400/15 text-sky-100 hover:bg-sky-400/25",
        statusCard: "bg-sky-950/35 ring-1 ring-sky-400/20",
        statusDotGlow: "shadow-[0_0_10px_rgba(56,189,248,0.95)]",
        statusText: "text-sky-100/90",
        refreshBtn: "text-sky-300/70 hover:text-sky-100",
        statusDivider: "border-sky-400/20 text-sky-200/75",
        sectionLabel: "text-sky-300/65",
        allBtn: "text-sky-300 hover:text-white",
        docSelected: "bg-sky-500/18 text-sky-50 ring-1 ring-sky-400/40",
        docIdle: "text-zinc-300 hover:bg-sky-500/10",
        docMeta: "text-sky-300/65",
        header: "border-sky-400/18 bg-[#020712]/45 backdrop-blur-md",
        mobileLibBtn: "bg-sky-400/15 text-sky-100 ring-1 ring-sky-400/25 hover:bg-sky-400/25",
        scopeMuted: "text-sky-300/75",
        scopeValue: "text-sky-50",
        depthTrigger: "bg-sky-950/60 text-sky-100 ring-1 ring-sky-400/25 hover:bg-sky-900/60 hover:text-white",
        depthLabelMuted: "text-sky-300/70",
        depthNumber: "text-amber-200",
        depthMenu: "bg-[#040b1a]/95 ring-1 ring-sky-400/30",
        depthOptionActive: "bg-sky-500/20 text-sky-50",
        depthOptionIdle: "text-zinc-300 hover:bg-sky-500/10 hover:text-sky-100",
        newChatBtn: "bg-sky-950/60 text-sky-100 ring-1 ring-sky-400/25 hover:bg-sky-900/60 hover:text-white",
        heroLead: "text-zinc-200/85",
        heroAccent: "doom-shimmer-bg bg-gradient-to-r from-sky-300 via-cyan-100 to-amber-200 bg-clip-text italic text-transparent",
        starterChip: "bg-[#051024]/80 text-sky-100/90 ring-1 ring-sky-400/25 backdrop-blur-md hover:-translate-y-0.5 hover:bg-sky-950/90 hover:text-white hover:ring-sky-300/60 hover:shadow-[0_6px_22px_-6px_rgba(56,189,248,0.5)] active:translate-y-0",
        emptyHint: "text-sky-200/75",
        mobileUploadBtn: "bg-sky-500/20 text-sky-100 ring-1 ring-sky-300/40 hover:bg-sky-500/30",
        userBubble: "bg-[#071833]/85 ring-1 ring-sky-400/30 shadow-[0_8px_24px_-12px_rgba(56,189,248,0.35)]",
        sourcesToggle: "text-sky-300/85 hover:text-sky-100",
        sourcesTime: "text-sky-400/70",
        sourceCard: "bg-[#040d1e]/85 ring-1 ring-sky-400/20",
        sourceTitle: "text-sky-100",
        sourceMatch: "text-amber-200",
        thinking: "text-sky-200/85",
        composer: "bg-[#040b19]/85 ring-1 ring-sky-400/25 focus-within:bg-[#061126]/90 focus-within:ring-sky-300/60 focus-within:shadow-[0_0_32px_-8px_rgba(56,189,248,0.5)]",
        sendBtn: "doom-shimmer-bg bg-gradient-to-r from-sky-300 via-cyan-100 to-amber-200 text-slate-950 shadow-[0_0_18px_-4px_rgba(56,189,248,0.65)] hover:brightness-110",
    },
};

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
    theme = "default",
}: {
    sources: RagSourceCitation[];
    retrievalDurationMs?: number;
    theme?: WorkspaceTheme;
}) {
    const [open, setOpen] = useState(false);
    const styles = WORKSPACE_THEME_STYLES[theme];

    if (!sources || sources.length === 0) return null;

    return (
        <div className="mt-4">
            <button
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                className={["text-xs font-medium transition-colors", styles.sourcesToggle].join(" ")}
            >
                {open ? "Hide" : "View"} {sources.length} referenced passage
                {sources.length === 1 ? "" : "s"}
                {typeof retrievalDurationMs === "number" ? (
                    <span className={["ml-2 font-mono text-[11px]", styles.sourcesTime].join(" ")}>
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
                                className={["min-w-0 rounded-xl p-3.5 text-xs", styles.sourceCard].join(" ")}
                            >
                                <div className="mb-2 flex items-center justify-between gap-2">
                                    <span
                                        className={["min-w-0 truncate font-medium", styles.sourceTitle].join(" ")}
                                    >
                                        {src.fileName}
                                        {src.pageNumber !== null
                                            ? ` · p. ${src.pageNumber}`
                                            : src.sectionTitle
                                              ? ` · § ${src.sectionTitle}`
                                              : ""}
                                    </span>
                                    <span
                                        className={["shrink-0 font-mono text-[10.5px]", styles.sourceMatch].join(" ")}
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

function UserMessageBubble({
    text,
    bubbleClass,
    theme = "default",
}: {
    text: string;
    bubbleClass: string;
    theme?: WorkspaceTheme;
}) {
    const [expanded, setExpanded] = useState(false);
    const [copied, setCopied] = useState(false);
    const lineCount = text.split("\n").length;
    const isLong = text.length > 280 || lineCount > 5;

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1600);
        } catch {
            // Clipboard may be unavailable in restricted contexts
        }
    };

    const accentPill =
        theme === "doomsday"
            ? "bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-400/25 hover:bg-emerald-500/25"
            : theme === "fantastic"
              ? "bg-sky-500/15 text-sky-200 ring-1 ring-sky-400/25 hover:bg-sky-500/25"
              : "bg-white/[0.08] text-zinc-200 ring-1 ring-white/[0.12] hover:bg-white/[0.14]";

    const metaLabel =
        text.length >= 1000
            ? `${lineCount} lines · ${(text.length / 1000).toFixed(1)}k chars`
            : `${lineCount} lines · ${text.length} chars`;

    return (
        <div className="group flex flex-col items-end gap-1.5">
            <div
                className={[
                    "max-w-[88%] rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed text-white sm:max-w-[82%]",
                    bubbleClass,
                ].join(" ")}
            >
                <div
                    style={
                        isLong && !expanded
                            ? {
                                  WebkitMaskImage:
                                      "linear-gradient(to bottom, #000 48%, transparent 100%)",
                                  maskImage:
                                      "linear-gradient(to bottom, #000 48%, transparent 100%)",
                              }
                            : undefined
                    }
                    className={
                        isLong && !expanded
                            ? "max-h-24 overflow-hidden"
                            : isLong && expanded
                              ? "max-h-[55vh] overflow-y-auto pr-1"
                              : ""
                    }
                >
                    <p className="break-words whitespace-pre-wrap">{text}</p>
                </div>

                {isLong && (
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-2">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] text-zinc-400">
                            <FileText className="h-3 w-3 opacity-75" />
                            {metaLabel}
                        </span>

                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => void handleCopy()}
                                className={[
                                    "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                                    accentPill,
                                ].join(" ")}
                            >
                                {copied ? (
                                    <>
                                        <Check className="h-3 w-3 text-emerald-300" />
                                        Copied
                                    </>
                                ) : (
                                    <>
                                        <Copy className="h-3 w-3" />
                                        Copy
                                    </>
                                )}
                            </button>

                            <button
                                type="button"
                                onClick={() => setExpanded((prev) => !prev)}
                                className={[
                                    "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                                    accentPill,
                                ].join(" ")}
                            >
                                {expanded ? (
                                    <>
                                        <ChevronUp className="h-3 w-3" />
                                        Collapse
                                    </>
                                ) : (
                                    <>
                                        <ChevronDown className="h-3 w-3" />
                                        Expand
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {!isLong && (
                <button
                    type="button"
                    onClick={() => void handleCopy()}
                    title="Copy prompt"
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] text-zinc-500 opacity-100 transition-all hover:bg-white/[0.06] hover:text-zinc-200 sm:opacity-0 sm:group-hover:opacity-100"
                >
                    {copied ? (
                        <>
                            <Check className="h-3 w-3 text-emerald-300" />
                            Copied
                        </>
                    ) : (
                        <>
                            <Copy className="h-3 w-3" />
                            Copy
                        </>
                    )}
                </button>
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
    theme = "default",
}: {
    value: number;
    onChange: (next: number) => void;
    theme?: WorkspaceTheme;
}) {
    const [open, setOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const styles = WORKSPACE_THEME_STYLES[theme];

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
                    styles.depthTrigger,
                ].join(" ")}
            >
                <span className={styles.depthLabelMuted}>Depth</span>
                <span className="hidden font-medium text-zinc-100 sm:inline">
                    {current.label}
                </span>
                <span className={["font-mono text-[11px]", styles.depthNumber].join(" ")}>
                    {current.value}
                </span>
            </button>

            {open && (
                <div
                    role="listbox"
                    aria-label="Search depth"
                    className={[
                        "absolute right-0 z-30 mt-2 w-48 origin-top-right rounded-2xl p-1.5 shadow-2xl shadow-black/75 backdrop-blur-xl",
                        styles.depthMenu,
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
                                    active ? styles.depthOptionActive : styles.depthOptionIdle,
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
                                        active ? styles.depthNumber : "text-zinc-500",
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

let memoryTheme: WorkspaceTheme | null = null;

function isWorkspaceTheme(value: string | null): value is WorkspaceTheme {
    return value === "default" || value === "doomsday" || value === "fantastic";
}

function subscribeWorkspaceTheme(callback: () => void) {
    window.addEventListener("storage", callback);
    window.addEventListener("divx-theme-change", callback);
    return () => {
        window.removeEventListener("storage", callback);
        window.removeEventListener("divx-theme-change", callback);
    };
}

function getWorkspaceThemeSnapshot(): WorkspaceTheme {
    if (memoryTheme !== null) return memoryTheme;
    try {
        const stored = window.localStorage.getItem("divx-theme");
        return isWorkspaceTheme(stored) ? stored : "default";
    } catch {
        return "default";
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
    const [authChecked, setAuthChecked] = useState(false);
    const [isUnlocked, setIsUnlocked] = useState(false);
    const [authConfigured, setAuthConfigured] = useState(true);
    const [ownerName, setOwnerName] = useState<string | null>(null);
    const [isUnlocking, setIsUnlocking] = useState(false);
    const [authMessages, setAuthMessages] = useState<
        Array<{ id: string; role: "user" | "assistant"; text: string; spoiler?: boolean }>
    >([]);
    const theme = useSyncExternalStore<WorkspaceTheme>(
        subscribeWorkspaceTheme,
        getWorkspaceThemeSnapshot,
        () => "default"
    );
    const [ignitingTheme, setIgnitingTheme] = useState<WorkspaceTheme | null>(null);

    const messagesEndRef = useRef<HTMLDivElement | null>(null);
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const ignitionTimerRef = useRef<number | null>(null);
    const authMsgSeqRef = useRef(0);
    const docsFetchSeqRef = useRef(0);
    const deletingIdsRef = useRef<Set<string>>(new Set());

    useEffect(() => {
        if (theme === "default") {
            delete document.documentElement.dataset.theme;
        } else {
            document.documentElement.dataset.theme = theme;
        }
    }, [theme]);

    useEffect(() => {
        return () => {
            if (ignitionTimerRef.current !== null) {
                window.clearTimeout(ignitionTimerRef.current);
            }
        };
    }, []);

    const selectTheme = (target: Exclude<WorkspaceTheme, "default">) => {
        const next: WorkspaceTheme = theme === target ? "default" : target;
        memoryTheme = next;
        try {
            window.localStorage.setItem("divx-theme", next);
        } catch {
            // Storage may be blocked in restricted contexts
        }
        window.dispatchEvent(new Event("divx-theme-change"));

        if (next !== "default") {
            setIgnitingTheme(next);
            if (ignitionTimerRef.current !== null) {
                window.clearTimeout(ignitionTimerRef.current);
            }
            ignitionTimerRef.current = window.setTimeout(() => {
                setIgnitingTheme(null);
            }, 1180);
        } else {
            setIgnitingTheme(null);
        }
    };

    const styles = WORKSPACE_THEME_STYLES[theme];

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

    const refreshDocuments = useCallback(async (options?: { silent?: boolean }) => {
        const seq = ++docsFetchSeqRef.current;
        if (!options?.silent) {
            setDocsLoading(true);
        }
        try {
            const res = await fetch("/api/documents", { cache: "no-store" });
            if (seq !== docsFetchSeqRef.current) return;
            if (res.status === 401) {
                setIsUnlocked(false);
                setDocuments([]);
                return;
            }
            if (!res.ok) throw new Error("Failed to fetch documents");
            const data = (await res.json()) as { documents?: IndexedDocument[] };
            if (seq !== docsFetchSeqRef.current) return;
            const fetched = (data.documents ?? []).filter(
                (d) => !deletingIdsRef.current.has(d.id)
            );
            setDocuments(fetched);
        } catch {
            // Keep current documents on transient fetch failure
        } finally {
            if (!options?.silent && seq === docsFetchSeqRef.current) {
                setDocsLoading(false);
            }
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

        fetch("/api/auth/status", { cache: "no-store" })
            .then(
                (res) =>
                    res.json() as Promise<{
                        configured?: boolean;
                        authenticated?: boolean;
                        ownerName?: string | null;
                    }>
            )
            .then((authData) => {
                if (cancelled) return;
                const authed = Boolean(authData.authenticated);
                setAuthConfigured(authData.configured ?? true);
                setIsUnlocked(authed);
                setOwnerName(authData.ownerName ?? null);
                setAuthChecked(true);

                if (authed) {
                    return fetch("/api/documents", { cache: "no-store" })
                        .then((res) => {
                            if (!res.ok) throw new Error("Failed to fetch documents");
                            return res.json() as Promise<{ documents?: IndexedDocument[] }>;
                        })
                        .then((data) => {
                            if (!cancelled) setDocuments(data.documents ?? []);
                        })
                        .catch(() => {
                            if (!cancelled) setDocuments([]);
                        });
                }
                setDocuments([]);
            })
            .catch(() => {
                if (!cancelled) {
                    setIsUnlocked(false);
                    setAuthChecked(true);
                    setDocuments([]);
                }
            })
            .finally(() => {
                if (!cancelled) setDocsLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.style.height = "auto";
        el.style.height = `${Math.min(el.scrollHeight, 192)}px`;
    }, [input]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, authMessages, status]);

    const handleLockWorkspace = async () => {
        try {
            await fetch("/api/auth/lock", { method: "POST" });
        } catch {
            // Proceed with local lock state even if request fails
        }
        setIsUnlocked(false);
        setDocuments([]);
        setSelectedDocIds([]);
        setMessages([]);
        setAuthMessages([]);
        setInput("");
    };

    const submitUnlockAttempt = async (passphrase: string) => {
        const trimmed = passphrase.trim();
        if (!trimmed || isUnlocking) return;

        const maskedLength = Math.min(18, Math.max(8, trimmed.length));
        const userMsgId = `auth-u-${++authMsgSeqRef.current}`;
        setAuthMessages((prev) => [
            ...prev,
            {
                id: userMsgId,
                role: "user",
                text: "•".repeat(maskedLength),
                spoiler: true,
            },
        ]);
        setInput("");
        setIsUnlocking(true);

        try {
            if (!window.crypto?.subtle) {
                throw new Error("Secure Web Crypto API is unavailable in this context.");
            }

            const challengeRes = await fetch("/api/auth/challenge", { cache: "no-store" });
            const challenge = (await challengeRes.json().catch(() => null)) as {
                nonce?: string;
                exp?: number;
                sig?: string;
                error?: string;
            } | null;

            if (
                !challengeRes.ok ||
                !challenge?.nonce ||
                typeof challenge.exp !== "number" ||
                !challenge.sig
            ) {
                throw new Error(challenge?.error ?? "Unable to start unlock challenge.");
            }

            const enc = new TextEncoder();
            const pwDigest = await window.crypto.subtle.digest("SHA-256", enc.encode(trimmed));
            const proofKey = await window.crypto.subtle.importKey(
                "raw",
                pwDigest,
                { name: "HMAC", hash: "SHA-256" },
                false,
                ["sign"]
            );
            const proofSig = new Uint8Array(
                await window.crypto.subtle.sign("HMAC", proofKey, enc.encode(challenge.nonce))
            );
            let proofBinary = "";
            for (let i = 0; i < proofSig.length; i++) {
                proofBinary += String.fromCharCode(proofSig[i]);
            }
            const proof = btoa(proofBinary)
                .replace(/\+/g, "-")
                .replace(/\//g, "_")
                .replace(/=+$/, "");

            const res = await fetch("/api/auth/unlock", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    nonce: challenge.nonce,
                    exp: challenge.exp,
                    sig: challenge.sig,
                    proof,
                }),
            });
            const data = (await res.json().catch(() => null)) as {
                authenticated?: boolean;
                ownerName?: string | null;
                error?: string;
            } | null;

            if (res.ok && data?.authenticated) {
                const name = data.ownerName ?? null;
                setOwnerName(name);
                setIsUnlocked(true);
                setAuthMessages((prev) => [
                    ...prev,
                    {
                        id: `auth-a-${++authMsgSeqRef.current}`,
                        role: "assistant",
                        text: name
                            ? `Unlocked. Welcome back, ${name}. Your documents are now visible.`
                            : "Unlocked. Your documents are now visible.",
                    },
                ]);
                await refreshDocuments();
            } else {
                setAuthMessages((prev) => [
                    ...prev,
                    {
                        id: `auth-a-${++authMsgSeqRef.current}`,
                        role: "assistant",
                        text: data?.error ?? "Incorrect passphrase. Workspace remains locked.",
                    },
                ]);
            }
        } catch {
            setAuthMessages((prev) => [
                ...prev,
                {
                    id: `auth-a-${++authMsgSeqRef.current}`,
                    role: "assistant",
                    text: "Unable to verify passphrase right now. Please try again.",
                },
            ]);
        } finally {
            setIsUnlocking(false);
        }
    };

    const handleIngestComplete = useCallback(
        (result: IngestCompleteData) => {
            docsFetchSeqRef.current++;
            setDocuments((prev) => {
                const nextDoc: IndexedDocument = {
                    id: result.documentId,
                    fileName: result.fileName,
                    totalPages: result.totalPages,
                    chunksCount: result.chunksCount,
                    createdAt: new Date().toISOString(),
                };
                const filtered = prev.filter((d) => d.id !== result.documentId);
                return [nextDoc, ...filtered];
            });
            setDocsLoading(false);
            setDbHealth((prev) =>
                prev
                    ? {
                          ...prev,
                          documentsCount: prev.documentsCount + 1,
                          chunksCount: prev.chunksCount + result.chunksCount,
                      }
                    : prev
            );
            void refreshDocuments({ silent: true });
            void refreshHealth();
        },
        [refreshDocuments, refreshHealth]
    );

    const handleDeleteDocument = async (id: string) => {
        if (deletingIdsRef.current.has(id)) return;
        deletingIdsRef.current.add(id);
        docsFetchSeqRef.current++;

        const targetDoc = documents.find((d) => d.id === id);
        setSelectedDocIds((prev) => prev.filter((docId) => docId !== id));
        setDocuments((prev) => prev.filter((doc) => doc.id !== id));
        if (targetDoc) {
            setDbHealth((prev) =>
                prev
                    ? {
                          ...prev,
                          documentsCount: Math.max(0, prev.documentsCount - 1),
                          chunksCount: Math.max(0, prev.chunksCount - targetDoc.chunksCount),
                      }
                    : prev
            );
        }

        try {
            const res = await fetch(`/api/documents?id=${encodeURIComponent(id)}`, {
                method: "DELETE",
            });
            if (res.status === 401) {
                setIsUnlocked(false);
                setDocuments([]);
                return;
            }
            if (!res.ok && res.status !== 404 && targetDoc) {
                // Restore only on real server/network failure
                setDocuments((prev) =>
                    prev.some((d) => d.id === id) ? prev : [targetDoc, ...prev]
                );
                return;
            }
            void refreshDocuments({ silent: true });
            void refreshHealth();
        } catch {
            if (targetDoc) {
                setDocuments((prev) =>
                    prev.some((d) => d.id === id) ? prev : [targetDoc, ...prev]
                );
            }
        } finally {
            deletingIdsRef.current.delete(id);
        }
    };

    const toggleDocSelection = (id: string) => {
        setSelectedDocIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
        );
    };

    const submitQuery = async (textToSend: string) => {
        if (!isUnlocked) {
            await submitUnlockAttempt(textToSend);
            return;
        }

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

    const isCollab = theme !== "default";
    const isDoomsday = theme === "doomsday";
    const isFantastic = theme === "fantastic";

    return (
        <div
            className={[
                "relative flex h-dvh w-full max-w-full overflow-hidden text-zinc-100",
                ignitingTheme === "doomsday" ? "doom-thunder-shake" : "",
            ].join(" ")}
        >
            <DoomsdayBackdrop
                active={isDoomsday}
                hasMessages={messages.length > 0}
                isStreaming={isStreaming}
                igniting={ignitingTheme === "doomsday"}
            />

            <FantasticBackdrop
                active={isFantastic}
                hasMessages={messages.length > 0}
                isStreaming={isStreaming}
                igniting={ignitingTheme === "fantastic"}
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
                    styles.sidebar,
                    mobileSidebarOpen ? "translate-x-0" : "-translate-x-full",
                ].join(" ")}
            >
                <div className="flex items-baseline justify-between px-5 pt-5 pb-3">
                    <div className="min-w-0">
                        <h1 className="flex flex-wrap items-baseline gap-x-1.5 font-serif text-xl tracking-tight text-white">
                            <span
                                className={
                                    isDoomsday
                                        ? "doom-studio-surge"
                                        : isFantastic
                                          ? "f4-studio-surge"
                                          : ""
                                }
                            >
                                DivX{" "}
                                <span
                                    className={[
                                        "italic transition-colors duration-500",
                                        isDoomsday
                                            ? "text-emerald-200/90"
                                            : isFantastic
                                              ? "text-sky-200/90"
                                              : "text-zinc-400",
                                    ].join(" ")}
                                >
                                    Studio
                                </span>
                            </span>

                            {isDoomsday && (
                                <span
                                    key="collab-doomsday"
                                    className="inline-flex items-baseline gap-1"
                                >
                                    <span className="doom-collab-x font-sans text-sm font-semibold text-emerald-300">
                                        ×
                                    </span>
                                    <span className="doom-collab-word font-display text-[15px] uppercase bg-gradient-to-r from-emerald-400 via-emerald-200 to-amber-200 bg-clip-text text-transparent drop-shadow-[0_0_14px_rgba(34,197,94,0.55)]">
                                        DOOMSDAY
                                    </span>
                                </span>
                            )}

                            {isFantastic && (
                                <span
                                    key="collab-fantastic"
                                    className="inline-flex items-baseline gap-1"
                                >
                                    <span className="doom-collab-x font-sans text-sm font-semibold text-sky-300">
                                        ×
                                    </span>
                                    <span className="doom-collab-word font-display text-[15px] uppercase bg-gradient-to-r from-sky-300 via-cyan-100 to-amber-200 bg-clip-text text-transparent drop-shadow-[0_0_14px_rgba(56,189,248,0.55)]">
                                        FANTASTIC 4
                                    </span>
                                </span>
                            )}
                        </h1>

                        {isCollab && (
                            <div
                                key={`line-${theme}`}
                                className={[
                                    "doom-collab-line mt-1 h-[1.5px] w-full rounded-full bg-gradient-to-r to-transparent",
                                    isDoomsday
                                        ? "from-emerald-400/80 via-amber-200/60"
                                        : "from-sky-400/85 via-amber-200/60",
                                ].join(" ")}
                            />
                        )}

                        <p
                            className={[
                                "mt-1 text-[11px] transition-colors duration-500",
                                isDoomsday
                                    ? "text-emerald-300/65"
                                    : isFantastic
                                      ? "text-sky-200/70"
                                      : "text-zinc-500",
                            ].join(" ")}
                        >
                            {isDoomsday
                                ? "Private workspace · Doomsday edition"
                                : isFantastic
                                  ? "Private workspace · Fantastic edition"
                                  : "Private document workspace"}
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => setMobileSidebarOpen(false)}
                        className={[
                            "rounded-lg px-2.5 py-1 text-xs transition-colors lg:hidden",
                            styles.closeBtn,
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
                            styles.statusCard,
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
                                                ? `${isFantastic ? "bg-sky-400" : "bg-emerald-400"} ${styles.statusDotGlow}`
                                                : "bg-amber-400"
                                            : "bg-rose-400"
                                    }`}
                                />
                                <span className={["truncate text-xs", styles.statusText].join(" ")}>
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
                                    styles.refreshBtn,
                                ].join(" ")}
                            >
                                {healthLoading ? "..." : "Refresh"}
                            </button>
                        </div>

                        {statusExpanded && dbHealth && (
                            <div
                                className={[
                                    "mt-2.5 flex items-center justify-between border-t pt-2 font-mono text-[10.5px]",
                                    styles.statusDivider,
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

                    {/* PDF & Markdown Dropzone */}
                    <div className="min-w-0">
                        <p
                            className={[
                                "mb-2 text-[11px] font-medium tracking-wider uppercase",
                                styles.sectionLabel,
                            ].join(" ")}
                        >
                            Upload
                        </p>
                        {isUnlocked ? (
                            <PdfDropzone
                                onIngestComplete={handleIngestComplete}
                                theme={theme}
                            />
                        ) : (
                            <div className="relative overflow-hidden rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-6 text-center select-none">
                                <div className="opacity-20 blur-[3px]">
                                    <p className="font-serif text-[16px] text-zinc-100">
                                        Drop a file here, or browse
                                    </p>
                                    <p className="mt-1 font-mono text-[10px] tracking-widest uppercase text-zinc-500">
                                        PDF &amp; Markdown (.pdf, .md)
                                    </p>
                                </div>
                                <div className="absolute inset-0 bg-black/35" />
                                <SpoilerSparkles theme={theme} density="dense" />
                                <div className="relative z-10 mt-1 flex items-center justify-center">
                                    <span className="rounded-full bg-black/60 px-2.5 py-0.5 font-mono text-[10px] tracking-wider uppercase text-zinc-300 ring-1 ring-white/15">
                                        Locked
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Document List */}
                    <div className="min-w-0">
                        <div className="mb-2 flex items-center justify-between">
                            <p
                                className={[
                                    "text-[11px] font-medium tracking-wider uppercase",
                                    styles.sectionLabel,
                                ].join(" ")}
                            >
                                Library ({isUnlocked ? documents.length : "••"})
                            </p>
                            {isUnlocked && selectedDocIds.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setSelectedDocIds([])}
                                    className={["text-[11px]", styles.allBtn].join(" ")}
                                >
                                    All
                                </button>
                            )}
                        </div>

                        {!isUnlocked ? (
                            <div className="relative overflow-hidden rounded-xl bg-white/[0.02] p-2.5 ring-1 ring-white/[0.06] select-none">
                                <div className="space-y-2 opacity-30 blur-[3px]">
                                    {["••••••••••••.pdf", "•••••••••.md", "••••••••••••••.pdf"].map(
                                        (mask, idx) => (
                                            <div
                                                key={idx}
                                                className="rounded-lg bg-white/[0.04] px-3 py-2"
                                            >
                                                <p className="font-mono text-xs text-zinc-300">
                                                    {mask}
                                                </p>
                                                <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
                                                    •• pages · •• passages
                                                </p>
                                            </div>
                                        )
                                    )}
                                </div>
                                <div className="absolute inset-0 bg-black/35" />
                                <SpoilerSparkles theme={theme} density="dense" />
                                <div className="relative z-10 mt-2 text-center">
                                    <span className="inline-block rounded-full bg-black/65 px-2.5 py-1 font-mono text-[10px] text-zinc-300 ring-1 ring-white/15">
                                        Enter passphrase in chat to reveal
                                    </span>
                                </div>
                            </div>
                        ) : docsLoading ? (
                            <p className="py-2 text-xs text-zinc-500">Loading library...</p>
                        ) : documents.length === 0 ? (
                            <p className="py-2 text-xs leading-relaxed text-zinc-500">
                                No documents uploaded yet.
                            </p>
                        ) : (
                            <div className="space-y-1">
                                {documents.map((doc) => {
                                    const selected = selectedDocIds.includes(doc.id);
                                    const isMd =
                                        doc.fileName.toLowerCase().endsWith(".md") ||
                                        doc.fileName.toLowerCase().endsWith(".markdown");
                                    return (
                                        <div
                                            key={doc.id}
                                            className={[
                                                "group flex min-w-0 items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition-colors",
                                                selected ? styles.docSelected : styles.docIdle,
                                            ].join(" ")}
                                        >
                                            <button
                                                type="button"
                                                onClick={() => toggleDocSelection(doc.id)}
                                                className="min-w-0 flex-1 text-left"
                                                title="Focus conversation on this document"
                                            >
                                                <p className="truncate font-medium">
                                                    {selected ? "● " : ""}
                                                    {doc.fileName}
                                                </p>
                                                <p
                                                    className={[
                                                        "mt-0.5 font-mono text-[10.5px]",
                                                        styles.docMeta,
                                                    ].join(" ")}
                                                >
                                                    {isMd
                                                        ? `${doc.totalPages} section${doc.totalPages === 1 ? "" : "s"}`
                                                        : `${doc.totalPages} pages`}{" "}
                                                    · {doc.chunksCount} passages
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
                        styles.header,
                    ].join(" ")}
                >
                    <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                        <button
                            type="button"
                            onClick={() => setMobileSidebarOpen(true)}
                            className={[
                                "shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors lg:hidden",
                                styles.mobileLibBtn,
                            ].join(" ")}
                        >
                            Library
                        </button>
                        <div className="min-w-0">
                            <p className={["truncate text-xs", styles.scopeMuted].join(" ")}>
                                <span className="hidden sm:inline">Scope: </span>
                                <span className={styles.scopeValue}>{scopeLabel}</span>
                            </p>
                        </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                        {/* Doomsday Switch */}
                        <button
                            type="button"
                            onClick={() => selectTheme("doomsday")}
                            aria-pressed={isDoomsday}
                            title={
                                isDoomsday
                                    ? "Return to DivX Studio"
                                    : "Switch to Doomsday edition"
                            }
                            className={[
                                "doom-shimmer-bg relative overflow-hidden rounded-xl px-2.5 py-1.5 text-xs font-semibold tracking-wider uppercase transition-all duration-300 active:scale-[0.97] sm:px-3",
                                isDoomsday
                                    ? "bg-gradient-to-r from-emerald-500 via-emerald-300 to-amber-200 text-black shadow-[0_0_24px_-4px_rgba(34,197,94,0.8)] hover:brightness-110"
                                    : "bg-gradient-to-r from-emerald-950/85 via-[#0b2719] to-emerald-900/75 text-emerald-200 ring-1 ring-emerald-500/35 hover:text-white hover:ring-emerald-400/75 hover:shadow-[0_0_22px_-4px_rgba(16,185,129,0.55)]",
                            ].join(" ")}
                        >
                            <span className="font-cinzel tracking-[0.08em]">
                                {isDoomsday ? (
                                    <>
                                        <span className="sm:hidden">Studio</span>
                                        <span className="hidden sm:inline">Exit Doom</span>
                                    </>
                                ) : (
                                    <>
                                        <span className="sm:hidden">Doom</span>
                                        <span className="hidden sm:inline">× Doomsday</span>
                                    </>
                                )}
                            </span>
                        </button>

                        {/* Fantastic 4 Switch */}
                        <button
                            type="button"
                            onClick={() => selectTheme("fantastic")}
                            aria-pressed={isFantastic}
                            title={
                                isFantastic
                                    ? "Return to DivX Studio"
                                    : "Switch to Fantastic 4 edition"
                            }
                            className={[
                                "doom-shimmer-bg relative flex items-center gap-1.5 overflow-hidden rounded-xl px-2.5 py-1.5 text-xs font-semibold tracking-wider uppercase transition-all duration-300 active:scale-[0.97] sm:px-3",
                                isFantastic
                                    ? "bg-gradient-to-r from-sky-300 via-cyan-100 to-amber-200 text-slate-950 shadow-[0_0_24px_-4px_rgba(56,189,248,0.85)] hover:brightness-110"
                                    : "bg-gradient-to-r from-sky-950/85 via-[#0a2142] to-blue-900/75 text-sky-200 ring-1 ring-sky-400/35 hover:text-white hover:ring-sky-300/75 hover:shadow-[0_0_22px_-4px_rgba(56,189,248,0.55)]",
                            ].join(" ")}
                        >
                            <FourEmblemIcon className="h-3.5 w-3.5 shrink-0" />
                            <span className="hidden font-cinzel tracking-[0.08em] sm:inline">
                                {isFantastic ? "Exit 4" : "Fantastic"}
                            </span>
                        </button>

                        <DepthDropdown
                            value={topK}
                            onChange={setTopK}
                            theme={theme}
                        />

                        {isUnlocked && (
                            <button
                                type="button"
                                onClick={() => void handleLockWorkspace()}
                                title={ownerName ? `Lock ${ownerName}'s workspace` : "Lock workspace"}
                                className={[
                                    "rounded-xl px-2.5 py-1.5 text-xs transition-colors sm:px-3",
                                    styles.newChatBtn,
                                ].join(" ")}
                            >
                                Lock
                            </button>
                        )}

                        {isUnlocked && messages.length > 0 && (
                            <button
                                type="button"
                                onClick={() => setMessages([])}
                                className={[
                                    "rounded-xl px-2.5 py-1.5 text-xs transition-colors sm:px-3",
                                    styles.newChatBtn,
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
                        {!authChecked ? (
                            <div className="pt-8 text-xs text-zinc-500">
                                Checking workspace lock...
                            </div>
                        ) : !isUnlocked ? (
                            <div className="space-y-6">
                                <div className="pt-6 sm:pt-12">
                                    <h2 className="font-serif text-3xl font-normal tracking-tight text-white sm:text-4xl">
                                        Workspace{" "}
                                        <span className={styles.heroAccent}>locked</span>.
                                    </h2>
                                    <p
                                        className={[
                                            "mt-3 max-w-lg text-sm leading-relaxed",
                                            styles.heroLead,
                                        ].join(" ")}
                                    >
                                        {authConfigured
                                            ? "Enter your passphrase in the prompt box below to reveal your documents and unlock chat."
                                            : "Server passphrase (AUTH_PASSWORD) is not configured yet."}
                                    </p>
                                </div>

                                {authMessages.map((msg) =>
                                    msg.role === "user" ? (
                                        <div key={msg.id} className="flex justify-end">
                                            <div
                                                className={[
                                                    "relative max-w-[88%] overflow-hidden rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed text-white select-none sm:max-w-[82%]",
                                                    styles.userBubble,
                                                ].join(" ")}
                                            >
                                                <p className="font-mono tracking-widest opacity-20 blur-[2px]">
                                                    {msg.text}
                                                </p>
                                                {msg.spoiler && (
                                                    <>
                                                        <div className="absolute inset-0 bg-black/25" />
                                                        <SpoilerSparkles
                                                            theme={theme}
                                                            density="dense"
                                                        />
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    ) : (
                                        <div key={msg.id} className="text-sm text-rose-300">
                                            {msg.text}
                                        </div>
                                    )
                                )}
                            </div>
                        ) : messages.length === 0 ? (
                            <div className="py-8 sm:py-16">
                                {isCollab && (
                                    <div key={`hero-${theme}`} className="mb-3 inline-flex flex-col">
                                        <p
                                            className={[
                                                "flex items-center gap-1.5 font-mono text-[10.5px] tracking-[0.22em] uppercase",
                                                isDoomsday ? "text-emerald-300/85" : "text-sky-200/85",
                                            ].join(" ")}
                                        >
                                            <span
                                                className={
                                                    isDoomsday ? "doom-studio-surge" : "f4-studio-surge"
                                                }
                                            >
                                                DivX Studio
                                            </span>
                                            <span
                                                className={[
                                                    "doom-collab-x",
                                                    isDoomsday ? "text-emerald-400" : "text-sky-300",
                                                ].join(" ")}
                                            >
                                                ×
                                            </span>
                                            <span
                                                className={[
                                                    "doom-collab-word font-display text-xs bg-gradient-to-r bg-clip-text text-transparent",
                                                    isDoomsday
                                                        ? "from-emerald-400 via-emerald-100 to-amber-200"
                                                        : "from-sky-300 via-cyan-100 to-amber-200",
                                                ].join(" ")}
                                            >
                                                {isDoomsday ? "DOOMSDAY" : "FANTASTIC 4"}
                                            </span>
                                        </p>
                                        <div
                                            className={[
                                                "doom-collab-line mt-1 h-[1px] w-full rounded-full bg-gradient-to-r to-transparent",
                                                isDoomsday
                                                    ? "from-emerald-400/70 via-amber-200/50"
                                                    : "from-sky-400/75 via-amber-200/50",
                                            ].join(" ")}
                                        />
                                    </div>
                                )}
                                <h2 className="font-serif text-[28px] leading-tight font-normal tracking-tight text-white sm:text-4xl">
                                    Ask anything about{" "}
                                    <span className={styles.heroAccent}>
                                        your documents.
                                    </span>
                                </h2>
                                <p
                                    className={[
                                        "mt-3 max-w-lg text-sm leading-relaxed",
                                        styles.heroLead,
                                    ].join(" ")}
                                >
                                    Answers are drawn directly from passages inside your uploaded
                                    PDFs and Markdown files, complete with source references.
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
                                                    styles.starterChip,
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
                                                styles.emptyHint,
                                            ].join(" ")}
                                        >
                                            Upload a PDF or Markdown file in the sidebar to begin.
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => setMobileSidebarOpen(true)}
                                            className={[
                                                "mt-5 rounded-xl px-4 py-2 text-xs font-medium transition-colors lg:hidden",
                                                styles.mobileUploadBtn,
                                            ].join(" ")}
                                        >
                                            Open Library to upload a document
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
                                        <UserMessageBubble
                                            key={message.id}
                                            text={text}
                                            bubbleClass={styles.userBubble}
                                            theme={theme}
                                        />
                                    );
                                }

                                return (
                                    <div key={message.id} className="min-w-0">
                                        <MarkdownMessage content={text} theme={theme} />

                                        {message.metadata?.sources && (
                                            <SourcesPanel
                                                sources={message.metadata.sources}
                                                retrievalDurationMs={
                                                    message.metadata.retrievalDurationMs
                                                }
                                                theme={theme}
                                            />
                                        )}
                                    </div>
                                );
                            })
                        )}

                        {status === "submitted" && (
                            <p className={["font-serif text-base italic", styles.thinking].join(" ")}>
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
                            styles.composer,
                        ].join(" ")}
                    >
                        <textarea
                            ref={textareaRef}
                            rows={1}
                            value={input}
                            maxLength={isUnlocked ? MAX_USER_QUERY_CHARS : undefined}
                            onChange={(e) => {
                                const val = e.target.value;
                                setInput(
                                    isUnlocked && val.length > MAX_USER_QUERY_CHARS
                                        ? val.slice(0, MAX_USER_QUERY_CHARS)
                                        : val
                                );
                            }}
                            onKeyDown={(e) => {
                                if (e.key === "Enter" && !e.shiftKey) {
                                    e.preventDefault();
                                    void submitQuery(input);
                                }
                            }}
                            style={
                                !isUnlocked
                                    ? ({ WebkitTextSecurity: "disc" } as React.CSSProperties)
                                    : undefined
                            }
                            autoComplete={!isUnlocked ? "current-password" : "off"}
                            placeholder={
                                !isUnlocked
                                    ? "Enter passphrase to unlock..."
                                    : documents.length === 0
                                      ? "Upload a PDF or Markdown file first, then ask a question..."
                                      : "Ask a question..."
                            }
                            className="max-h-48 min-h-10 min-w-0 flex-1 resize-none overflow-y-auto bg-transparent px-3 py-2 text-base text-zinc-100 placeholder:text-zinc-500 focus:outline-none sm:text-sm"
                        />

                        {isUnlocked && input.length > MAX_USER_QUERY_CHARS * 0.8 && (
                            <span
                                className={[
                                    "shrink-0 font-mono text-[10.5px]",
                                    input.length >= MAX_USER_QUERY_CHARS
                                        ? "text-amber-300"
                                        : "text-zinc-400",
                                ].join(" ")}
                            >
                                {input.length.toLocaleString()}/{MAX_USER_QUERY_CHARS.toLocaleString()}
                            </span>
                        )}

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
                                disabled={!input.trim() || isUnlocking}
                                className={[
                                    "h-9 shrink-0 rounded-xl px-4 text-xs font-semibold transition-all active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-30",
                                    styles.sendBtn,
                                ].join(" ")}
                            >
                                {!isUnlocked ? (isUnlocking ? "Checking..." : "Unlock") : "Send"}
                            </button>
                        )}
                    </form>
                </div>
            </main>
        </div>
    );
}
