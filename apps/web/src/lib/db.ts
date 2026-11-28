/**
 * Koneksi MySQL lokal (Laragon) — khusus server.
 * Jangan di-import dari komponen client ("use client").
 */
import mysql, { type Pool } from "mysql2/promise";

export const DEFAULT_DATABASE_URL = "mysql://root@127.0.0.1:3306/blockchain_logistics";

const globalForDb = globalThis as unknown as { __logisticsPool?: Pool };

export function databaseUrl(): string {
  return process.env.DATABASE_URL?.trim() || DEFAULT_DATABASE_URL;
}

export function getPool(): Pool {
  if (!globalForDb.__logisticsPool) {
    globalForDb.__logisticsPool = mysql.createPool({
      uri: databaseUrl(),
      waitForConnections: true,
      connectionLimit: 5,
      dateStrings: true,
    });
  }
  return globalForDb.__logisticsPool;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
