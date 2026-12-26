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

export function loadMermaid(): Promise<MermaidApi> {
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

const MERMAID_THEMES: Record<WorkspaceTheme, Record<string, string | boolean>> = {
    default: {
        darkMode: true,
        background: "transparent",
        primaryColor: "#182235",
        primaryTextColor: "#f4f4f5",
        primaryBorderColor: "#475569",
        secondaryColor: "#111827",
        secondaryTextColor: "#e4e4e7",
        tertiaryColor: "#0f172a",
        tertiaryTextColor: "#e4e4e7",
        lineColor: "#94a3b8",
        textColor: "#f4f4f5",
        mainBkg: "#182235",
        nodeBorder: "#475569",
        clusterBkg: "rgba(15, 23, 42, 0.7)",
        clusterBorder: "#334155",
        actorBkg: "#182235",
        actorBorder: "#475569",
        actorTextColor: "#f4f4f5",
        actorLineColor: "#475569",
        signalColor: "#cbd5e1",
        signalTextColor: "#f4f4f5",
        labelBoxBkgColor: "#0f172a",
        labelBoxBorderColor: "#334155",
        labelTextColor: "#e4e4e7",
        loopTextColor: "#e4e4e7",
        noteBkgColor: "#1e293b",
        noteBorderColor: "#475569",
        noteTextColor: "#f4f4f5",
        activationBkgColor: "#1e293b",
        activationBorderColor: "#64748b",
    },
    doomsday: {
        darkMode: true,
        background: "transparent",
        primaryColor: "#0a2419",
        primaryTextColor: "#ecfdf5",
        primaryBorderColor: "#10b981",
        secondaryColor: "#071a12",
        secondaryTextColor: "#d1fae5",
        tertiaryColor: "#04120c",
        tertiaryTextColor: "#d1fae5",
        lineColor: "#34d399",
        textColor: "#ecfdf5",
        mainBkg: "#0a2419",
        nodeBorder: "#10b981",
        clusterBkg: "rgba(4, 18, 12, 0.75)",
        clusterBorder: "#065f46",
        actorBkg: "#0a2419",
        actorBorder: "#10b981",
        actorTextColor: "#ecfdf5",
        actorLineColor: "#065f46",
        signalColor: "#6ee7b7",
        signalTextColor: "#ecfdf5",
        labelBoxBkgColor: "#04120c",
        labelBoxBorderColor: "#065f46",
        labelTextColor: "#d1fae5",
        loopTextColor: "#d1fae5",
        noteBkgColor: "#092117",
        noteBorderColor: "#10b981",
        noteTextColor: "#ecfdf5",
        activationBkgColor: "#0d2e20",
        activationBorderColor: "#34d399",
    },
    fantastic: {
        darkMode: true,
        background: "transparent",
        primaryColor: "#0a2240",
        primaryTextColor: "#f0f9ff",
        primaryBorderColor: "#38bdf8",
        secondaryColor: "#071830",
        secondaryTextColor: "#e0f2fe",
        tertiaryColor: "#041022",
        tertiaryTextColor: "#e0f2fe",
        lineColor: "#38bdf8",
        textColor: "#f0f9ff",
        mainBkg: "#0a2240",
        nodeBorder: "#38bdf8",
        clusterBkg: "rgba(4, 16, 34, 0.75)",
        clusterBorder: "#075985",
        actorBkg: "#0a2240",
        actorBorder: "#38bdf8",
        actorTextColor: "#f0f9ff",
        actorLineColor: "#075985",
        signalColor: "#7dd3fc",
        signalTextColor: "#f0f9ff",
        labelBoxBkgColor: "#041022",
        labelBoxBorderColor: "#075985",
        labelTextColor: "#e0f2fe",
        loopTextColor: "#e0f2fe",
        noteBkgColor: "#091e38",
        noteBorderColor: "#38bdf8",
        noteTextColor: "#f0f9ff",
        activationBkgColor: "#0d2b4f",
        activationBorderColor: "#7dd3fc",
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
                        theme: "dark",
                        themeVariables: MERMAID_THEMES[theme],
                        themeCSS:
                            ".rect { fill: rgba(15, 23, 42, 0.45) !important; stroke: rgba(148, 163, 184, 0.25) !important; } .messageText, .labelText, .loopText, .noteText { fill: #f4f4f5 !important; }",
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
