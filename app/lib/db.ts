import { Pool } from "pg";
import pgvector from "pgvector/pg";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
    throw new Error("DATABASE_URL is required");
}

const globalForDb = globalThis as typeof globalThis & {
    __pgPool?: Pool;
};

function createPool(): Pool {
    const pool = new Pool({
        connectionString,
        ssl: { rejectUnauthorized: false },
    });

    pool.on("connect", async (client) => {
        await pgvector.registerTypes(client);
    });

    pool.on("error", (err) => {
        console.error("Unexpected Postgres pool error:", err.message);
    });

    return pool;
}

export const db: Pool = globalForDb.__pgPool ?? createPool();

if (process.env.NODE_ENV !== "production") {
    globalForDb.__pgPool = db;
}

export const toVectorSql = pgvector.toSql;