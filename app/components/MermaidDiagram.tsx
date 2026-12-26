"use client";

import { useEffect, useId, useState } from "react";
import type { WorkspaceTheme } from "@/app/lib/rag-types";

interface MermaidApi {
    initialize: (config: Record<string, unknown>) => void;
    parse: (text: string, parseOptions?: { suppressErrors?: boolean }) => Promise<boolean>;
    render: (id: string, text: string) => Promise<{ svg: string }>;
}

declare global {
    interface Window {
        mermaid?: MermaidApi;
    }
}

let mermaidLoader: Promise<MermaidApi> | null = null;
let lastInitializedTheme: string | null = null;

function loadMermaid(): Promise<MermaidApi> {
    if (typeof window === "undefined") {
        return Promise.reject(new Error("Browser only"));
    }
    if (window.mermaid) {
        return Promise.resolve(window.mermaid);
    }
    if (!mermaidLoader) {
        mermaidLoader = new Promise<MermaidApi>((resolve, reject) => {
            const script = document.createElement("script");
            script.src = "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js";
            script.async = true;
            script.onload = () => {
                if (window.mermaid) {
                    resolve(window.mermaid);
                } else {
                    reject(new Error("Mermaid global not found"));
                }
            };
            script.onerror = () => {
                mermaidLoader = null;
                reject(new Error("Failed to load Mermaid script"));
            };
            document.head.appendChild(script);
        });
    }
    return mermaidLoader;
}

const MERMAID_THEMES: Record<WorkspaceTheme, Record<string, string>> = {
    default: {
        primaryColor: "#1e293b",
        primaryTextColor: "#f8fafc",
        primaryBorderColor: "#475569",
        lineColor: "#94a3b8",
        secondaryColor: "#0f172a",
        tertiaryColor: "#1e293b",
        background: "transparent",
    },
    doomsday: {
        primaryColor: "#064e3b",
        primaryTextColor: "#ecfdf5",
        primaryBorderColor: "#34d399",
        lineColor: "#6ee7b7",
        secondaryColor: "#022c22",
        tertiaryColor: "#065f46",
        background: "transparent",
    },
    fantastic: {
        primaryColor: "#0c4a6e",
        primaryTextColor: "#f0f9ff",
        primaryBorderColor: "#38bdf8",
        lineColor: "#7dd3fc",
        secondaryColor: "#082f49",
        tertiaryColor: "#075985",
        background: "transparent",
    },
};

export function MermaidDiagram({
    code,
    closed = true,
    theme = "default",
    wrapClass,
    headerClass,
}: {
    code: string;
    closed?: boolean;
    theme?: WorkspaceTheme;
    wrapClass: string;
    headerClass: string;
}) {
    const rawId = useId().replace(/:/g, "");
    const [svg, setSvg] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);
    const [showCode, setShowCode] = useState(false);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!closed) return;
        let cancelled = false;
        const trimmed = code.trim();
        if (!trimmed) return;

        const renderId = `mmd-${rawId}-${Date.now()}`;
        loadMermaid()
            .then(async (mermaid) => {
                if (cancelled) return;
                if (lastInitializedTheme !== theme) {
                    mermaid.initialize({
                        startOnLoad: false,
                        securityLevel: "strict",
                        suppressErrorRendering: true,
                        theme: "base",
                        themeVariables: MERMAID_THEMES[theme],
                    });
                    lastInitializedTheme = theme;
                }

                const isValid = await mermaid
                    .parse(trimmed, { suppressErrors: true })
                    .catch(() => false);
                if (!isValid || cancelled) {
                    if (!cancelled) setFailed(true);
                    return;
                }

                const result = await mermaid.render(renderId, trimmed);
                if (!cancelled) {
                    setSvg(result.svg);
                    setFailed(false);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setFailed(true);
                }
            })
            .finally(() => {
                document.getElementById(renderId)?.remove();
                document.getElementById(`d${renderId}`)?.remove();
            });

        return () => {
            cancelled = true;
        };
    }, [code, closed, theme, rawId]);

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1600);
        } catch {
            // Clipboard may be unavailable
        }
    };

    const showingDiagram = Boolean(svg) && !showCode && !failed;

    return (
        <div className={["my-4 overflow-hidden rounded-xl", wrapClass].join(" ")}>
            <div
                className={[
                    "flex items-center justify-between px-4 py-2 text-[11px]",
                    headerClass,
                ].join(" ")}
            >
                <span className="font-mono lowercase tracking-wide">
                    mermaid{showingDiagram ? " · diagram" : !closed ? " · streaming..." : ""}
                </span>
                <div className="flex items-center gap-1.5">
                    {svg && !failed && (
                        <button
                            type="button"
                            onClick={() => setShowCode((prev) => !prev)}
                            className="rounded-md px-2 py-0.5 font-medium text-zinc-400 transition-colors hover:bg-white/[0.07] hover:text-zinc-100"
                        >
                            {showCode ? "Diagram" : "Code"}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => void handleCopy()}
                        className="rounded-md px-2 py-0.5 font-medium text-zinc-400 transition-colors hover:bg-white/[0.07] hover:text-zinc-100"
                    >
                        {copied ? "Copied" : "Copy"}
                    </button>
                </div>
            </div>

            {showingDiagram && svg ? (
                <div
                    className="overflow-x-auto p-4 [&_svg]:mx-auto [&_svg]:max-w-full [&_svg]:h-auto"
                    dangerouslySetInnerHTML={{ __html: svg }}
                />
            ) : (
                <pre className="overflow-x-auto px-4 py-3.5 font-mono text-[12.5px] leading-relaxed text-zinc-200">
                    <code>{code}</code>
                </pre>
            )}
        </div>
    );
}
