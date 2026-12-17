import { Pool } from "pg";
import pgvector from "pgvector/pg";
import { logger } from "@/app/lib/logger";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
    logger.error("DB", "DATABASE_URL environment variable is missing");
    throw new Error("DATABASE_URL is required");
}

interface DbRuntimeState {
    poolInitializedAt: string;
    connectCount: number;
    pgvectorRegistered: boolean;
    lastConnectedAt: string | null;
    lastError: string | null;
    lastErrorAt: string | null;
}

export interface DbStatusResult {
    connected: boolean;
    database: string | null;
    host: string;
    latencyMs: number;
    pgvectorInstalled: boolean;
    pgvectorVersion: string | null;
    tablesReady: boolean;
    documentsCount: number;
    chunksCount: number;
    pool: {
        totalCount: number;
        idleCount: number;
        waitingCount: number;
        connectCount: number;
        pgvectorRegistered: boolean;
        poolInitializedAt: string;
        lastConnectedAt: string | null;
        lastError: string | null;
        lastErrorAt: string | null;
    };
    checkedAt: string;
    error?: string;
}

function getSafeConnectionInfo(connStr: string): {
    host: string;
    port: string;
    database: string;
    sslMode: string;
} {
    try {
        const url = new URL(connStr);
        return {
            host: url.hostname || "unknown",
            port: url.port || "5432",
            database: url.pathname.replace(/^\//, "") || "postgres",
            sslMode: url.searchParams.get("sslmode") || "require(no-verify)",
        };
    } catch {
        return {
            host: "unknown",
            port: "5432",
            database: "unknown",
            sslMode: "unknown",
        };
    }
}

const safeConnInfo = getSafeConnectionInfo(connectionString);

const globalForDb = globalThis as typeof globalThis & {
    __pgPool?: Pool;
    __pgPoolState?: DbRuntimeState;
};

const dbState: DbRuntimeState =
    globalForDb.__pgPoolState ?? {
        poolInitializedAt: new Date().toISOString(),
        connectCount: 0,
        pgvectorRegistered: false,
        lastConnectedAt: null,
        lastError: null,
        lastErrorAt: null,
    };

globalForDb.__pgPoolState = dbState;

function createPool(): Pool {
    logger.info("DB", "Initializing PostgreSQL connection pool", {
        host: safeConnInfo.host,
        port: safeConnInfo.port,
        database: safeConnInfo.database,
        sslMode: safeConnInfo.sslMode,
    });

    const pool = new Pool({
        connectionString,
        ssl: { rejectUnauthorized: false },
    });

    pool.on("connect", async (client) => {
        dbState.connectCount += 1;
        dbState.lastConnectedAt = new Date().toISOString();

        logger.info("DB", "PostgreSQL client connected to pool", {
            connectionNumber: dbState.connectCount,
            totalCount: pool.totalCount,
            idleCount: pool.idleCount,
            waitingCount: pool.waitingCount,
        });

        try {
            await pgvector.registerTypes(client);
            dbState.pgvectorRegistered = true;
            logger.info("DB", "pgvector types registered on client", {
                connectionNumber: dbState.connectCount,
            });
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            dbState.pgvectorRegistered = false;
            dbState.lastError = `pgvector registration failed: ${message}`;
            dbState.lastErrorAt = new Date().toISOString();
            logger.warn("DB", "Failed to register pgvector types on client", {
                error: message,
            });
        }
    });

    pool.on("acquire", () => {
        logger.debug("DB", "Client acquired from pool", {
            totalCount: pool.totalCount,
            idleCount: pool.idleCount,
            waitingCount: pool.waitingCount,
        });
    });

    pool.on("remove", () => {
        logger.info("DB", "Client removed from pool", {
            totalCount: pool.totalCount,
            idleCount: pool.idleCount,
            waitingCount: pool.waitingCount,
        });
    });

    pool.on("error", (err) => {
        dbState.lastError = err.message;
        dbState.lastErrorAt = new Date().toISOString();
        logger.error("DB", "Unexpected PostgreSQL pool error", {
            error: err.message,
            totalCount: pool.totalCount,
            idleCount: pool.idleCount,
        });
    });

    return pool;
}

export const db: Pool = globalForDb.__pgPool ?? createPool();

if (process.env.NODE_ENV !== "production") {
    globalForDb.__pgPool = db;
}

export const toVectorSql = pgvector.toSql;

export async function checkDbStatus(): Promise<DbStatusResult> {
    const start = Date.now();
    const checkedAt = new Date().toISOString();

    logger.info("DB", "Running database connection and schema health check", {
        host: safeConnInfo.host,
        database: safeConnInfo.database,
    });

    try {
        const pingRes = await db.query<{
            database_name: string;
            server_time: string;
        }>("SELECT current_database() AS database_name, NOW()::text AS server_time");

        const database = pingRes.rows[0]?.database_name ?? safeConnInfo.database;

        const extRes = await db.query<{ extversion: string }>(
            "SELECT extversion FROM pg_extension WHERE extname = 'vector' LIMIT 1"
        );
        const pgvectorVersion = extRes.rows[0]?.extversion ?? null;
        const pgvectorInstalled = pgvectorVersion !== null;

        const tablesRes = await db.query<{
            docs_table: string | null;
            chunks_table: string | null;
        }>(
            "SELECT to_regclass('public.documents')::text AS docs_table, to_regclass('public.document_chunks')::text AS chunks_table"
        );

        const tablesReady = Boolean(
            tablesRes.rows[0]?.docs_table && tablesRes.rows[0]?.chunks_table
        );

        let documentsCount = 0;
        let chunksCount = 0;

        if (tablesReady) {
            const countsRes = await db.query<{
                documents_count: number;
                chunks_count: number;
            }>(`
                SELECT
                    (SELECT COUNT(*)::int FROM documents) AS documents_count,
                    (SELECT COUNT(*)::int FROM document_chunks) AS chunks_count
            `);
            documentsCount = countsRes.rows[0]?.documents_count ?? 0;
            chunksCount = countsRes.rows[0]?.chunks_count ?? 0;
        } else {
            logger.warn("DB", "Expected RAG tables are missing in database", {
                hasDocumentsTable: Boolean(tablesRes.rows[0]?.docs_table),
                hasDocumentChunksTable: Boolean(tablesRes.rows[0]?.chunks_table),
            });
        }

        const latencyMs = Date.now() - start;

        const status: DbStatusResult = {
            connected: true,
            database,
            host: safeConnInfo.host,
            latencyMs,
            pgvectorInstalled,
            pgvectorVersion,
            tablesReady,
            documentsCount,
            chunksCount,
            pool: {
                totalCount: db.totalCount,
                idleCount: db.idleCount,
                waitingCount: db.waitingCount,
                connectCount: dbState.connectCount,
                pgvectorRegistered: dbState.pgvectorRegistered,
                poolInitializedAt: dbState.poolInitializedAt,
                lastConnectedAt: dbState.lastConnectedAt,
                lastError: dbState.lastError,
                lastErrorAt: dbState.lastErrorAt,
            },
            checkedAt,
        };

        logger.info("DB", "Database health check passed", {
            database,
            latencyMs,
            pgvectorInstalled,
            pgvectorVersion,
            tablesReady,
            documentsCount,
            chunksCount,
            poolTotal: db.totalCount,
            poolIdle: db.idleCount,
        });

        return status;
    } catch (error) {
        const latencyMs = Date.now() - start;
        const message = error instanceof Error ? error.message : String(error);
        dbState.lastError = message;
        dbState.lastErrorAt = checkedAt;

        logger.error("DB", "Database health check failed", {
            host: safeConnInfo.host,
            database: safeConnInfo.database,
            latencyMs,
            error: message,
        });

        return {
            connected: false,
            database: safeConnInfo.database,
            host: safeConnInfo.host,
            latencyMs,
            pgvectorInstalled: false,
            pgvectorVersion: null,
            tablesReady: false,
            documentsCount: 0,
            chunksCount: 0,
            pool: {
                totalCount: db.totalCount,
                idleCount: db.idleCount,
                waitingCount: db.waitingCount,
                connectCount: dbState.connectCount,
                pgvectorRegistered: dbState.pgvectorRegistered,
                poolInitializedAt: dbState.poolInitializedAt,
                lastConnectedAt: dbState.lastConnectedAt,
                lastError: dbState.lastError,
                lastErrorAt: dbState.lastErrorAt,
            },
            checkedAt,
            error: message,
        };
    }
}
