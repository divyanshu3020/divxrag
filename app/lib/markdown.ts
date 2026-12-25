import { logger } from "@/app/lib/logger";

export interface MarkdownSection {
    sectionNumber: number;
    sectionTitle: string;
    text: string;
}

export interface ExtractedMarkdownResult {
    text: string;
    sections: MarkdownSection[];
    totalSections: number;
}

function stripYamlFrontmatter(raw: string): string {
    const normalized = raw.replace(/\r\n/g, "\n");
    if (!normalized.startsWith("---\n")) {
        return normalized;
    }
    const endIdx = normalized.indexOf("\n---\n", 4);
    if (endIdx === -1) {
        return normalized;
    }
    return normalized.slice(endIdx + 5);
}

/**
 * Extracts logical sections from a Markdown buffer by splitting on headings (# to ###),
 * while stripping YAML frontmatter and rejecting binary payloads.
 */
export function extractMarkdownSections(
    data: Buffer | Uint8Array,
    fileName = "document.md"
): ExtractedMarkdownResult {
    const start = Date.now();
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);

    // Reject binary files masquerading as .md
    for (let i = 0; i < Math.min(bytes.byteLength, 8192); i++) {
        if (bytes[i] === 0) {
            throw new Error("Invalid Markdown file: binary content detected.");
        }
    }

    const decoded = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    const body = stripYamlFrontmatter(decoded).trim();

    if (!body) {
        return {
            text: "",
            sections: [],
            totalSections: 0,
        };
    }

    const lines = body.split("\n");
    const sections: MarkdownSection[] = [];
    let currentTitle = "Introduction";
    let currentLines: string[] = [];
    let inCodeFence = false;

    const flushSection = () => {
        const content = currentLines.join("\n").trim();
        if (content.length > 0) {
            sections.push({
                sectionNumber: sections.length + 1,
                sectionTitle: currentTitle,
                text: content,
            });
        }
        currentLines = [];
    };

    for (const line of lines) {
        if (/^```/.test(line.trimStart())) {
            inCodeFence = !inCodeFence;
            currentLines.push(line);
            continue;
        }

        if (!inCodeFence) {
            const headingMatch = line.match(/^#{1,3}\s+(.+?)\s*#*$/);
            if (headingMatch) {
                flushSection();
                currentTitle = headingMatch[1].trim();
                currentLines.push(line);
                continue;
            }
        }

        currentLines.push(line);
    }

    flushSection();

    const fullText = sections.map((s) => s.text).join("\n\n");

    logger.info("INGEST", "Completed Markdown section extraction", {
        fileName,
        totalSections: sections.length,
        totalCharacters: fullText.length,
        durationMs: Date.now() - start,
    });

    return {
        text: fullText,
        sections,
        totalSections: sections.length,
    };
}
