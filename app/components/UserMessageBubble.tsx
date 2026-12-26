"use client";

import { useState } from "react";
import { Check, ChevronDown, ChevronUp, Copy } from "lucide-react";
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

    const togglePill =
        theme === "doomsday"
            ? "bg-[#05160e]/90 text-emerald-200/90 ring-1 ring-emerald-400/25 hover:text-white"
            : theme === "fantastic"
              ? "bg-[#06152c]/90 text-sky-200/90 ring-1 ring-sky-400/25 hover:text-white"
              : "bg-zinc-900/90 text-zinc-300 ring-1 ring-white/15 hover:text-white";

    return (
        <div className="group flex items-start justify-end gap-2">
            {/* Invisible hover copy cue — zero extra vertical footprint */}
            <button
                type="button"
                onClick={() => void handleCopy()}
                title={copied ? "Copied" : "Copy prompt"}
                aria-label="Copy prompt"
                className={[
                    "mt-2 shrink-0 rounded-lg p-1.5 text-zinc-500 transition-all duration-150 hover:bg-white/[0.06] hover:text-zinc-200",
                    copied
                        ? "opacity-100 text-emerald-300"
                        : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
                ].join(" ")}
            >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            </button>

            <div
                className={[
                    "relative max-w-[84%] rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed text-white sm:max-w-[78%]",
                    bubbleClass,
                ].join(" ")}
            >
                <div
                    style={
                        isLong && !expanded
                            ? {
                                  WebkitMaskImage:
                                      "linear-gradient(to bottom, #000 50%, transparent 100%)",
                                  maskImage:
                                      "linear-gradient(to bottom, #000 50%, transparent 100%)",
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
                    <div className="mt-1 flex justify-end">
                        <button
                            type="button"
                            onClick={() => setExpanded((prev) => !prev)}
                            className={[
                                "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10.5px] backdrop-blur-md transition-colors",
                                togglePill,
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
                                    {lineCount} lines
                                </>
                            )}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
