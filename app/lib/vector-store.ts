import { db } from "@/app/lib/db";
import type { DocumentChunk } from "@/app/lib/chunker";
import { logger } from "@/app/lib/logger";

export interface StoreDocumentChunksInput {
    fileName: string;
    totalPages: number;
    chunks: DocumentChunk[];
    vectors: number[][];
}

export interface StoredDocumentResult {
    documentId: string;
    insertedChunksCount: number;
}

export interface SimilarChunkResult {
    id: string;
    documentId: string;
    fileName: string;
    chunkIndex: number;
    pageNumber: number | null;
    content: string;
    similarity: number;
    metadata: Record<string, unknown>;
}

export interface IndexedDocumentSummary {
    id: string;
    fileName: string;
    totalPages: number;
    chunksCount: number;
    createdAt: string | null;
}

function toPgVectorLiteral(vector: number[]): string {
    return `[${vector.join(",")}]`;
}

export async function storeDocumentWithChunks({
    fileName,
    totalPages,
    chunks,
    vectors,
}: StoreDocumentChunksInput): Promise<StoredDocumentResult> {
    if (chunks.length === 0 || chunks.length !== vectors.length) {
        throw new Error("Chunks and vectors must be non-empty and equal in length");
    }

    const start = Date.now();
    logger.info("VECTOR-STORE", "Acquiring DB client to store document and chunks", {
        fileName,
        totalPages,
        chunksCount: chunks.length,
        vectorDimensions: vectors[0]?.length ?? 0,
    });

    const client = await db.connect();

    try {
        await client.query("BEGIN");
        logger.debug("VECTOR-STORE", "Database transaction started", { fileName });

        const docRes = await client.query<{ id: string }>(
            `INSERT INTO documents (file_name, total_pages)
             VALUES ($1, $2)
             RETURNING id::text AS id`,
            [fileName, totalPages]
        );

        const documentId = docRes.rows[0]?.id;
        if (!documentId) {
            throw new Error("Failed to insert document record");
        }

        logger.info("VECTOR-STORE", "Inserted parent document row", {
            documentId,
            fileName,
            totalPages,
        });

        const batchSize = 200;
        let inserted = 0;

        for (let offset = 0; offset < chunks.length; offset += batchSize) {
            const chunkSlice = chunks.slice(offset, offset + batchSize);
            const values: unknown[] = [];
            const placeholders: string[] = [];

            chunkSlice.forEach((chunk, idx) => {
                const globalIdx = offset + idx;
                const base = idx * 5;
                placeholders.push(
                    `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}::jsonb, $${base + 5}::vector)`
                );
                values.push(
                    documentId,
                    chunk.metadata.chunkIndex,
                    chunk.content,
                    JSON.stringify({
                        ...chunk.metadata,
                        fileName,
                    }),
                    toPgVectorLiteral(vectors[globalIdx])
                );
            });

            await client.query(
                `INSERT INTO document_chunks (document_id, chunk_index, content, metadata, embedding)
                 VALUES ${placeholders.join(", ")}`,
                values
            );

            inserted += chunkSlice.length;
            logger.debug("VECTOR-STORE", "Inserted chunk batch", {
                documentId,
                insertedSoFar: inserted,
                totalChunks: chunks.length,
            });
        }

        await client.query("COMMIT");

        logger.info("VECTOR-STORE", "Committed document and vector chunks transaction", {
            documentId,
            fileName,
            insertedChunksCount: chunks.length,
            durationMs: Date.now() - start,
        });

        return {
            documentId,
            insertedChunksCount: chunks.length,
        };
    } catch (error) {
        await client.query("ROLLBACK");
        logger.error("VECTOR-STORE", "Rolled back vector store transaction due to error", {
            fileName,
            error: error instanceof Error ? error.message : String(error),
            durationMs: Date.now() - start,
        });
        throw error;
    } finally {
        client.release();
        logger.debug("VECTOR-STORE", "Released DB client back to pool", { fileName });
    }
}

export async function searchSimilarChunks({
    queryVector,
    topK = 5,
    documentIds,
}: {
    queryVector: number[];
    topK?: number;
    documentIds?: string[];
}): Promise<SimilarChunkResult[]> {
    const start = Date.now();
    const limit = Math.max(1, Math.min(topK, 20));
    const vectorLiteral = toPgVectorLiteral(queryVector);
    const hasFilter = Array.isArray(documentIds) && documentIds.length > 0;

    logger.info("VECTOR-STORE", "Executing pgvector top-K similarity search", {
        topK: limit,
        vectorDimensions: queryVector.length,
        filteredDocumentIds: hasFilter ? documentIds : "all",
    });

    const params: unknown[] = [vectorLiteral, limit];
    const whereClause = hasFilter
        ? (() => {
              params.push(documentIds);
              return `WHERE dc.document_id::text = ANY($3::text[])`;
          })()
        : "";

    const sql = `
        SELECT
            dc.id::text AS id,
            dc.document_id::text AS document_id,
            d.file_name,
            dc.chunk_index,
            dc.content,
            dc.metadata,
            (1 - (dc.embedding <=> $1::vector))::float8 AS similarity
        FROM document_chunks dc
        JOIN documents d ON d.id = dc.document_id
        ${whereClause}
        ORDER BY dc.embedding <=> $1::vector ASC
        LIMIT $2
    `;

    const res = await db.query<{
        id: string;
        document_id: string;
        file_name: string;
        chunk_index: number;
        content: string;
        metadata: Record<string, unknown> | null;
        similarity: number;
    }>(sql, params);

    const results: SimilarChunkResult[] = res.rows.map((row) => {
        const meta = row.metadata ?? {};
        const pageNumber =
            typeof meta.pageNumber === "number" ? meta.pageNumber : null;

        return {
            id: row.id,
            documentId: row.document_id,
            fileName: row.file_name,
            chunkIndex: row.chunk_index,
            pageNumber,
            content: row.content,
            similarity: Number.isFinite(row.similarity) ? row.similarity : 0,
            metadata: meta,
        };
    });

    logger.info("VECTOR-STORE", "Completed top-K similarity search", {
        matchedCount: results.length,
        topScore: results[0]?.similarity ? Number(results[0].similarity.toFixed(4)) : null,
        matches: results.map((r) => ({
            fileName: r.fileName,
            page: r.pageNumber,
            chunkIndex: r.chunkIndex,
            similarity: Number(r.similarity.toFixed(4)),
        })),
        durationMs: Date.now() - start,
    });

    return results;
}

export async function listDocuments(): Promise<IndexedDocumentSummary[]> {
    const start = Date.now();
    logger.info("VECTOR-STORE", "Fetching indexed documents list");

    const res = await db.query<{
        id: string;
        file_name: string;
        total_pages: number;
        chunks_count: number;
        created_at: string | null;
    }>(`
        SELECT
            d.id::text AS id,
            d.file_name,
            d.total_pages,
            COUNT(dc.id)::int AS chunks_count,
            to_jsonb(d)->>'created_at' AS created_at
        FROM documents d
        LEFT JOIN document_chunks dc ON dc.document_id = d.id
        GROUP BY d.id, d.file_name, d.total_pages
        ORDER BY COALESCE(to_jsonb(d)->>'created_at', d.id::text) DESC
    `);

    const docs = res.rows.map((row) => ({
        id: row.id,
        fileName: row.file_name,
        totalPages: row.total_pages,
        chunksCount: row.chunks_count,
        createdAt: row.created_at,
    }));

    logger.info("VECTOR-STORE", "Fetched indexed documents list", {
        documentsCount: docs.length,
        durationMs: Date.now() - start,
    });

    return docs;
}

export async function deleteDocument(documentId: string): Promise<boolean> {
    const start = Date.now();
    logger.info("VECTOR-STORE", "Deleting document and its vector chunks", {
        documentId,
    });

    const client = await db.connect();

    try {
        await client.query("BEGIN");
        await client.query(
            `DELETE FROM document_chunks WHERE document_id::text = $1`,
            [documentId]
        );
        const docRes = await client.query(
            `DELETE FROM documents WHERE id::text = $1 RETURNING id::text AS id`,
            [documentId]
        );
        await client.query("COMMIT");

        const deleted = (docRes.rowCount ?? 0) > 0;
        logger.info("VECTOR-STORE", "Completed document deletion", {
            documentId,
            deleted,
            durationMs: Date.now() - start,
        });
        return deleted;
    } catch (error) {
        await client.query("ROLLBACK");
        logger.error("VECTOR-STORE", "Failed to delete document", {
            documentId,
            error: error instanceof Error ? error.message : String(error),
            durationMs: Date.now() - start,
        });
        throw error;
    } finally {
        client.release();
    }
}
