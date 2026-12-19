"use client";

import { useEffect, useRef } from "react";

interface DoomsdayBackdropProps {
    active: boolean;
    hasMessages: boolean;
    isStreaming: boolean;
    igniting: boolean;
}

interface SmokePuff {
    x: number;
    y: number;
    radius: number;
    vx: number;
    vy: number;
    alpha: number;
    phase: number;
    tone: "emerald" | "moss" | "obsidian";
}

interface Ember {
    x: number;
    y: number;
    size: number;
    vy: number;
    vx: number;
    alpha: number;
    phase: number;
    gold: boolean;
}

const LIGHT_CURTAINS = [
    { left: "7%", width: "2px", opacity: 0.34, delay: "0s", tint: "emerald" },
    { left: "14%", width: "1px", opacity: 0.48, delay: "-2.1s", tint: "silver" },
    { left: "23%", width: "3px", opacity: 0.22, delay: "-4.6s", tint: "emerald" },
    { left: "35%", width: "1px", opacity: 0.38, delay: "-1.4s", tint: "gold" },
    { left: "48%", width: "2px", opacity: 0.24, delay: "-6.0s", tint: "emerald" },
    { left: "61%", width: "1px", opacity: 0.42, delay: "-3.1s", tint: "silver" },
    { left: "72%", width: "2px", opacity: 0.28, delay: "-7.0s", tint: "emerald" },
    { left: "81%", width: "1px", opacity: 0.45, delay: "-0.8s", tint: "gold" },
    { left: "90%", width: "2px", opacity: 0.3, delay: "-4.3s", tint: "emerald" },
] as const;

export function DoomsdayBackdrop({
    active,
    hasMessages,
    isStreaming,
    igniting,
}: DoomsdayBackdropProps) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const streamingRef = useRef(isStreaming);
    const ignitingRef = useRef(igniting);

    useEffect(() => {
        streamingRef.current = isStreaming;
    }, [isStreaming]);

    useEffect(() => {
        ignitingRef.current = igniting;
    }, [igniting]);

    // Volumetric moving green-black smoke & drifting storm embers on Canvas2D
    useEffect(() => {
        if (!active) return;
        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const reducedMotion = window.matchMedia(
            "(prefers-reduced-motion: reduce)"
        ).matches;

        let width = window.innerWidth;
        let height = window.innerHeight;
        let rafId = 0;

        const resize = () => {
            const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
            width = window.innerWidth;
            height = window.innerHeight;
            canvas.width = Math.floor(width * dpr);
            canvas.height = Math.floor(height * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };

        resize();
        window.addEventListener("resize", resize);

        const puffs: SmokePuff[] = Array.from({ length: 26 }, (_, i) => ({
            x: Math.random() * width,
            y: Math.random() * height,
            radius: 150 + Math.random() * 240,
            vx: (Math.random() - 0.5) * 0.42,
            vy: -(0.22 + Math.random() * 0.42),
            alpha: 0.05 + Math.random() * 0.075,
            phase: Math.random() * Math.PI * 2,
            tone: i % 3 === 0 ? "obsidian" : i % 3 === 1 ? "moss" : "emerald",
        }));

        const embers: Ember[] = Array.from({ length: 44 }, (_, i) => ({
            x: Math.random() * width,
            y: Math.random() * height,
            size: 0.8 + Math.random() * 2.0,
            vy: -(0.35 + Math.random() * 0.9),
            vx: (Math.random() - 0.5) * 0.35,
            alpha: 0.25 + Math.random() * 0.58,
            phase: Math.random() * Math.PI * 2,
            gold: i % 6 === 0,
        }));

        let tick = 0;

        const renderFrame = () => {
            tick += 0.015;
            const speedBoost = ignitingRef.current
                ? 3.2
                : streamingRef.current
                  ? 1.85
                  : 1;

            ctx.clearRect(0, 0, width, height);

            for (const puff of puffs) {
                puff.x += (puff.vx + Math.sin(tick + puff.phase) * 0.32) * speedBoost;
                puff.y += puff.vy * speedBoost;

                if (puff.y + puff.radius < -70) {
                    puff.y = height + puff.radius + 50;
                    puff.x = Math.random() * width;
                }
                if (puff.x - puff.radius > width + 70) puff.x = -puff.radius;
                if (puff.x + puff.radius < -70) puff.x = width + puff.radius;

                const grad = ctx.createRadialGradient(
                    puff.x,
                    puff.y,
                    puff.radius * 0.08,
                    puff.x,
                    puff.y,
                    puff.radius
                );

                const boostedAlpha =
                    puff.alpha * (ignitingRef.current ? 1.55 : streamingRef.current ? 1.25 : 1);

                if (puff.tone === "emerald") {
                    grad.addColorStop(0, `rgba(16, 185, 129, ${boostedAlpha})`);
                    grad.addColorStop(0.5, `rgba(6, 78, 59, ${boostedAlpha * 0.58})`);
                    grad.addColorStop(1, "rgba(1, 4, 2, 0)");
                } else if (puff.tone === "moss") {
                    grad.addColorStop(0, `rgba(34, 197, 94, ${boostedAlpha * 0.85})`);
                    grad.addColorStop(0.5, `rgba(5, 46, 22, ${boostedAlpha * 0.5})`);
                    grad.addColorStop(1, "rgba(1, 4, 2, 0)");
                } else {
                    grad.addColorStop(0, `rgba(2, 8, 5, ${boostedAlpha * 2.2})`);
                    grad.addColorStop(0.6, `rgba(4, 14, 9, ${boostedAlpha * 1.1})`);
                    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
                }

                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(puff.x, puff.y, puff.radius, 0, Math.PI * 2);
                ctx.fill();
            }

            for (const ember of embers) {
                ember.x +=
                    (ember.vx + Math.sin(tick * 1.8 + ember.phase) * 0.34) * speedBoost;
                ember.y += ember.vy * speedBoost;

                if (ember.y < -12) {
                    ember.y = height + 12;
                    ember.x = Math.random() * width;
                }
                if (ember.x > width + 10) ember.x = -10;
                if (ember.x < -10) ember.x = width + 10;

                const flicker = 0.65 + 0.35 * Math.sin(tick * 4.2 + ember.phase);
                const alpha = Math.min(1, ember.alpha * flicker);

                ctx.save();
                ctx.fillStyle = ember.gold
                    ? `rgba(234, 179, 8, ${alpha})`
                    : `rgba(74, 222, 128, ${alpha})`;
                ctx.shadowBlur = ember.gold ? 9 : 12;
                ctx.shadowColor = ember.gold
                    ? "rgba(234, 179, 8, 0.72)"
                    : "rgba(34, 197, 94, 0.85)";
                ctx.beginPath();
                ctx.arc(ember.x, ember.y, ember.size, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }

            if (!reducedMotion) {
                rafId = requestAnimationFrame(renderFrame);
            }
        };

        renderFrame();

        return () => {
            cancelAnimationFrame(rafId);
            window.removeEventListener("resize", resize);
        };
    }, [active]);

    if (!active) return null;

    return (
        <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
        >
            {/* Moving Multi-Color Green-Black Storm Nebulae */}
            <div
                className="doom-aurora-a absolute -top-1/4 -right-1/6 h-[88vh] w-[78vw] rounded-full blur-3xl"
                style={{
                    background:
                        "radial-gradient(circle at 46% 44%, rgba(16, 185, 129, 0.24), rgba(5, 46, 22, 0.24) 44%, rgba(202, 138, 4, 0.08) 68%, transparent 80%)",
                }}
            />
            <div
                className="doom-aurora-b absolute -bottom-1/4 -left-1/6 h-[82vh] w-[74vw] rounded-full blur-3xl"
                style={{
                    background:
                        "radial-gradient(circle at 50% 50%, rgba(34, 197, 94, 0.2), rgba(6, 78, 59, 0.26) 45%, rgba(1, 5, 3, 0.65) 75%)",
                }}
            />

            {/* Distant Ambient Storm-Cloud Sheet Lightning */}
            <div
                className="doom-distant-sheet absolute inset-0"
                style={{
                    background:
                        "radial-gradient(ellipse 65% 45% at 68% 18%, rgba(110, 231, 183, 0.35), rgba(16, 185, 129, 0.14) 45%, transparent 75%)",
                }}
            />

            {/* Architectural X Stained-Glass Window & Diagonal Godrays */}
            <div
                className={[
                    "absolute inset-0 flex items-center justify-center overflow-hidden transition-opacity duration-700 lg:pl-80",
                    hasMessages ? "opacity-[0.14]" : "opacity-[0.28]",
                ].join(" ")}
            >
                <svg
                    viewBox="0 0 1000 1000"
                    className="h-[115vmin] w-[115vmin] max-w-none -rotate-[14deg]"
                    fill="none"
                >
                    <defs>
                        <radialGradient id="xPaneGlowTop" cx="50%" cy="28%" r="48%">
                            <stop offset="0%" stopColor="#fef08a" stopOpacity="0.9" />
                            <stop offset="40%" stopColor="#4ade80" stopOpacity="0.55" />
                            <stop offset="100%" stopColor="#052e16" stopOpacity="0.05" />
                        </radialGradient>
                        <radialGradient id="xPaneGlowRight" cx="76%" cy="50%" r="48%">
                            <stop offset="0%" stopColor="#bbf7d0" stopOpacity="0.82" />
                            <stop offset="45%" stopColor="#10b981" stopOpacity="0.5" />
                            <stop offset="100%" stopColor="#041c10" stopOpacity="0.04" />
                        </radialGradient>
                        <radialGradient id="xPaneGlowBottom" cx="50%" cy="76%" r="50%">
                            <stop offset="0%" stopColor="#d9f99d" stopOpacity="0.85" />
                            <stop offset="42%" stopColor="#22c55e" stopOpacity="0.48" />
                            <stop offset="100%" stopColor="#031209" stopOpacity="0.04" />
                        </radialGradient>
                        <radialGradient id="xPaneGlowLeft" cx="24%" cy="50%" r="48%">
                            <stop offset="0%" stopColor="#86efac" stopOpacity="0.72" />
                            <stop offset="48%" stopColor="#059669" stopOpacity="0.4" />
                            <stop offset="100%" stopColor="#031209" stopOpacity="0.04" />
                        </radialGradient>
                        <linearGradient id="xGodray" x1="0.2" y1="0" x2="0.8" y2="1">
                            <stop offset="0%" stopColor="#ecfdf5" stopOpacity="0.32" />
                            <stop offset="50%" stopColor="#4ade80" stopOpacity="0.14" />
                            <stop offset="100%" stopColor="#020503" stopOpacity="0" />
                        </linearGradient>
                        <radialGradient id="xFrameFade" cx="50%" cy="50%" r="50%">
                            <stop offset="52%" stopColor="white" stopOpacity="1" />
                            <stop offset="86%" stopColor="white" stopOpacity="0.45" />
                            <stop offset="100%" stopColor="white" stopOpacity="0" />
                        </radialGradient>
                        <mask id="xWindowMask">
                            <rect width="1000" height="1000" fill="url(#xFrameFade)" />
                        </mask>
                    </defs>

                    <g mask="url(#xWindowMask)">
                        {/* Four Illuminated Window Quadrants forming the Dark Obsidian X */}
                        <path
                            d="M500 412 L215 127 A402 402 0 0 1 785 127 Z"
                            fill="url(#xPaneGlowTop)"
                            stroke="rgba(167, 243, 208, 0.35)"
                            strokeWidth="3"
                        />
                        <path
                            d="M588 500 L873 215 A402 402 0 0 1 873 785 Z"
                            fill="url(#xPaneGlowRight)"
                            stroke="rgba(167, 243, 208, 0.32)"
                            strokeWidth="3"
                        />
                        <path
                            d="M500 588 L785 873 A402 402 0 0 1 215 873 Z"
                            fill="url(#xPaneGlowBottom)"
                            stroke="rgba(217, 249, 157, 0.35)"
                            strokeWidth="3"
                        />
                        <path
                            d="M412 500 L127 785 A402 402 0 0 1 127 215 Z"
                            fill="url(#xPaneGlowLeft)"
                            stroke="rgba(110, 231, 183, 0.28)"
                            strokeWidth="3"
                        />

                        {/* Gothic Lead Tracery Lines inside Quadrants */}
                        <g stroke="rgba(4, 18, 10, 0.68)" strokeWidth="5">
                            <path d="M500 412 V110 M415 327 L340 165 M585 327 L660 165" />
                            <path d="M588 500 H890 M673 415 L835 340 M673 585 L835 660" />
                            <path d="M500 588 V890 M415 673 L340 835 M585 673 L660 835" />
                            <path d="M412 500 H110 M327 415 L165 340 M327 585 L165 660" />
                            <circle cx="500" cy="500" r="285" fill="none" strokeWidth="7" />
                            <circle cx="500" cy="500" r="370" fill="none" strokeWidth="4" />
                        </g>

                        {/* Diagonal Volumetric Godrays Slicing Across the X Beam */}
                        <polygon points="340,120 470,120 740,860 580,860" fill="url(#xGodray)" />
                        <polygon points="620,160 725,160 920,760 810,760" fill="url(#xGodray)" />
                        <polygon points="150,260 245,260 460,860 350,860" fill="url(#xGodray)" />
                    </g>
                </svg>
            </div>

            {/* Vertical Luminous Emerald Light Curtains */}
            <div className="absolute inset-0 opacity-55 mix-blend-screen">
                {LIGHT_CURTAINS.map((beam, idx) => (
                    <div
                        key={idx}
                        style={{
                            left: beam.left,
                            width: beam.width,
                            opacity: beam.opacity,
                            animationDelay: beam.delay,
                            background:
                                beam.tint === "gold"
                                    ? "linear-gradient(180deg, transparent 0%, rgba(212,175,55,0.58) 38%, rgba(74,222,128,0.4) 72%, transparent 100%)"
                                    : beam.tint === "silver"
                                      ? "linear-gradient(180deg, transparent 0%, rgba(209,250,229,0.65) 42%, rgba(16,185,129,0.32) 76%, transparent 100%)"
                                      : "linear-gradient(180deg, transparent 0%, rgba(34,197,94,0.75) 46%, rgba(5,150,105,0.28) 80%, transparent 100%)",
                        }}
                        className="doom-curtain absolute inset-y-0 blur-[1px]"
                    />
                ))}
            </div>

            {/* Volumetric Rolling Smoke + Storm Embers */}
            <canvas
                ref={canvasRef}
                className="absolute inset-0 h-full w-full opacity-95"
            />

            {/* Balanced Obsidian Vignette for Crisp Readability */}
            <div
                className="absolute inset-0 transition-opacity duration-500"
                style={{
                    opacity: hasMessages ? 0.72 : 0.44,
                    background:
                        "radial-gradient(ellipse 72% 76% at 56% 48%, rgba(2, 6, 4, 0.55) 0%, rgba(2, 5, 3, 0.78) 66%, rgba(1, 3, 2, 0.92) 100%)",
                }}
            />

            {/* Dramatic Green-Black Thunderstorm Strike Overlay on Mode Activation */}
            {igniting && (
                <div className="fixed inset-0 z-50 overflow-hidden">
                    {/* Deep Storm Blackout Roll */}
                    <div
                        className="doom-storm-blackout absolute inset-0"
                        style={{
                            background:
                                "radial-gradient(circle at 72% 14%, rgba(4, 24, 14, 0.75) 0%, rgba(1, 5, 3, 0.96) 58%, #000 100%)",
                        }}
                    />

                    {/* Double-Strike Emerald Thunder Flash */}
                    <div
                        className="doom-lightning-flash absolute inset-0 mix-blend-screen"
                        style={{
                            background:
                                "radial-gradient(ellipse 75% 65% at 68% 12%, rgba(209, 250, 229, 0.75) 0%, rgba(34, 197, 94, 0.48) 34%, rgba(6, 78, 59, 0.22) 64%, transparent 82%)",
                        }}
                    />

                    {/* Expanding Emerald-Gold Shockwave Ring from Header Toggle */}
                    <div
                        className="doom-shockwave-ring absolute top-[4%] right-[12%] h-[52vmax] w-[52vmax] -translate-y-1/2 translate-x-1/2 rounded-full border-2 border-emerald-300/75 shadow-[0_0_90px_24px_rgba(34,197,94,0.45),inset_0_0_70px_rgba(234,179,8,0.22)]"
                    />

                    {/* Forked Jagged Emerald-White Lightning Bolts */}
                    <svg
                        viewBox="0 0 1200 800"
                        preserveAspectRatio="none"
                        className="doom-lightning-flash absolute inset-0 h-full w-full"
                        fill="none"
                    >
                        <defs>
                            <filter id="doom-bolt-glow" x="-30%" y="-30%" width="160%" height="160%">
                                <feGaussianBlur stdDeviation="7" result="blur" />
                                <feMerge>
                                    <feMergeNode in="blur" />
                                    <feMergeNode in="SourceGraphic" />
                                </feMerge>
                            </filter>
                        </defs>

                        {/* Primary Sky-Splitting Bolt */}
                        <g filter="url(#doom-bolt-glow)">
                            <path
                                d="M840 -10 L795 110 L835 135 L745 275 L790 298 L675 470 L712 492 L605 685 L580 810"
                                stroke="#22c55e"
                                strokeWidth="7"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                className="doom-bolt-path"
                                opacity="0.7"
                            />
                            <path
                                d="M840 -10 L795 110 L835 135 L745 275 L790 298 L675 470 L712 492 L605 685 L580 810"
                                stroke="#ecfdf5"
                                strokeWidth="2.6"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                className="doom-bolt-path"
                            />
                            {/* Secondary Branch */}
                            <path
                                d="M745 275 L645 360 L668 385 L555 510"
                                stroke="#4ade80"
                                strokeWidth="3.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                className="doom-bolt-path"
                                opacity="0.85"
                            />
                            <path
                                d="M745 275 L645 360 L668 385 L555 510"
                                stroke="#ffffff"
                                strokeWidth="1.4"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                className="doom-bolt-path"
                            />
                        </g>

                        {/* Left Horizon Counter-Strike Bolt */}
                        <g filter="url(#doom-bolt-glow)">
                            <path
                                d="M310 -10 L355 125 L312 155 L385 310 L345 340 L418 515"
                                stroke="#10b981"
                                strokeWidth="4.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                className="doom-bolt-path"
                                opacity="0.65"
                            />
                            <path
                                d="M310 -10 L355 125 L312 155 L385 310 L345 340 L418 515"
                                stroke="#d1fae5"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                className="doom-bolt-path"
                            />
                        </g>
                    </svg>
                </div>
            )}
        </div>
    );
}
