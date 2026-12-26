"use client";

import { useEffect, useRef, useState } from "react";
import { WORKSPACE_THEME_STYLES } from "@/app/components/workspace-themes";
import type { WorkspaceTheme } from "@/app/lib/rag-types";

const DEPTH_OPTIONS = [
    { value: 3, label: "Focused", detail: "3 passages" },
    { value: 5, label: "Balanced", detail: "5 passages" },
    { value: 8, label: "Thorough", detail: "8 passages" },
] as const;

export function DepthDropdown({
    value,
    onChange,
    theme = "default",
}: {
    value: number;
    onChange: (next: number) => void;
    theme?: WorkspaceTheme;
}) {
    const [open, setOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const styles = WORKSPACE_THEME_STYLES[theme];

    useEffect(() => {
        if (!open) return;

        const handlePointerDown = (e: MouseEvent) => {
            if (
                containerRef.current &&
                !containerRef.current.contains(e.target as Node)
            ) {
                setOpen(false);
            }
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") setOpen(false);
        };

        document.addEventListener("mousedown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("mousedown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [open]);

    const current = DEPTH_OPTIONS.find((opt) => opt.value === value) ?? DEPTH_OPTIONS[1];

    return (
        <div ref={containerRef} className="relative">
            <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={open}
                onClick={() => setOpen((prev) => !prev)}
                className={[
                    "flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs transition-colors sm:px-3",
                    styles.depthTrigger,
                ].join(" ")}
            >
                <span className={styles.depthLabelMuted}>Depth</span>
                <span className="hidden font-medium text-zinc-100 sm:inline">
                    {current.label}
                </span>
                <span className={["font-mono text-[11px]", styles.depthNumber].join(" ")}>
                    {current.value}
                </span>
            </button>

            {open && (
                <div
                    role="listbox"
                    aria-label="Search depth"
                    className={[
                        "absolute right-0 z-30 mt-2 w-48 origin-top-right rounded-2xl p-1.5 shadow-2xl shadow-black/75 backdrop-blur-xl",
                        styles.depthMenu,
                    ].join(" ")}
                >
                    {DEPTH_OPTIONS.map((option) => {
                        const active = option.value === value;
                        return (
                            <button
                                key={option.value}
                                type="button"
                                role="option"
                                aria-selected={active}
                                onClick={() => {
                                    onChange(option.value);
                                    setOpen(false);
                                }}
                                className={[
                                    "flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-colors",
                                    active ? styles.depthOptionActive : styles.depthOptionIdle,
                                ].join(" ")}
                            >
                                <div>
                                    <p className="font-medium">{option.label}</p>
                                    <p className="text-[10.5px] text-zinc-500">
                                        {option.detail}
                                    </p>
                                </div>
                                <span
                                    className={[
                                        "font-mono text-[11px]",
                                        active ? styles.depthNumber : "text-zinc-500",
                                    ].join(" ")}
                                >
                                    {option.value}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
