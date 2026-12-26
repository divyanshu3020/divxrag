"use client";

import React, { useState } from "react";
import { MermaidDiagram } from "@/app/components/MermaidDiagram";
import {
    ChartVisual,
    CompareVisual,
    FlowVisual,
    KpiVisual,
    TimelineVisual,
} from "@/app/components/VisualBlocks";
import type { WorkspaceTheme } from "@/app/lib/rag-types";

const MARKDOWN_THEME_STYLES: Record<
    WorkspaceTheme,
    {
        codeWrap: string;
        codeHeader: string;
        inlineCode: string;
        link: string;
        citation: string;
        quote: string;
        bullet: string;
        number: string;
    }
> = {
    default: {
        codeWrap: "bg-black/35",
        codeHeader: "bg-white/[0.03] text-zinc-400",
        inlineCode: "bg-white/[0.07] text-slate-200",
        link: "text-slate-200 decoration-slate-400/50",
        citation: "bg-white/[0.06] text-slate-300",
        quote: "border-slate-400/40 text-zinc-300",
        bullet: "bg-slate-400",
        number: "text-slate-400",
    },
    doomsday: {
        codeWrap: "bg-[#030a06]/85 ring-1 ring-emerald-500/20",
        codeHeader: "bg-emerald-950/45 text-emerald-300/80",
        inlineCode: "bg-emerald-500/15 text-emerald-200",
        link: "text-emerald-300 decoration-emerald-400/50",
        citation: "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/25",
        quote: "border-emerald-400/50 text-emerald-100/90",
        bullet: "bg-emerald-400",
        number: "text-emerald-400",
    },
    fantastic: {
        codeWrap: "bg-[#030916]/85 ring-1 ring-sky-400/20",
        codeHeader: "bg-sky-950/50 text-sky-200/85",
        inlineCode: "bg-sky-500/15 text-sky-200",
        link: "text-sky-300 decoration-amber-200/55",
        citation: "bg-sky-500/15 text-sky-200 ring-1 ring-sky-400/30",
        quote: "border-sky-400/50 text-sky-100/90",
        bullet: "bg-sky-400",
        number: "text-sky-300",
    },
};

function CodeBlock({
    language,
    code,
    theme = "default",
}: {
    language: string;
    code: string;
    theme?: WorkspaceTheme;
}) {
    const [copied, setCopied] = useState(false);
    const styles = MARKDOWN_THEME_STYLES[theme];

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
        } catch {
            // Clipboard may be unavailable in restricted contexts
        }
    };

    return (
        <div className={["my-4 overflow-hidden rounded-xl", styles.codeWrap].join(" ")}>
            <div
                className={[
                    "flex items-center justify-between px-4 py-2 text-[11px]",
                    styles.codeHeader,
                ].join(" ")}
            >
                <span className="font-mono lowercase tracking-wide">{language || "snippet"}</span>
                <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="rounded-md px-2 py-0.5 font-medium text-zinc-400 transition-colors hover:bg-white/[0.07] hover:text-zinc-100"
                >
                    {copied ? "Copied" : "Copy"}
                </button>
            </div>
            <pre className="overflow-x-auto px-4 py-3.5 font-mono text-[12.5px] leading-relaxed text-zinc-200">
                <code>{code}</code>
            </pre>
        </div>
    );
}

const INLINE_TOKEN_RE =
    /(\*\*[^*\n]+?\*\*|__[^_\n]+?__|~~[^~\n]+?~~|`[^`\n]+?`|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|\[[^\]\n]+?,\s*(?:p\.\s*\d+|§\s*[^\]\n]+)\]|\[[^\]\n]+?\.(?:pdf|md|markdown)\]|\[Source\s+\d+\]|\*[^*\n]+?\*)/g;

function renderInline(
    text: string,
    keyPrefix: string,
    theme: WorkspaceTheme = "default"
): React.ReactNode[] {
    const styles = MARKDOWN_THEME_STYLES[theme];
    const nodes: React.ReactNode[] = [];
    let lastIndex = 0;

    for (const match of text.matchAll(INLINE_TOKEN_RE)) {
        const idx = match.index ?? 0;
        if (idx > lastIndex) {
            nodes.push(text.slice(lastIndex, idx));
        }

        const token = match[0];
        const key = `${keyPrefix}-${idx}`;

        if (
            (token.startsWith("**") && token.endsWith("**")) ||
            (token.startsWith("__") && token.endsWith("__"))
        ) {
            nodes.push(
                <strong key={key} className="font-semibold text-white">
                    {renderInline(token.slice(2, -2), `${key}-b`, theme)}
                </strong>
            );
        } else if (token.startsWith("~~") && token.endsWith("~~")) {
            nodes.push(
                <del key={key} className="text-zinc-500 line-through">
                    {renderInline(token.slice(2, -2), `${key}-del`, theme)}
                </del>
            );
        } else if (token.startsWith("`") && token.endsWith("`")) {
            nodes.push(
                <code
                    key={key}
                    className={[
                        "rounded px-1.5 py-0.5 font-mono text-[12px]",
                        styles.inlineCode,
                    ].join(" ")}
                >
                    {token.slice(1, -1)}
                </code>
            );
        } else if (/^\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)$/.test(token)) {
            const sep = token.indexOf("](");
            const label = token.slice(1, sep);
            const href = token.slice(sep + 2, -1);
            nodes.push(
                <a
                    key={key}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={[
                        "underline underline-offset-3 transition-colors hover:text-white",
                        styles.link,
                    ].join(" ")}
                >
                    {label}
                </a>
            );
        } else if (
            /^\[(?:[^\]\n]+?,\s*(?:p\.\s*\d+|§\s*[^\]\n]+)|[^\]\n]+?\.(?:pdf|md|markdown)|Source\s+\d+)\]$/.test(
                token
            )
        ) {
            const inner = token.slice(1, -1).replace(/,\s*(p\.|§)/, " · $1");
            nodes.push(
                <span
                    key={key}
                    className={[
                        "mx-1 inline-block rounded-md px-1.5 py-0.5 align-baseline font-mono text-[11px]",
                        styles.citation,
                    ].join(" ")}
                >
                    {inner}
                </span>
            );
        } else if (token.startsWith("*") && token.endsWith("*")) {
            nodes.push(
                <em key={key} className="font-serif text-[15.5px] italic text-zinc-200">
                    {renderInline(token.slice(1, -1), `${key}-i`, theme)}
                </em>
            );
        } else {
            nodes.push(token);
        }

        lastIndex = idx + token.length;
    }

    if (lastIndex < text.length) {
        nodes.push(text.slice(lastIndex));
    }

    return nodes;
}

function isTableDivider(line: string): boolean {
    return /^\s*\|?(\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/.test(line);
}

function splitTableRow(line: string): string[] {
    const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
    return trimmed.split("|").map((cell) => cell.trim());
}

export function MarkdownMessage({
    content,
    theme = "default",
}: {
    content: string;
    theme?: WorkspaceTheme;
}) {
    const styles = MARKDOWN_THEME_STYLES[theme];
    const lines = content.replace(/\r\n/g, "\n").split("\n");
    const blocks: React.ReactNode[] = [];
    let i = 0;

    while (i < lines.length) {
        const line = lines[i];

        if (!line.trim()) {
            i++;
            continue;
        }

        const fenceMatch = line.match(/^```(\S*)/);
        if (fenceMatch) {
            const lang = fenceMatch[1] ?? "";
            const codeLines: string[] = [];
            i++;
            while (i < lines.length && !lines[i].startsWith("```")) {
                codeLines.push(lines[i]);
                i++;
            }
            const isClosed = i < lines.length;
            if (isClosed) i++;
            const codeText = codeLines.join("\n");
            const langKey = lang.toLowerCase();
            if (langKey === "mermaid") {
                blocks.push(
                    <MermaidDiagram
                        key={`mmd-${i}`}
                        code={codeText}
                        closed={isClosed}
                        theme={theme}
                        wrapClass={styles.codeWrap}
                        headerClass={styles.codeHeader}
                    />
                );
            } else if (langKey === "flow") {
                blocks.push(<FlowVisual key={`flow-${i}`} code={codeText} theme={theme} />);
            } else if (langKey === "timeline") {
                blocks.push(<TimelineVisual key={`tl-${i}`} code={codeText} theme={theme} />);
            } else if (langKey === "chart") {
                blocks.push(<ChartVisual key={`ch-${i}`} code={codeText} theme={theme} />);
            } else if (langKey === "kpi" || langKey === "metrics") {
                blocks.push(<KpiVisual key={`kpi-${i}`} code={codeText} theme={theme} />);
            } else if (langKey === "compare") {
                blocks.push(<CompareVisual key={`cmp-${i}`} code={codeText} theme={theme} />);
            } else {
                blocks.push(
                    <CodeBlock
                        key={`code-${i}`}
                        language={lang}
                        code={codeText}
                        theme={theme}
                    />
                );
            }
            continue;
        }

        if (/^\s*(?:---|\*\*\*|___)\s*$/.test(line)) {
            blocks.push(<hr key={`hr-${i}`} className="my-5 border-white/[0.07]" />);
            i++;
            continue;
        }

        const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
        if (headingMatch) {
            const level = headingMatch[1].length;
            const text = headingMatch[2];
            const cls =
                level === 1
                    ? "mt-5 mb-2 font-serif text-2xl font-normal tracking-tight text-white"
                    : level === 2
                      ? "mt-4 mb-1.5 font-serif text-xl font-normal tracking-tight text-zinc-100"
                      : level === 3
                        ? "mt-3.5 mb-1 text-sm font-semibold tracking-wide text-zinc-100"
                        : "mt-3 mb-1 text-xs font-semibold tracking-wider uppercase text-zinc-300";
            blocks.push(
                <div key={`h-${i}`} className={cls}>
                    {renderInline(text, `h-${i}`, theme)}
                </div>
            );
            i++;
            continue;
        }

        if (line.trimStart().startsWith(">")) {
            const quoteLines: string[] = [];
            while (i < lines.length && lines[i].trimStart().startsWith(">")) {
                quoteLines.push(lines[i].trimStart().replace(/^>\s?/, ""));
                i++;
            }
            const firstLine = quoteLines[0] ?? "";
            const calloutMatch = firstLine.match(
                /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i
            );
            if (calloutMatch) {
                const kind = calloutMatch[1].toUpperCase();
                const calloutBody = [calloutMatch[2], ...quoteLines.slice(1)]
                    .filter(Boolean)
                    .join(" ");
                const calloutAccent =
                    kind === "WARNING" || kind === "CAUTION"
                        ? "border-amber-400/50 bg-amber-500/10 text-amber-200"
                        : kind === "TIP"
                          ? "border-emerald-400/50 bg-emerald-500/10 text-emerald-200"
                          : "border-sky-400/50 bg-sky-500/10 text-sky-200";
                blocks.push(
                    <div
                        key={`callout-${i}`}
                        className={[
                            "my-3 rounded-xl border-l-2 px-4 py-3 text-xs leading-relaxed",
                            calloutAccent,
                        ].join(" ")}
                    >
                        <div className="mb-1 font-mono text-[10px] font-semibold tracking-wider uppercase opacity-90">
                            {kind}
                        </div>
                        {calloutBody && (
                            <div className="text-zinc-200">
                                {renderInline(calloutBody, `callout-${i}`, theme)}
                            </div>
                        )}
                    </div>
                );
                continue;
            }
            blocks.push(
                <blockquote
                    key={`bq-${i}`}
                    className={[
                        "my-3 border-l-2 pl-4 font-serif text-base italic",
                        styles.quote,
                    ].join(" ")}
                >
                    {renderInline(quoteLines.join(" "), `bq-${i}`, theme)}
                </blockquote>
            );
            continue;
        }

        if (
            line.includes("|") &&
            i + 1 < lines.length &&
            isTableDivider(lines[i + 1])
        ) {
            const headers = splitTableRow(line);
            i += 2;
            const rows: string[][] = [];
            while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
                rows.push(splitTableRow(lines[i]));
                i++;
            }
            blocks.push(
                <div key={`tbl-${i}`} className="my-4 overflow-x-auto rounded-xl bg-black/25">
                    <table className="w-full border-collapse text-left text-xs">
                        <thead>
                            <tr className="border-b border-white/[0.08] bg-white/[0.03]">
                                {headers.map((h, idx) => (
                                    <th
                                        key={idx}
                                        className="px-3.5 py-2.5 font-medium text-zinc-200"
                                    >
                                        {renderInline(h, `th-${i}-${idx}`, theme)}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                            {rows.map((row, rIdx) => (
                                <tr key={rIdx} className="hover:bg-white/[0.02]">
                                    {headers.map((_, cIdx) => (
                                        <td key={cIdx} className="px-3.5 py-2.5 text-zinc-300">
                                            {renderInline(
                                                row[cIdx] ?? "",
                                                `td-${i}-${rIdx}-${cIdx}`,
                                                theme
                                            )}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            );
            continue;
        }

        if (/^\s*[-*•]\s+/.test(line)) {
            const items: { indent: number; text: string; checked?: boolean }[] = [];
            while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
                const m = lines[i].match(/^(\s*)[-*•]\s+(.+)$/);
                if (m) {
                    const taskMatch = m[2].match(/^\[( |x|X)\]\s+(.*)$/);
                    items.push({
                        indent: Math.min(2, Math.floor(m[1].length / 2)),
                        text: taskMatch ? taskMatch[2] : m[2],
                        checked: taskMatch ? taskMatch[1].toLowerCase() === "x" : undefined,
                    });
                }
                i++;
            }
            blocks.push(
                <ul key={`ul-${i}`} className="my-3 space-y-2">
                    {items.map((item, idx) => (
                        <li
                            key={idx}
                            style={{ marginLeft: `${item.indent * 16}px` }}
                            className="flex items-start gap-3 text-zinc-200"
                        >
                            {item.checked !== undefined ? (
                                <span
                                    aria-hidden="true"
                                    className={[
                                        "mt-1.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border text-[9px]",
                                        item.checked
                                            ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-300"
                                            : "border-white/25 bg-white/[0.04] text-transparent",
                                    ].join(" ")}
                                >
                                    ✓
                                </span>
                            ) : (
                                <span
                                    className={[
                                        "mt-2.5 h-1 w-1 shrink-0 rounded-full",
                                        styles.bullet,
                                    ].join(" ")}
                                />
                            )}
                            <span
                                className={[
                                    "min-w-0 flex-1 leading-[1.7]",
                                    item.checked ? "text-zinc-400 line-through" : "",
                                ].join(" ")}
                            >
                                {renderInline(item.text, `ul-${i}-${idx}`, theme)}
                            </span>
                        </li>
                    ))}
                </ul>
            );
            continue;
        }

        if (/^\s*\d+\.\s+/.test(line)) {
            const items: { num: string; text: string }[] = [];
            while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
                const m = lines[i].match(/^\s*(\d+)\.\s+(.+)$/);
                if (m) {
                    items.push({ num: m[1], text: m[2] });
                }
                i++;
            }
            blocks.push(
                <ol key={`ol-${i}`} className="my-3 space-y-2">
                    {items.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-3 text-zinc-200">
                            <span
                                className={[
                                    "mt-0.5 min-w-5 font-mono text-xs",
                                    styles.number,
                                ].join(" ")}
                            >
                                {item.num}.
                            </span>
                            <span className="min-w-0 flex-1 leading-[1.7]">
                                {renderInline(item.text, `ol-${i}-${idx}`, theme)}
                            </span>
                        </li>
                    ))}
                </ol>
            );
            continue;
        }

        const paraLines: string[] = [];
        while (
            i < lines.length &&
            lines[i].trim() &&
            !lines[i].startsWith("```") &&
            !/^#{1,6}\s+/.test(lines[i]) &&
            !/^\s*[-*•]\s+/.test(lines[i]) &&
            !/^\s*\d+\.\s+/.test(lines[i]) &&
            !lines[i].trimStart().startsWith(">") &&
            !/^\s*(?:---|\*\*\*|___)\s*$/.test(lines[i])
        ) {
            paraLines.push(lines[i]);
            i++;
        }

        blocks.push(
            <p
                key={`p-${i}`}
                className="my-2.5 leading-[1.75] text-zinc-200/95 first:mt-0 last:mb-0"
            >
                {renderInline(paraLines.join(" "), `p-${i}`, theme)}
            </p>
        );
    }

    return <div className="min-w-0 break-words text-[14.5px]">{blocks}</div>;
}
