"use client";

import { useState } from "react";
import { WORKSPACE_THEME_STYLES } from "@/app/components/workspace-themes";
import type { RagSourceCitation, WorkspaceTheme } from "@/app/lib/rag-types";

export function SourcesPanel({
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
