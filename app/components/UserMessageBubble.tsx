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

    const pillShell =
        theme === "doomsday"
            ? "bg-[#05160e]/90 text-emerald-200/90 ring-1 ring-emerald-400/25"
            : theme === "fantastic"
              ? "bg-[#06152c]/90 text-sky-200/90 ring-1 ring-sky-400/25"
              : "bg-zinc-900/90 text-zinc-300 ring-1 ring-white/15";

    return (
        <div className="group flex justify-end">
            <div
                className={[
                    "relative max-w-[88%] rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed text-white sm:max-w-[82%]",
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

                {/* Unified CTA cluster in one place (bottom-right) */}
                {isLong ? (
                    <div className="mt-1.5 flex justify-end">
                        <div
                            className={[
                                "inline-flex items-center divide-x divide-white/10 overflow-hidden rounded-full font-mono text-[10.5px] backdrop-blur-md",
                                pillShell,
                            ].join(" ")}
                        >
                            <button
                                type="button"
                                onClick={() => setExpanded((prev) => !prev)}
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 transition-colors hover:bg-white/[0.08] hover:text-white"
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
                            <button
                                type="button"
                                onClick={() => void handleCopy()}
                                title={copied ? "Copied" : "Copy prompt"}
                                aria-label="Copy prompt"
                                className="inline-flex items-center gap-1 px-2 py-0.5 transition-colors hover:bg-white/[0.08] hover:text-white"
                            >
                                {copied ? (
                                    <Check className="h-3 w-3 text-emerald-300" />
                                ) : (
                                    <Copy className="h-3 w-3" />
                                )}
                            </button>
                        </div>
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={() => void handleCopy()}
                        title={copied ? "Copied" : "Copy prompt"}
                        aria-label="Copy prompt"
                        className={[
                            "absolute -bottom-2.5 right-2 rounded-full p-1 backdrop-blur-md transition-all duration-150 hover:text-white",
                            pillShell,
                            copied
                                ? "opacity-100 text-emerald-300"
                                : "pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100",
                        ].join(" ")}
                    >
                        {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    </button>
                )}
            </div>
        </div>
    );
}
