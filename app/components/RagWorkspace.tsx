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
import { DepthDropdown } from "@/app/components/DepthDropdown";
import { DoomsdayBackdrop } from "@/app/components/DoomsdayBackdrop";
import {
    FantasticBackdrop,
    FourEmblemIcon,
} from "@/app/components/FantasticBackdrop";
import { MarkdownMessage } from "@/app/components/MarkdownMessage";
import { loadMermaid } from "@/app/components/MermaidDiagram";
import type { IngestCompleteData } from "@/app/components/PdfDropzone";
import { SourcesPanel } from "@/app/components/SourcesPanel";
import { SpoilerSparkles } from "@/app/components/SpoilerSparkles";
import { UserMessageBubble } from "@/app/components/UserMessageBubble";
import { WorkspaceSidebar } from "@/app/components/WorkspaceSidebar";
import {
    STARTER_PROMPTS,
    WORKSPACE_THEME_STYLES,
    type DbHealthResponse,
    type IndexedDocument,
} from "@/app/components/workspace-themes";
import { MAX_USER_QUERY_CHARS } from "@/app/lib/guardrails";
import type { RagUIMessage, WorkspaceTheme } from "@/app/lib/rag-types";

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

function getMessageText(message: RagUIMessage): string {
    return message.parts
        .filter((part): part is { type: "text"; text: string } => part.type === "text")
        .map((part) => part.text)
        .join("");
}

const THINKING_WORDS = [
    "pondering",
    "simmering",
    "untangling",
    "brewing",
    "percolating",
    "chewing on it",
] as const;

const SCRAMBLE_CHARS = "abcdefghijklmnopqrstuvwxyz·•";

function ThinkingCue() {
    const [wordIdx, setWordIdx] = useState(0);
    const [display, setDisplay] = useState<string>(THINKING_WORDS[0]);

    useEffect(() => {
        const wordTimer = window.setInterval(() => {
            setWordIdx((prev) => (prev + 1) % THINKING_WORDS.length);
        }, 2200);
        return () => window.clearInterval(wordTimer);
    }, []);

    useEffect(() => {
        const target = THINKING_WORDS[wordIdx];
        let step = 0;
        const scrambleTimer = window.setInterval(() => {
            step++;
            if (step >= 7) {
                setDisplay(target);
                window.clearInterval(scrambleTimer);
                return;
            }
            const scrambled = target
                .split("")
                .map((ch, i) => {
                    if (ch === " ") return " ";
                    if (i < Math.floor((step / 7) * target.length)) return ch;
                    return SCRAMBLE_CHARS[
                        Math.floor(Math.random() * SCRAMBLE_CHARS.length)
                    ];
                })
                .join("");
            setDisplay(scrambled);
        }, 45);
        return () => window.clearInterval(scrambleTimer);
    }, [wordIdx]);

    return (
        <div className="flex items-center gap-2.5 py-1 text-zinc-400">
            <span className="inline-flex items-center gap-1" aria-hidden="true">
                <span className="h-1 w-1 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.25s]" />
                <span className="h-1 w-1 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.12s]" />
                <span className="h-1 w-1 animate-bounce rounded-full bg-zinc-400" />
            </span>
            <p className="font-mono text-xs tracking-wide text-zinc-400/90">
                {display}
            </p>
        </div>
    );
}

export function RagWorkspace() {
    const [dbHealth, setDbHealth] = useState<DbHealthResponse | null>(null);
    const [healthLoading, setHealthLoading] = useState(true);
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
        const timer = window.setTimeout(() => {
            void loadMermaid().catch(() => {});
        }, 1500);
        return () => window.clearTimeout(timer);
    }, []);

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
        if (!input) {
            el.style.height = "";
            return;
        }
        el.style.height = "auto";
        el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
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

    const scopeLabel = !isUnlocked
        ? "Locked"
        : selectedDocIds.length === 0
          ? `All documents (${documents.length})`
          : `${selectedDocIds.length} selected`;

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

            <WorkspaceSidebar
                theme={theme}
                mobileOpen={mobileSidebarOpen}
                onCloseMobile={() => setMobileSidebarOpen(false)}
                dbHealth={dbHealth}
                healthLoading={healthLoading}
                onRefreshHealth={() => void refreshHealth()}
                isUnlocked={isUnlocked}
                documents={documents}
                docsLoading={docsLoading}
                selectedDocIds={selectedDocIds}
                onClearSelection={() => setSelectedDocIds([])}
                onToggleDocSelection={toggleDocSelection}
                onDeleteDocument={(id) => void handleDeleteDocument(id)}
                onIngestComplete={handleIngestComplete}
            />

            {/* Main Chat Canvas */}
            <main className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden">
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

                        <DepthDropdown value={topK} onChange={setTopK} theme={theme} />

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
                                {isDoomsday && (
                                    <p className="mb-3 font-mono text-[10.5px] tracking-[0.26em] uppercase text-emerald-400/75">
                                        DIVX STUDIO × DOOMSDAY
                                    </p>
                                )}
                                {isFantastic && (
                                    <p className="mb-3 font-mono text-[10.5px] tracking-[0.26em] uppercase text-sky-300/80">
                                        DIVX STUDIO × FANTASTIC 4
                                    </p>
                                )}
                                <h2 className="font-serif text-3xl font-normal tracking-tight text-white sm:text-4xl">
                                    Ask anything about{" "}
                                    <span className={styles.heroAccent}>your documents</span>.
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

                        {isStreaming &&
                            (!messages.length ||
                                messages[messages.length - 1]?.role !== "assistant" ||
                                !getMessageText(messages[messages.length - 1]).trim()) && (
                                <ThinkingCue />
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
                    {isUnlocked && input.length >= MAX_USER_QUERY_CHARS * 0.85 && (
                        <div className="mx-auto mb-1.5 flex max-w-2xl justify-end px-1">
                            <span
                                className={[
                                    "rounded-full px-2 py-0.5 font-mono text-[10px] ring-1",
                                    input.length >= MAX_USER_QUERY_CHARS
                                        ? "bg-amber-500/15 text-amber-200 ring-amber-400/30"
                                        : "bg-white/[0.04] text-zinc-400 ring-white/10",
                                ].join(" ")}
                            >
                                {input.length >= MAX_USER_QUERY_CHARS
                                    ? `Limit reached (${(MAX_USER_QUERY_CHARS / 1000).toFixed(0)}k max)`
                                    : `${(input.length / 1000).toFixed(1)}k / ${(MAX_USER_QUERY_CHARS / 1000).toFixed(0)}k`}
                            </span>
                        </div>
                    )}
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
                            className="max-h-36 min-h-10 min-w-0 flex-1 resize-none overflow-y-auto bg-transparent px-3 py-2 text-base text-zinc-100 placeholder:text-zinc-500 focus:outline-none sm:text-sm"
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
