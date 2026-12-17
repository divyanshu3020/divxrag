"use client";

import React, { useState } from "react";

function CodeBlock({ language, code }: { language: string; code: string }) {
    const [copied, setCopied] = useState(false);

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
        <div className="my-4 overflow-hidden rounded-xl bg-black/35">
            <div className="flex items-center justify-between bg-white/[0.03] px-4 py-2 text-[11px] text-zinc-400">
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
    /(\*\*[^*\n]+?\*\*|__[^_\n]+?__|`[^`\n]+?`|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|\[[^\]\n]+?,\s*p\.\s*\d+\]|\[Source\s+\d+\]|\*[^*\n]+?\*)/g;

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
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
                    {renderInline(token.slice(2, -2), `${key}-b`)}
                </strong>
            );
        } else if (token.startsWith("`") && token.endsWith("`")) {
            nodes.push(
                <code
                    key={key}
                    className="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono text-[12px] text-slate-200"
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
                    className="text-slate-200 underline decoration-slate-400/50 underline-offset-3 transition-colors hover:text-white"
                >
                    {label}
                </a>
            );
        } else if (/^\[(?:[^\]\n]+?,\s*p\.\s*\d+|Source\s+\d+)\]$/.test(token)) {
            const inner = token.slice(1, -1).replace(/,\s*p\./, " · p.");
            nodes.push(
                <span
                    key={key}
                    className="mx-1 inline-block rounded-md bg-white/[0.06] px-1.5 py-0.5 align-baseline font-mono text-[11px] text-slate-300"
                >
                    {inner}
                </span>
            );
        } else if (token.startsWith("*") && token.endsWith("*")) {
            nodes.push(
                <em key={key} className="font-serif text-[15.5px] italic text-zinc-200">
                    {renderInline(token.slice(1, -1), `${key}-i`)}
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

export function MarkdownMessage({ content }: { content: string }) {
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
            if (i < lines.length) i++;
            blocks.push(
                <CodeBlock
                    key={`code-${i}`}
                    language={lang}
                    code={codeLines.join("\n")}
                />
            );
            continue;
        }

        if (/^\s*(?:---|\*\*\*|___)\s*$/.test(line)) {
            blocks.push(<hr key={`hr-${i}`} className="my-5 border-white/[0.07]" />);
            i++;
            continue;
        }

        const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
        if (headingMatch) {
            const level = headingMatch[1].length;
            const text = headingMatch[2];
            const cls =
                level === 1
                    ? "mt-5 mb-2 font-serif text-2xl font-normal tracking-tight text-white"
                    : level === 2
                      ? "mt-4 mb-1.5 font-serif text-xl font-normal tracking-tight text-zinc-100"
                      : "mt-3.5 mb-1 text-sm font-semibold tracking-wide text-zinc-100";
            blocks.push(
                <div key={`h-${i}`} className={cls}>
                    {renderInline(text, `h-${i}`)}
                </div>
            );
            i++;
            continue;
        }

        if (line.trimStart().startsWith("> ")) {
            const quoteLines: string[] = [];
            while (i < lines.length && lines[i].trimStart().startsWith("> ")) {
                quoteLines.push(lines[i].trimStart().slice(2));
                i++;
            }
            blocks.push(
                <blockquote
                    key={`bq-${i}`}
                    className="my-3 border-l-2 border-slate-400/40 pl-4 font-serif text-base italic text-zinc-300"
                >
                    {renderInline(quoteLines.join(" "), `bq-${i}`)}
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
                                        {renderInline(h, `th-${i}-${idx}`)}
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
                                                `td-${i}-${rIdx}-${cIdx}`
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
            const items: { indent: number; text: string }[] = [];
            while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
                const m = lines[i].match(/^(\s*)[-*•]\s+(.+)$/);
                if (m) {
                    items.push({
                        indent: Math.min(2, Math.floor(m[1].length / 2)),
                        text: m[2],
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
                            <span className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-slate-400" />
                            <span className="min-w-0 flex-1 leading-[1.7]">
                                {renderInline(item.text, `ul-${i}-${idx}`)}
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
                            <span className="mt-0.5 min-w-5 font-mono text-xs text-slate-400">
                                {item.num}.
                            </span>
                            <span className="min-w-0 flex-1 leading-[1.7]">
                                {renderInline(item.text, `ol-${i}-${idx}`)}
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
            !/^#{1,4}\s+/.test(lines[i]) &&
            !/^\s*[-*•]\s+/.test(lines[i]) &&
            !/^\s*\d+\.\s+/.test(lines[i]) &&
            !lines[i].trimStart().startsWith("> ") &&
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
                {renderInline(paraLines.join(" "), `p-${i}`)}
            </p>
        );
    }

    return <div className="min-w-0 break-words text-[14.5px]">{blocks}</div>;
}
