"use client";

import { useEffect, useRef } from "react";
import type { WorkspaceTheme } from "@/app/lib/rag-types";

interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    size: number;
    phase: number;
    speed: number;
    colorIdx: number;
}

const THEME_PALETTES: Record<WorkspaceTheme, string[]> = {
    default: ["255, 255, 255", "226, 232, 240", "148, 163, 184"],
    doomsday: ["255, 255, 255", "110, 231, 183", "52, 211, 153"],
    fantastic: ["255, 255, 255", "125, 211, 252", "253, 230, 138"],
};

export function SpoilerSparkles({
    theme = "default",
    density = "dense",
    className = "",
}: {
    theme?: WorkspaceTheme;
    density?: "normal" | "dense";
    className?: string;
}) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        let width = 0;
        let height = 0;
        let particles: Particle[] = [];
        let rafId = 0;

        const palette = THEME_PALETTES[theme];
        const perPixelFactor = density === "dense" ? 0.28 : 0.14;

        const rebuildParticles = () => {
            const area = Math.max(1, width * height);
            const count = Math.min(2600, Math.max(90, Math.floor(area * perPixelFactor)));
            particles = Array.from({ length: count }, () => ({
                x: Math.random() * width,
                y: Math.random() * height,
                vx: (Math.random() - 0.5) * 0.25,
                vy: (Math.random() - 0.5) * 0.25,
                size: Math.random() < 0.65 ? 1.35 : 2.15,
                phase: Math.random() * Math.PI * 2,
                speed: 0.05 + Math.random() * 0.08,
                colorIdx: Math.floor(Math.random() * palette.length),
            }));
        };

        const resize = () => {
            const rect = canvas.getBoundingClientRect();
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            width = Math.max(1, rect.width);
            height = Math.max(1, rect.height);
            canvas.width = Math.floor(width * dpr);
            canvas.height = Math.floor(height * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            rebuildParticles();
        };

        resize();
        const observer = new ResizeObserver(resize);
        observer.observe(canvas);

        const render = () => {
            ctx.clearRect(0, 0, width, height);

            for (let i = 0; i < particles.length; i++) {
                const p = particles[i];
                p.x += p.vx;
                p.y += p.vy;
                p.phase += p.speed;

                if (p.x < 0) p.x += width;
                if (p.x > width) p.x -= width;
                if (p.y < 0) p.y += height;
                if (p.y > height) p.y -= height;

                const alpha = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(p.phase));
                ctx.fillStyle = `rgba(${palette[p.colorIdx]}, ${alpha.toFixed(3)})`;
                ctx.fillRect(p.x, p.y, p.size, p.size);
            }

            rafId = window.requestAnimationFrame(render);
        };

        rafId = window.requestAnimationFrame(render);

        return () => {
            window.cancelAnimationFrame(rafId);
            observer.disconnect();
        };
    }, [theme, density]);

    return (
        <canvas
            ref={canvasRef}
            aria-hidden="true"
            className={[
                "pointer-events-none absolute inset-0 h-full w-full",
                className,
            ].join(" ")}
        />
    );
}
