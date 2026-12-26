"use client";

import { useState } from "react";
import { Check, ChevronDown, ChevronUp, Copy, FileText } from "lucide-react";
import type { WorkspaceTheme } from "@/app/lib/rag-types";

export function UserMessageBubble({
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
