import postgres from 'postgres';

const DATABASE_URL =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.DATABASE_PUBLIC_URL ||
  (process.env.PGHOST && process.env.PGUSER && process.env.PGDATABASE
    ? `postgresql://${encodeURIComponent(process.env.PGUSER)}:${encodeURIComponent(
        process.env.PGPASSWORD || ''
      )}@${process.env.PGHOST}:${process.env.PGPORT || '5432'}/${encodeURIComponent(
        process.env.PGDATABASE
      )}`
    : '');

let sqlClient: ReturnType<typeof postgres> | null = null;
let pgReady = false;

export function hasPostgresConfig(): boolean {
  return Boolean(DATABASE_URL && DATABASE_URL.trim().length > 0);
}

export function isPostgresReady(): boolean {
  return pgReady && sqlClient !== null;
}

export async function initPostgresStore(): Promise<boolean> {
  if (!hasPostgresConfig()) {
    return false;
  }

  try {
    const isLocalhost =
      DATABASE_URL.includes('localhost') || DATABASE_URL.includes('127.0.0.1');

    sqlClient = postgres(DATABASE_URL, {
      ssl: isLocalhost ? false : 'prefer',
      max: 5,
      idle_timeout: 20,
      connect_timeout: 10,
      onnotice: () => {},
    });

    await sqlClient`
      CREATE TABLE IF NOT EXISTS laema_crm_storage (
        store_key TEXT PRIMARY KEY,
        payload JSONB NOT NULL,
        updated_at BIGINT NOT NULL
      )
    `;

    pgReady = true;
    console.log('[PostgreSQL] Conectado com sucesso ao banco PostgreSQL (laema_crm_storage).');
    return true;
  } catch (err) {
    console.error('[PostgreSQL] Falha ao inicializar conexão PostgreSQL:', err);
    pgReady = false;
    return false;
  }
}

export async function pgGetRecord<T = unknown>(
  key: string
): Promise<{ payload: T; updatedAt: number } | null> {
  if (!sqlClient || !pgReady) return null;
  try {
    const rows = await sqlClient<{ payload: T; updated_at: string | number }[]>`
      SELECT payload, updated_at
      FROM laema_crm_storage
      WHERE store_key = ${key}
      LIMIT 1
    `;
    if (!rows || rows.length === 0) return null;
    const row = rows[0];
    const parsedPayload =
      typeof row.payload === 'string' ? (JSON.parse(row.payload) as T) : row.payload;
    return {
      payload: parsedPayload,
      updatedAt: Number(row.updated_at) || Date.now(),
    };
  } catch (err) {
    console.error(`[PostgreSQL] Erro ao ler chave "${key}":`, err);
    return null;
  }
}

export async function pgSetRecord(
  key: string,
  payload: unknown,
  updatedAt: number = Date.now()
): Promise<boolean> {
  if (!sqlClient || !pgReady) return false;
  try {
    await sqlClient`
      INSERT INTO laema_crm_storage (store_key, payload, updated_at)
      VALUES (${key}, ${sqlClient.json(payload as any)}, ${updatedAt})
      ON CONFLICT (store_key)
      DO UPDATE SET
        payload = EXCLUDED.payload,
        updated_at = EXCLUDED.updated_at
    `;
    return true;
  } catch (err) {
    console.error(`[PostgreSQL] Erro ao gravar chave "${key}":`, err);
    return false;
  }
}
