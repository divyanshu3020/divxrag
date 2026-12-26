"use client";

import type { WorkspaceTheme } from "@/app/lib/rag-types";

const VISUAL_ACCENTS: Record<
    WorkspaceTheme,
    {
        card: string;
        badge: string;
        barFill: string;
        nodeRing: string;
        arrow: string;
        value: string;
    }
> = {
    default: {
        card: "bg-white/[0.035] ring-1 ring-white/[0.08]",
        badge: "bg-white/[0.08] text-zinc-200",
        barFill: "bg-gradient-to-r from-slate-400 to-zinc-200",
        nodeRing: "border-slate-400/60 bg-slate-500/15 text-slate-200",
        arrow: "text-zinc-500",
        value: "text-white",
    },
    doomsday: {
        card: "bg-[#05120b]/85 ring-1 ring-emerald-500/20",
        badge: "bg-emerald-500/15 text-emerald-200",
        barFill: "bg-gradient-to-r from-emerald-500 via-emerald-300 to-amber-200",
        nodeRing: "border-emerald-400/60 bg-emerald-500/15 text-emerald-200",
        arrow: "text-emerald-400/70",
        value: "text-emerald-100",
    },
    fantastic: {
        card: "bg-[#040d1e]/85 ring-1 ring-sky-400/20",
        badge: "bg-sky-500/15 text-sky-200",
        barFill: "bg-gradient-to-r from-sky-400 via-cyan-200 to-amber-200",
        nodeRing: "border-sky-400/60 bg-sky-500/15 text-sky-200",
        arrow: "text-sky-300/75",
        value: "text-sky-50",
    },
};

function parsePipeRows(code: string): string[][] {
    return code
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.length > 0 && !line.startsWith("#"))
        .map((line) => line.split("|").map((part) => part.trim()));
}

export function FlowVisual({
    code,
    theme = "default",
}: {
    code: string;
    theme?: WorkspaceTheme;
}) {
    const accent = VISUAL_ACCENTS[theme];
    const lines = code
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);

    const steps: Array<{ title: string; detail?: string }> = [];
    for (const line of lines) {
        if (line.includes("->")) {
            for (const part of line.split("->")) {
                const [title, detail] = part.split("|").map((s) => s.trim());
                if (title) steps.push({ title, detail });
            }
        } else {
            const [title, detail] = line.split("|").map((s) => s.trim());
            if (title) steps.push({ title, detail });
        }
    }

    if (steps.length === 0) return null;

    return (
        <div className={["my-4 rounded-xl p-4", accent.card].join(" ")}>
            <div className="mb-3 font-mono text-[10px] tracking-widest uppercase text-zinc-400">
                Process Flow
            </div>
            <div className="flex flex-col items-stretch gap-1.5">
                {steps.map((step, idx) => (
                    <div key={idx} className="flex flex-col items-stretch">
                        <div className="flex items-start gap-3 rounded-xl bg-black/25 px-3.5 py-2.5 ring-1 ring-white/[0.06]">
                            <span
                                className={[
                                    "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border font-mono text-[10px] font-semibold",
                                    accent.nodeRing,
                                ].join(" ")}
                            >
                                {idx + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                                <p className="text-xs font-medium text-zinc-100">{step.title}</p>
                                {step.detail && (
                                    <p className="mt-0.5 text-[11.5px] leading-snug text-zinc-400">
                                        {step.detail}
                                    </p>
                                )}
                            </div>
                        </div>
                        {idx < steps.length - 1 && (
                            <div className={["py-0.5 pl-5 font-mono text-xs", accent.arrow].join(" ")}>
                                ↓
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
}

export function TimelineVisual({
    code,
    theme = "default",
}: {
    code: string;
    theme?: WorkspaceTheme;
}) {
    const accent = VISUAL_ACCENTS[theme];
    const rows = parsePipeRows(code);
    if (rows.length === 0) return null;

    return (
        <div className={["my-4 rounded-xl p-4", accent.card].join(" ")}>
            <div className="mb-3 font-mono text-[10px] tracking-widest uppercase text-zinc-400">
                Timeline
            </div>
            <div className="relative space-y-4 border-l border-white/[0.12] pl-4">
                {rows.map((cols, idx) => {
                    const [badge, title, detail] =
                        cols.length >= 3
                            ? [cols[0], cols[1], cols.slice(2).join(" · ")]
                            : cols.length === 2
                              ? [cols[0], cols[1], ""]
                              : [`Step ${idx + 1}`, cols[0], ""];
                    return (
                        <div key={idx} className="relative">
                            <span
                                className={[
                                    "absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border",
                                    accent.nodeRing,
                                ].join(" ")}
                            />
                            <span
                                className={[
                                    "inline-block rounded-md px-2 py-0.5 font-mono text-[10px]",
                                    accent.badge,
                                ].join(" ")}
                            >
                                {badge}
                            </span>
                            <p className="mt-1 text-xs font-medium text-zinc-100">{title}</p>
                            {detail && (
                                <p className="mt-0.5 text-[11.5px] leading-relaxed text-zinc-400">
                                    {detail}
                                </p>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export function ChartVisual({
    code,
    theme = "default",
}: {
    code: string;
    theme?: WorkspaceTheme;
}) {
    const accent = VISUAL_ACCENTS[theme];
    const lines = code
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);

    let title = "Breakdown";
    const items: Array<{ label: string; value: number; raw: string }> = [];

    for (const line of lines) {
        const colonIdx = line.indexOf(":");
        if (colonIdx === -1) continue;
        const key = line.slice(0, colonIdx).trim();
        const val = line.slice(colonIdx + 1).trim();
        if (key.toLowerCase() === "title") {
            title = val;
            continue;
        }
        if (key.toLowerCase() === "type") continue;
        const num = Number.parseFloat(val.replace(/[^0-9.-]/g, ""));
        if (Number.isFinite(num)) {
            items.push({ label: key, value: Math.max(0, num), raw: val });
        }
    }

    if (items.length === 0) return null;
    const maxVal = Math.max(...items.map((i) => i.value), 1);

    return (
        <div className={["my-4 rounded-xl p-4", accent.card].join(" ")}>
            <div className="mb-3 font-mono text-[10px] tracking-widest uppercase text-zinc-400">
                {title}
            </div>
            <div className="space-y-2.5">
                {items.map((item, idx) => {
                    const pct = Math.max(4, Math.round((item.value / maxVal) * 100));
                    return (
                        <div key={idx} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                                <span className="truncate text-zinc-200">{item.label}</span>
                                <span className="ml-2 shrink-0 font-mono text-[11px] text-zinc-400">
                                    {item.raw}
                                </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
                                <div
                                    style={{ width: `${pct}%` }}
                                    className={["h-full rounded-full transition-all", accent.barFill].join(" ")}
                                />
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export function KpiVisual({
    code,
    theme = "default",
}: {
    code: string;
    theme?: WorkspaceTheme;
}) {
    const accent = VISUAL_ACCENTS[theme];
    const rows = parsePipeRows(code);
    if (rows.length === 0) return null;

    return (
        <div className="my-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((cols, idx) => {
                const [label, value, sub] = [cols[0] ?? "", cols[1] ?? "", cols[2] ?? ""];
                return (
                    <div
                        key={idx}
                        className={["rounded-xl px-4 py-3", accent.card].join(" ")}
                    >
                        <p className="font-mono text-[10px] tracking-wider uppercase text-zinc-400">
                            {label}
                        </p>
                        <p className={["mt-1 font-serif text-2xl", accent.value].join(" ")}>
                            {value}
                        </p>
                        {sub && (
                            <p className="mt-0.5 text-[11px] text-zinc-400">{sub}</p>
                        )}
                    </div>
                );
            })}
        </div>
    );
}

export function CompareVisual({
    code,
    theme = "default",
}: {
    code: string;
    theme?: WorkspaceTheme;
}) {
    const accent = VISUAL_ACCENTS[theme];
    const rows = parsePipeRows(code);
    if (rows.length === 0) return null;

    return (
        <div className="my-4 grid gap-2.5 sm:grid-cols-2">
            {rows.map((cols, idx) => {
                const [title, ...points] = cols;
                return (
                    <div key={idx} className={["rounded-xl p-4", accent.card].join(" ")}>
                        <span
                            className={[
                                "inline-block rounded-md px-2 py-0.5 font-mono text-[10.5px] font-medium",
                                accent.badge,
                            ].join(" ")}
                        >
                            {title}
                        </span>
                        <ul className="mt-2.5 space-y-1.5 text-xs text-zinc-300">
                            {points.map((pt, pIdx) => (
                                <li key={pIdx} className="leading-relaxed">
                                    • {pt}
                                </li>
                            ))}
                        </ul>
                    </div>
                );
            })}
        </div>
    );
}
