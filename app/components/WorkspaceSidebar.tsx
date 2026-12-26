"use client";

import { useState } from "react";
import { PdfDropzone, type IngestCompleteData } from "@/app/components/PdfDropzone";
import { SpoilerSparkles } from "@/app/components/SpoilerSparkles";
import {
    WORKSPACE_THEME_STYLES,
    type DbHealthResponse,
    type IndexedDocument,
} from "@/app/components/workspace-themes";
import type { WorkspaceTheme } from "@/app/lib/rag-types";

interface WorkspaceSidebarProps {
    theme: WorkspaceTheme;
    mobileOpen: boolean;
    onCloseMobile: () => void;
    dbHealth: DbHealthResponse | null;
    healthLoading: boolean;
    onRefreshHealth: () => void;
    isUnlocked: boolean;
    documents: IndexedDocument[];
    docsLoading: boolean;
    selectedDocIds: string[];
    onClearSelection: () => void;
    onToggleDocSelection: (id: string) => void;
    onDeleteDocument: (id: string) => void;
    onIngestComplete: (result: IngestCompleteData) => void;
}

export function WorkspaceSidebar({
    theme,
    mobileOpen,
    onCloseMobile,
    dbHealth,
    healthLoading,
    onRefreshHealth,
    isUnlocked,
    documents,
    docsLoading,
    selectedDocIds,
    onClearSelection,
    onToggleDocSelection,
    onDeleteDocument,
    onIngestComplete,
}: WorkspaceSidebarProps) {
    const [statusExpanded, setStatusExpanded] = useState(false);
    const styles = WORKSPACE_THEME_STYLES[theme];
    const isCollab = theme !== "default";
    const isDoomsday = theme === "doomsday";
    const isFantastic = theme === "fantastic";

    return (
        <aside
            className={[
                "fixed inset-y-0 left-0 z-40 flex w-80 max-w-[88vw] shrink-0 flex-col border-r backdrop-blur-xl transition-all duration-300 lg:static lg:translate-x-0",
                styles.sidebar,
                mobileOpen ? "translate-x-0" : "-translate-x-full",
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
                    onClick={onCloseMobile}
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
                            onClick={onRefreshHealth}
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
                        <PdfDropzone onIngestComplete={onIngestComplete} theme={theme} />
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
                                onClick={onClearSelection}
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
                                            onClick={() => onToggleDocSelection(doc.id)}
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
                                            onClick={() => onDeleteDocument(doc.id)}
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
    );
}
