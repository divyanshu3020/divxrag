import type { UIMessage } from "ai";

export interface RagSourceCitation {
    id: string;
    documentId: string;
    fileName: string;
    pageNumber: number | null;
    sectionTitle?: string | null;
    chunkIndex: number;
    similarity: number;
    excerpt: string;
}

export interface RagMessageMetadata {
    sources?: RagSourceCitation[];
    topK?: number;
    model?: string;
    retrievalDurationMs?: number;
}

export type RagUIMessage = UIMessage<RagMessageMetadata>;

export type WorkspaceTheme = "default" | "doomsday" | "fantastic";
