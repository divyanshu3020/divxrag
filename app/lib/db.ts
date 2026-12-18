import { Client, Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";
import pgvector from "pgvector/pg";
import { logger } from "@/app/lib/logger";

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

function isWorkersRuntime(): boolean {
    if (typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers") {
        return true;
    }
    return typeof (globalThis as Record<string, unknown>).WebSocketPair !== "undefined";
}

function getSafeConnectionInfo(connStr: string | undefined): {
    host: string;
    port: string;
    database: string;
    sslMode: string;
} {
    if (!connStr) {
        return {
            host: "unconfigured",
            port: "5432",
            database: "unknown",
            sslMode: "unknown",
        };
    }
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

async function resolveDatabaseConfig(): Promise<{
    connectionString: string;
    isHyperdrive: boolean;
}> {
    if (isWorkersRuntime()) {
        try {
            const { getCloudflareContext } = await import("@opennextjs/cloudflare");
            const ctx = await getCloudflareContext({ async: true });
            const envObj = ctx.env as unknown as Record<string, unknown>;
            const hyperdrive = envObj.HYPERDRIVE as { connectionString?: string } | undefined;
            if (hyperdrive?.connectionString) {
                return { connectionString: hyperdrive.connectionString, isHyperdrive: true };
            }
            const cfDbUrl = envObj.DATABASE_URL;
            if (typeof cfDbUrl === "string" && cfDbUrl.length > 0) {
                return { connectionString: cfDbUrl, isHyperdrive: false };
            }
        } catch {
            // Fall through to process.env.DATABASE_URL
        }
    }

    if (process.env.DATABASE_URL) {
        return { connectionString: process.env.DATABASE_URL, isHyperdrive: false };
    }

    logger.error("DB", "DATABASE_URL environment variable is missing");
    throw new Error("DATABASE_URL is required");
}

function createPool(): Pool {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
        logger.error("DB", "DATABASE_URL environment variable is missing");
        throw new Error("DATABASE_URL is required");
    }

    const safeConnInfo = getSafeConnectionInfo(connectionString);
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

function getPool(): Pool {
    if (!globalForDb.__pgPool) {
        globalForDb.__pgPool = createPool();
    }
    return globalForDb.__pgPool;
}

async function createWorkerClient(): Promise<Client> {
    const { connectionString, isHyperdrive } = await resolveDatabaseConfig();
    const safeConnInfo = getSafeConnectionInfo(connectionString);

    logger.debug("DB", "Opening per-request PostgreSQL client for Workers", {
        host: safeConnInfo.host,
        port: safeConnInfo.port,
        database: safeConnInfo.database,
        isHyperdrive,
    });

    const client = new Client({
        connectionString,
        ...(isHyperdrive ? {} : { ssl: true }),
    });

    await client.connect();
    dbState.connectCount += 1;
    dbState.lastConnectedAt = new Date().toISOString();

    try {
        await pgvector.registerTypes(client);
        dbState.pgvectorRegistered = true;
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        dbState.pgvectorRegistered = false;
        logger.warn("DB", "Failed to register pgvector types on Worker client", {
            error: message,
        });
    }

    return client;
}

export interface DbClientHandle {
    query<R extends QueryResultRow = QueryResultRow>(
        text: string,
        values?: unknown[]
    ): Promise<QueryResult<R>>;
    release(): void;
}

export interface DbHandle {
    query<R extends QueryResultRow = QueryResultRow>(
        text: string,
        values?: unknown[]
    ): Promise<QueryResult<R>>;
    connect(): Promise<DbClientHandle>;
}

export const db: DbHandle = {
    async query<R extends QueryResultRow = QueryResultRow>(
        text: string,
        values?: unknown[]
    ): Promise<QueryResult<R>> {
        if (isWorkersRuntime()) {
            const client = await createWorkerClient();
            try {
                return await client.query<R>(text, values);
            } finally {
                await client.end().catch(() => {});
            }
        }
        return getPool().query<R>(text, values);
    },

    async connect(): Promise<DbClientHandle> {
        if (isWorkersRuntime()) {
            const client = await createWorkerClient();
            return {
                query: <R extends QueryResultRow = QueryResultRow>(
                    text: string,
                    values?: unknown[]
                ) => client.query<R>(text, values),
                release: () => {
                    void client.end().catch(() => {});
                },
            };
        }

        const poolClient: PoolClient = await getPool().connect();
        return {
            query: <R extends QueryResultRow = QueryResultRow>(
                text: string,
                values?: unknown[]
            ) => poolClient.query<R>(text, values),
            release: () => {
                poolClient.release();
            },
        };
    },
};

export const toVectorSql = pgvector.toSql;

export async function checkDbStatus(): Promise<DbStatusResult> {
    const start = Date.now();
    const checkedAt = new Date().toISOString();
    let safeConnInfo = getSafeConnectionInfo(process.env.DATABASE_URL);

    try {
        const { connectionString: resolvedUrl, isHyperdrive } = await resolveDatabaseConfig();
        safeConnInfo = getSafeConnectionInfo(resolvedUrl);

        logger.info("DB", "Running database connection and schema health check", {
            host: safeConnInfo.host,
            port: safeConnInfo.port,
            database: safeConnInfo.database,
            isHyperdrive,
            runtime: isWorkersRuntime() ? "workers" : "node",
        });

        const client = await db.connect();
        try {
            const pingRes = await client.query<{
                database_name: string;
                server_time: string;
            }>("SELECT current_database() AS database_name, NOW()::text AS server_time");

            const database = pingRes.rows[0]?.database_name ?? safeConnInfo.database;

            const extRes = await client.query<{ extversion: string }>(
                "SELECT extversion FROM pg_extension WHERE extname = 'vector' LIMIT 1"
            );
            const pgvectorVersion = extRes.rows[0]?.extversion ?? null;
            const pgvectorInstalled = pgvectorVersion !== null;

            const tablesRes = await client.query<{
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
                const countsRes = await client.query<{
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
            const existingPool = globalForDb.__pgPool;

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
                    totalCount: existingPool?.totalCount ?? 0,
                    idleCount: existingPool?.idleCount ?? 0,
                    waitingCount: existingPool?.waitingCount ?? 0,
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
            });

            return status;
        } finally {
            client.release();
        }
    } catch (error) {
        const latencyMs = Date.now() - start;
        const message = error instanceof Error ? error.message : String(error);
        const existingPool = globalForDb.__pgPool;
        dbState.lastError = message;
        dbState.lastErrorAt = checkedAt;

        logger.error("DB", "Database health check failed", {
            host: safeConnInfo.host,
            port: safeConnInfo.port,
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
                totalCount: existingPool?.totalCount ?? 0,
                idleCount: existingPool?.idleCount ?? 0,
                waitingCount: existingPool?.waitingCount ?? 0,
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
