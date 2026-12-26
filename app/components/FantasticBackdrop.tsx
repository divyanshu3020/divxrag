"use client";

import { useEffect, useRef } from "react";

interface FantasticBackdropProps {
    active: boolean;
    hasMessages: boolean;
    isStreaming: boolean;
    igniting: boolean;
}

interface CosmicCloud {
    x: number;
    y: number;
    radius: number;
    vx: number;
    vy: number;
    alpha: number;
    phase: number;
    tone: "cerulean" | "cobalt" | "solar";
}

interface StarParticle {
    x: number;
    y: number;
    size: number;
    vy: number;
    vx: number;
    alpha: number;
    phase: number;
    warm: boolean;
}

export function FourEmblemIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 24 24"
            className={className}
            fill="none"
            aria-hidden="true"
        >
            <circle
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="1.9"
            />
            <path
                d="M13.8 17.2V14.4H7.6V12.5L13.1 5.6H15.7V12.6H17.3V14.4H15.7V17.2H13.8ZM9.9 12.6H13.8V7.8L9.9 12.6Z"
                fill="currentColor"
            />
        </svg>
    );
}

const SUNBURST_RAYS = Array.from({ length: 18 }, (_, i) => i * 20);

export function FantasticBackdrop({
    active,
    hasMessages,
    isStreaming,
    igniting,
}: FantasticBackdropProps) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const streamingRef = useRef(isStreaming);
    const ignitingRef = useRef(igniting);

    useEffect(() => {
        streamingRef.current = isStreaming;
    }, [isStreaming]);

    useEffect(() => {
        ignitingRef.current = igniting;
    }, [igniting]);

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

        const clouds: CosmicCloud[] = Array.from({ length: 22 }, (_, i) => ({
            x: Math.random() * width,
            y: Math.random() * height,
            radius: 150 + Math.random() * 230,
            vx: (Math.random() - 0.5) * 0.36,
            vy: -(0.16 + Math.random() * 0.34),
            alpha: 0.045 + Math.random() * 0.06,
            phase: Math.random() * Math.PI * 2,
            tone: i % 5 === 0 ? "solar" : i % 2 === 0 ? "cerulean" : "cobalt",
        }));

        const stars: StarParticle[] = Array.from({ length: 50 }, (_, i) => ({
            x: Math.random() * width,
            y: Math.random() * height,
            size: 0.7 + Math.random() * 1.9,
            vy: -(0.24 + Math.random() * 0.68),
            vx: (Math.random() - 0.5) * 0.28,
            alpha: 0.25 + Math.random() * 0.65,
            phase: Math.random() * Math.PI * 2,
            warm: i % 4 === 0,
        }));

        let tick = 0;

        const renderFrame = () => {
            tick += 0.014;
            const speedBoost = ignitingRef.current
                ? 3.1
                : streamingRef.current
                  ? 1.85
                  : 1;

            ctx.clearRect(0, 0, width, height);

            for (const cloud of clouds) {
                cloud.x += (cloud.vx + Math.sin(tick + cloud.phase) * 0.26) * speedBoost;
                cloud.y += cloud.vy * speedBoost;

                if (cloud.y + cloud.radius < -70) {
                    cloud.y = height + cloud.radius + 45;
                    cloud.x = Math.random() * width;
                }
                if (cloud.x - cloud.radius > width + 70) cloud.x = -cloud.radius;
                if (cloud.x + cloud.radius < -70) cloud.x = width + cloud.radius;

                const grad = ctx.createRadialGradient(
                    cloud.x,
                    cloud.y,
                    cloud.radius * 0.08,
                    cloud.x,
                    cloud.y,
                    cloud.radius
                );

                const boostedAlpha =
                    cloud.alpha * (ignitingRef.current ? 1.55 : streamingRef.current ? 1.25 : 1);

                if (cloud.tone === "cerulean") {
                    grad.addColorStop(0, `rgba(56, 189, 248, ${boostedAlpha})`);
                    grad.addColorStop(0.55, `rgba(14, 116, 144, ${boostedAlpha * 0.45})`);
                    grad.addColorStop(1, "rgba(2, 6, 17, 0)");
                } else if (cloud.tone === "cobalt") {
                    grad.addColorStop(0, `rgba(59, 130, 246, ${boostedAlpha * 0.85})`);
                    grad.addColorStop(0.55, `rgba(30, 58, 138, ${boostedAlpha * 0.48})`);
                    grad.addColorStop(1, "rgba(2, 6, 17, 0)");
                } else {
                    grad.addColorStop(0, `rgba(251, 191, 36, ${boostedAlpha * 0.72})`);
                    grad.addColorStop(0.5, `rgba(249, 115, 22, ${boostedAlpha * 0.28})`);
                    grad.addColorStop(1, "rgba(2, 6, 17, 0)");
                }

                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(cloud.x, cloud.y, cloud.radius, 0, Math.PI * 2);
                ctx.fill();
            }

            for (const star of stars) {
                star.x +=
                    (star.vx + Math.sin(tick * 1.5 + star.phase) * 0.26) * speedBoost;
                star.y += star.vy * speedBoost;

                if (star.y < -12) {
                    star.y = height + 12;
                    star.x = Math.random() * width;
                }
                if (star.x > width + 10) star.x = -10;
                if (star.x < -10) star.x = width + 10;

                const twinkle = 0.58 + 0.42 * Math.sin(tick * 3.8 + star.phase);
                const alpha = Math.min(1, star.alpha * twinkle);

                ctx.save();
                ctx.fillStyle = star.warm
                    ? `rgba(253, 230, 138, ${alpha})`
                    : `rgba(125, 211, 252, ${alpha})`;
                ctx.shadowBlur = star.warm ? 10 : 12;
                ctx.shadowColor = star.warm
                    ? "rgba(251, 191, 36, 0.75)"
                    : "rgba(56, 189, 248, 0.85)";
                ctx.beginPath();
                ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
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
            {/* Moving Multi-Stop Cosmic Cerulean & Solar Nebulae */}
            <div
                className="doom-aurora-a absolute -top-1/4 -right-1/6 h-[86vh] w-[76vw] rounded-full blur-3xl"
                style={{
                    background:
                        "radial-gradient(circle at 46% 44%, rgba(56, 189, 248, 0.24), rgba(30, 64, 175, 0.2) 45%, rgba(251, 191, 36, 0.09) 70%, transparent 82%)",
                }}
            />
            <div
                className="doom-aurora-b absolute -bottom-1/4 -left-1/6 h-[80vh] w-[74vw] rounded-full blur-3xl"
                style={{
                    background:
                        "radial-gradient(circle at 50% 50%, rgba(14, 165, 233, 0.2), rgba(249, 115, 22, 0.1) 48%, rgba(2, 6, 17, 0.65) 78%)",
                }}
            />

            {/* Subtle Retro-Futuristic Orbital Rings & Iconic Geometric 4 Crest */}
            <div
                className={[
                    "absolute inset-0 flex items-center justify-center overflow-hidden transition-opacity duration-700 lg:pl-80",
                    hasMessages ? "opacity-[0.11]" : "opacity-[0.24]",
                ].join(" ")}
            >
                <div className="relative flex h-[620px] w-[620px] items-center justify-center">
                    {/* Retro Sunburst Rays */}
                    <svg
                        viewBox="0 0 600 600"
                        className="f4-orbit-ccw absolute inset-0 h-full w-full opacity-45"
                        fill="none"
                    >
                        {SUNBURST_RAYS.map((angle) => (
                            <line
                                key={angle}
                                x1="300"
                                y1="300"
                                x2="300"
                                y2="20"
                                stroke="url(#f4SunRay)"
                                strokeWidth="1.2"
                                transform={`rotate(${angle} 300 300)`}
                            />
                        ))}
                        <defs>
                            <linearGradient id="f4SunRay" x1="300" y1="300" x2="300" y2="20" gradientUnits="userSpaceOnUse">
                                <stop offset="0%" stopColor="#fde68a" stopOpacity="0" />
                                <stop offset="45%" stopColor="#7dd3fc" stopOpacity="0.45" />
                                <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
                            </linearGradient>
                        </defs>
                    </svg>

                    {/* Atomic Orbital Ellipses */}
                    <svg
                        viewBox="0 0 600 600"
                        className="f4-orbit-cw absolute inset-0 h-full w-full"
                        fill="none"
                    >
                        <ellipse
                            cx="300"
                            cy="300"
                            rx="255"
                            ry="96"
                            stroke="rgba(125, 211, 252, 0.35)"
                            strokeWidth="1.4"
                            transform="rotate(-24 300 300)"
                        />
                        <ellipse
                            cx="300"
                            cy="300"
                            rx="255"
                            ry="96"
                            stroke="rgba(253, 230, 138, 0.28)"
                            strokeWidth="1.4"
                            transform="rotate(28 300 300)"
                        />
                        <circle
                            cx="118"
                            cy="214"
                            r="5"
                            fill="#38bdf8"
                        />
                        <circle
                            cx="486"
                            cy="390"
                            r="4.5"
                            fill="#fbbf24"
                        />
                        <circle
                            cx="442"
                            cy="196"
                            r="3.5"
                            fill="#fb923c"
                        />
                    </svg>

                    {/* Center Geometric 4 Circle */}
                    <svg
                        viewBox="0 0 240 240"
                        className="h-56 w-56 drop-shadow-[0_0_32px_rgba(56,189,248,0.38)] sm:h-64 sm:w-64"
                        fill="none"
                    >
                        <circle
                            cx="120"
                            cy="120"
                            r="98"
                            stroke="rgba(186, 230, 253, 0.42)"
                            strokeWidth="5"
                        />
                        <circle
                            cx="120"
                            cy="120"
                            r="84"
                            stroke="rgba(253, 230, 138, 0.24)"
                            strokeWidth="1.5"
                        />
                        <path
                            d="M138 176V146H74V125L131 56H158V127H175V146H158V176H138ZM98 127H138V79L98 127Z"
                            fill="rgba(186, 230, 253, 0.34)"
                            stroke="rgba(224, 242, 254, 0.52)"
                            strokeWidth="2"
                        />
                    </svg>
                </div>
            </div>

            {/* Volumetric Cosmic Clouds + Stardust Canvas */}
            <canvas
                ref={canvasRef}
                className="absolute inset-0 h-full w-full opacity-95"
            />

            {/* Balanced Midnight Vignette */}
            <div
                className="absolute inset-0 transition-opacity duration-500"
                style={{
                    opacity: hasMessages ? 0.72 : 0.42,
                    background:
                        "radial-gradient(ellipse 72% 76% at 56% 48%, rgba(3, 10, 24, 0.52) 0%, rgba(2, 7, 18, 0.76) 66%, rgba(1, 4, 12, 0.92) 100%)",
                }}
            />

            {/* Dramatic Cosmic Hyperspace & Sunburst Transition on Activation */}
            {igniting && (
                <div className="fixed inset-0 z-50 overflow-hidden lg:pl-80">
                    <div
                        className="f4-cosmic-flash absolute inset-0"
                        style={{
                            background:
                                "radial-gradient(circle at 58% 50%, rgba(186, 230, 253, 0.52) 0%, rgba(14, 165, 233, 0.36) 28%, rgba(251, 191, 36, 0.14) 52%, rgba(2, 6, 17, 0.92) 85%)",
                        }}
                    />

                    {/* Centered on the chat window (matching the background 4 crest) */}
                    <div className="relative flex h-full w-full items-center justify-center">
                        {/* Expanding Retro-Cosmic Sunburst */}
                        <svg
                            viewBox="0 0 800 800"
                            className="f4-sunburst-expand absolute h-[120vmax] w-[120vmax]"
                            fill="none"
                        >
                            {SUNBURST_RAYS.map((angle) => (
                                <line
                                    key={angle}
                                    x1="400"
                                    y1="400"
                                    x2="400"
                                    y2="0"
                                    stroke={angle % 40 === 0 ? "rgba(253,230,138,0.6)" : "rgba(125,211,252,0.55)"}
                                    strokeWidth="2.2"
                                    transform={`rotate(${angle} 400 400)`}
                                />
                            ))}
                        </svg>

                        {/* Expanding Cosmic 4 Shockwave Emblem */}
                        <div className="f4-emblem-bloom relative flex items-center justify-center">
                            <div className="absolute h-80 w-80 rounded-full border-2 border-sky-300/65 shadow-[0_0_90px_18px_rgba(56,189,248,0.45),inset_0_0_60px_rgba(253,230,138,0.22)]" />
                            <FourEmblemIcon className="h-40 w-40 text-sky-100 drop-shadow-[0_0_32px_rgba(125,211,252,0.9)]" />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
