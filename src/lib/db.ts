import { createClient, type Client } from "@libsql/client";

let client: Client | undefined;
let schemaReady: Promise<void> | undefined;

export function getDb() {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;

  if (!url || !authToken) {
    throw new Error(
      "Falta configurar TURSO_DATABASE_URL y TURSO_AUTH_TOKEN para conectar la base de datos.",
    );
  }

  client ??= createClient({ url, authToken });
  return client;
}

export async function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      const db = getDb();
      const statements = [
        `CREATE TABLE IF NOT EXISTS tasks (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          details TEXT NOT NULL DEFAULT '',
          routine TEXT NOT NULL DEFAULT 'Durante el día',
          points INTEGER NOT NULL CHECK (points BETWEEN 1 AND 3),
          active INTEGER NOT NULL DEFAULT 1,
          auto_approve INTEGER NOT NULL DEFAULT 0,
          days TEXT NOT NULL DEFAULT '0,1,2,3,4,5,6',
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS rewards (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          points INTEGER NOT NULL CHECK (points > 0),
          category TEXT NOT NULL DEFAULT 'Experiencias',
          tier TEXT NOT NULL DEFAULT 'small' CHECK (tier IN ('small', 'medium', 'large')),
          active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS family_settings (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          goal_reward_id TEXT REFERENCES rewards(id)
        )`,
        `CREATE TABLE IF NOT EXISTS task_completions (
          id TEXT PRIMARY KEY,
          task_id TEXT NOT NULL REFERENCES tasks(id),
          task_date TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('pending_review', 'approved')),
          awarded_points INTEGER NOT NULL DEFAULT 0,
          requested_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          reviewed_at TEXT,
          reviewed_by TEXT,
          UNIQUE (task_id, task_date)
        )`,
        `CREATE TABLE IF NOT EXISTS task_steps (
          id TEXT PRIMARY KEY,
          task_id TEXT NOT NULL REFERENCES tasks(id),
          position INTEGER NOT NULL,
          label TEXT NOT NULL,
          UNIQUE (task_id, position)
        )`,
        `CREATE TABLE IF NOT EXISTS task_step_completions (
          step_id TEXT NOT NULL REFERENCES task_steps(id),
          task_date TEXT NOT NULL,
          completed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (step_id, task_date)
        )`,
        `CREATE TABLE IF NOT EXISTS redemptions (
          id TEXT PRIMARY KEY,
          reward_id TEXT NOT NULL REFERENCES rewards(id),
          reward_name TEXT NOT NULL,
          cost INTEGER NOT NULL CHECK (cost > 0),
          status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
          requested_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          reviewed_at TEXT,
          reviewed_by TEXT
        )`,
        `CREATE TABLE IF NOT EXISTS point_transactions (
          id TEXT PRIMARY KEY,
          amount INTEGER NOT NULL,
          reason TEXT NOT NULL,
          task_completion_id TEXT UNIQUE REFERENCES task_completions(id),
          redemption_id TEXT UNIQUE REFERENCES redemptions(id),
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS surprise_stars (
          id TEXT PRIMARY KEY,
          message TEXT NOT NULL,
          amount INTEGER NOT NULL CHECK (amount BETWEEN 1 AND 5),
          created_by TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          seen INTEGER NOT NULL DEFAULT 0
        )`,
        `CREATE TABLE IF NOT EXISTS family_goals (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          name TEXT NOT NULL DEFAULT 'Nuestra meta familiar',
          target_points INTEGER NOT NULL DEFAULT 50
        )`,
      ];

      for (const statement of statements) {
        await db.execute(statement);
      }

      const rewardColumns = await db.execute("PRAGMA table_info(rewards)");
      if (!rewardColumns.rows.some((column) => column.name === "tier")) {
        try {
          await db.execute(
            "ALTER TABLE rewards ADD COLUMN tier TEXT NOT NULL DEFAULT 'small' CHECK (tier IN ('small', 'medium', 'large'))",
          );
        } catch (error) {
          const columnsAfterMigration = await db.execute("PRAGMA table_info(rewards)");
          if (!columnsAfterMigration.rows.some((column) => column.name === "tier")) {
            throw error;
          }
        }
      }

      const taskColumns = await db.execute("PRAGMA table_info(tasks)");
      if (!taskColumns.rows.some((column) => column.name === "auto_approve")) {
        await db.execute("ALTER TABLE tasks ADD COLUMN auto_approve INTEGER NOT NULL DEFAULT 0");
      }
      if (!taskColumns.rows.some((column) => column.name === "days")) {
        await db.execute("ALTER TABLE tasks ADD COLUMN days TEXT NOT NULL DEFAULT '0,1,2,3,4,5,6'");
      }
      await db.execute(
        "INSERT OR IGNORE INTO family_settings (id, goal_reward_id) VALUES (1, NULL)",
      );
      await db.execute(
        "INSERT OR IGNORE INTO family_goals (id, name, target_points) VALUES (1, 'Nuestra meta familiar', 50)",
      );
    })().catch((error: unknown) => {
      schemaReady = undefined;
      throw error;
    });
  }

  await schemaReady;
}
