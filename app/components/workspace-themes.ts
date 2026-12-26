import type { WorkspaceTheme } from "@/app/lib/rag-types";

export interface DbHealthResponse {
    connected: boolean;
    latencyMs: number;
    tablesReady: boolean;
    documentsCount: number;
    chunksCount: number;
    error?: string;
}

export interface IndexedDocument {
    id: string;
    fileName: string;
    totalPages: number;
    chunksCount: number;
    createdAt: string | null;
}

export interface WorkspaceThemeStyleSet {
    sidebar: string;
    closeBtn: string;
    statusCard: string;
    statusDotGlow: string;
    statusText: string;
    refreshBtn: string;
    statusDivider: string;
    sectionLabel: string;
    allBtn: string;
    docSelected: string;
    docIdle: string;
    docMeta: string;
    header: string;
    mobileLibBtn: string;
    scopeMuted: string;
    scopeValue: string;
    depthTrigger: string;
    depthLabelMuted: string;
    depthNumber: string;
    depthMenu: string;
    depthOptionActive: string;
    depthOptionIdle: string;
    newChatBtn: string;
    heroLead: string;
    heroAccent: string;
    starterChip: string;
    emptyHint: string;
    mobileUploadBtn: string;
    userBubble: string;
    sourcesToggle: string;
    sourcesTime: string;
    sourceCard: string;
    sourceTitle: string;
    sourceMatch: string;
    thinking: string;
    composer: string;
    sendBtn: string;
}

export const WORKSPACE_THEME_STYLES: Record<WorkspaceTheme, WorkspaceThemeStyleSet> = {
    default: {
        sidebar: "border-white/[0.06] bg-[#090c14]/95 lg:bg-black/25",
        closeBtn: "bg-white/[0.06] text-zinc-300 hover:bg-white/[0.1] hover:text-white",
        statusCard: "bg-white/[0.03]",
        statusDotGlow: "",
        statusText: "text-zinc-300",
        refreshBtn: "text-zinc-500 hover:text-zinc-200",
        statusDivider: "border-white/[0.06] text-zinc-400",
        sectionLabel: "text-zinc-500",
        allBtn: "text-zinc-400 hover:text-white",
        docSelected: "bg-white/[0.09] text-white",
        docIdle: "text-zinc-300 hover:bg-white/[0.04]",
        docMeta: "text-zinc-500",
        header: "border-white/[0.06]",
        mobileLibBtn: "bg-white/[0.06] text-zinc-200 hover:bg-white/[0.1]",
        scopeMuted: "text-zinc-400",
        scopeValue: "text-zinc-200",
        depthTrigger: "bg-white/[0.05] text-zinc-300 hover:bg-white/[0.09] hover:text-white",
        depthLabelMuted: "text-zinc-500",
        depthNumber: "text-zinc-400",
        depthMenu: "bg-[#0e131e]/95 ring-1 ring-white/[0.08]",
        depthOptionActive: "bg-white/[0.1] text-white",
        depthOptionIdle: "text-zinc-300 hover:bg-white/[0.05] hover:text-white",
        newChatBtn: "bg-white/[0.05] text-zinc-300 hover:bg-white/[0.09] hover:text-white",
        heroLead: "text-zinc-400",
        heroAccent: "italic text-zinc-400",
        starterChip: "bg-white/[0.04] text-zinc-300 hover:bg-white/[0.09] hover:text-white",
        emptyHint: "text-zinc-500",
        mobileUploadBtn: "bg-white/[0.07] text-zinc-200 hover:bg-white/[0.12]",
        userBubble: "bg-white/[0.08] ring-1 ring-white/[0.08]",
        sourcesToggle: "text-zinc-400 hover:text-zinc-200",
        sourcesTime: "text-zinc-500",
        sourceCard: "bg-white/[0.03]",
        sourceTitle: "text-zinc-200",
        sourceMatch: "text-zinc-400",
        thinking: "text-zinc-400",
        composer: "bg-white/[0.045] focus-within:bg-white/[0.065]",
        sendBtn: "bg-zinc-100 text-zinc-950 hover:bg-white",
    },
    doomsday: {
        sidebar: "border-emerald-500/20 bg-[#030906]/92 lg:bg-[#030a06]/65",
        closeBtn: "bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25",
        statusCard: "bg-emerald-950/35 ring-1 ring-emerald-500/20",
        statusDotGlow: "shadow-[0_0_10px_rgba(74,222,128,0.95)]",
        statusText: "text-emerald-100/90",
        refreshBtn: "text-emerald-400/70 hover:text-emerald-200",
        statusDivider: "border-emerald-500/20 text-emerald-300/75",
        sectionLabel: "text-emerald-400/65",
        allBtn: "text-emerald-300 hover:text-white",
        docSelected: "bg-emerald-500/18 text-emerald-100 ring-1 ring-emerald-400/35",
        docIdle: "text-zinc-300 hover:bg-emerald-500/10",
        docMeta: "text-emerald-400/60",
        header: "border-emerald-500/18 bg-[#020704]/45 backdrop-blur-md",
        mobileLibBtn: "bg-emerald-500/15 text-emerald-100 ring-1 ring-emerald-500/25 hover:bg-emerald-500/25",
        scopeMuted: "text-emerald-400/75",
        scopeValue: "text-emerald-100",
        depthTrigger: "bg-emerald-950/60 text-emerald-200 ring-1 ring-emerald-500/25 hover:bg-emerald-900/60 hover:text-white",
        depthLabelMuted: "text-emerald-400/70",
        depthNumber: "text-emerald-300",
        depthMenu: "bg-[#040c08]/95 ring-1 ring-emerald-500/30",
        depthOptionActive: "bg-emerald-500/20 text-emerald-100",
        depthOptionIdle: "text-zinc-300 hover:bg-emerald-500/10 hover:text-emerald-100",
        newChatBtn: "bg-emerald-950/60 text-emerald-200 ring-1 ring-emerald-500/25 hover:bg-emerald-900/60 hover:text-white",
        heroLead: "text-zinc-300/85",
        heroAccent: "doom-shimmer-bg bg-gradient-to-r from-emerald-400 via-emerald-200 to-amber-200 bg-clip-text italic text-transparent",
        starterChip: "bg-[#05120b]/80 text-emerald-100/90 ring-1 ring-emerald-500/25 backdrop-blur-md hover:-translate-y-0.5 hover:bg-emerald-950/90 hover:text-white hover:ring-emerald-400/55 hover:shadow-[0_6px_22px_-6px_rgba(34,197,94,0.5)] active:translate-y-0",
        emptyHint: "text-emerald-300/70",
        mobileUploadBtn: "bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-400/40 hover:bg-emerald-500/30",
        userBubble: "bg-[#061810]/85 ring-1 ring-emerald-400/25 shadow-[0_8px_24px_-12px_rgba(16,185,129,0.3)]",
        sourcesToggle: "text-emerald-400/80 hover:text-emerald-200",
        sourcesTime: "text-emerald-500/70",
        sourceCard: "bg-[#05110b]/85 ring-1 ring-emerald-500/20",
        sourceTitle: "text-emerald-100",
        sourceMatch: "text-emerald-400",
        thinking: "text-emerald-300/85",
        composer: "bg-[#040c08]/85 ring-1 ring-emerald-500/25 focus-within:bg-[#05120b]/90 focus-within:ring-emerald-400/55 focus-within:shadow-[0_0_32px_-8px_rgba(16,185,129,0.5)]",
        sendBtn: "doom-shimmer-bg bg-gradient-to-r from-emerald-400 via-emerald-300 to-amber-200 text-black shadow-[0_0_18px_-4px_rgba(52,211,153,0.65)] hover:brightness-110",
    },
    fantastic: {
        sidebar: "border-sky-400/20 bg-[#030916]/92 lg:bg-[#040b19]/65",
        closeBtn: "bg-sky-400/15 text-sky-100 hover:bg-sky-400/25",
        statusCard: "bg-sky-950/35 ring-1 ring-sky-400/20",
        statusDotGlow: "shadow-[0_0_10px_rgba(56,189,248,0.95)]",
        statusText: "text-sky-100/90",
        refreshBtn: "text-sky-300/70 hover:text-sky-100",
        statusDivider: "border-sky-400/20 text-sky-200/75",
        sectionLabel: "text-sky-300/65",
        allBtn: "text-sky-300 hover:text-white",
        docSelected: "bg-sky-500/18 text-sky-50 ring-1 ring-sky-400/40",
        docIdle: "text-zinc-300 hover:bg-sky-500/10",
        docMeta: "text-sky-300/65",
        header: "border-sky-400/18 bg-[#020712]/45 backdrop-blur-md",
        mobileLibBtn: "bg-sky-400/15 text-sky-100 ring-1 ring-sky-400/25 hover:bg-sky-400/25",
        scopeMuted: "text-sky-300/75",
        scopeValue: "text-sky-50",
        depthTrigger: "bg-sky-950/60 text-sky-100 ring-1 ring-sky-400/25 hover:bg-sky-900/60 hover:text-white",
        depthLabelMuted: "text-sky-300/70",
        depthNumber: "text-amber-200",
        depthMenu: "bg-[#040b1a]/95 ring-1 ring-sky-400/30",
        depthOptionActive: "bg-sky-500/20 text-sky-50",
        depthOptionIdle: "text-zinc-300 hover:bg-sky-500/10 hover:text-sky-100",
        newChatBtn: "bg-sky-950/60 text-sky-100 ring-1 ring-sky-400/25 hover:bg-sky-900/60 hover:text-white",
        heroLead: "text-zinc-200/85",
        heroAccent: "doom-shimmer-bg bg-gradient-to-r from-sky-300 via-cyan-100 to-amber-200 bg-clip-text italic text-transparent",
        starterChip: "bg-[#051024]/80 text-sky-100/90 ring-1 ring-sky-400/25 backdrop-blur-md hover:-translate-y-0.5 hover:bg-sky-950/90 hover:text-white hover:ring-sky-300/60 hover:shadow-[0_6px_22px_-6px_rgba(56,189,248,0.5)] active:translate-y-0",
        emptyHint: "text-sky-200/75",
        mobileUploadBtn: "bg-sky-500/20 text-sky-100 ring-1 ring-sky-300/40 hover:bg-sky-500/30",
        userBubble: "bg-[#071833]/85 ring-1 ring-sky-400/30 shadow-[0_8px_24px_-12px_rgba(56,189,248,0.35)]",
        sourcesToggle: "text-sky-300/85 hover:text-sky-100",
        sourcesTime: "text-sky-400/70",
        sourceCard: "bg-[#040d1e]/85 ring-1 ring-sky-400/20",
        sourceTitle: "text-sky-100",
        sourceMatch: "text-amber-200",
        thinking: "text-sky-200/85",
        composer: "bg-[#040b19]/85 ring-1 ring-sky-400/25 focus-within:bg-[#061126]/90 focus-within:ring-sky-300/60 focus-within:shadow-[0_0_32px_-8px_rgba(56,189,248,0.5)]",
        sendBtn: "doom-shimmer-bg bg-gradient-to-r from-sky-300 via-cyan-100 to-amber-200 text-slate-950 shadow-[0_0_18px_-4px_rgba(56,189,248,0.65)] hover:brightness-110",
    },
};

export const STARTER_PROMPTS = [
    "Summarize the main points of this document.",
    "List the key skills and experience mentioned.",
    "What projects, dates, or milestones stand out?",
] as const;
