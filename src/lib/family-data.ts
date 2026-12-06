import { randomUUID } from "node:crypto";
import { requireFamilyRole, requireParentRole } from "@/lib/auth";
import { ensureSchema, getDb } from "@/lib/db";

type TaskRow = {
  id: string;
  title: string;
  details: string;
  routine: string;
  points: number;
  completion_id: string | null;
  completion_status: string | null;
  auto_approve: number;
  days: string;
};

type TaskStepRow = {
  id: string;
  task_id: string;
  label: string;
  position: number;
  completed: number;
};

type RewardRow = {
  id: string;
  name: string;
  description: string;
  points: number;
  category: string;
  tier: "small" | "medium" | "large";
};

function requiredText(value: unknown, label: string, maxLength = 100) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
    throw new Error(`${label} es obligatorio y debe tener máximo ${maxLength} caracteres.`);
  }
  return value.trim();
}

function optionalText(value: unknown, maxLength = 240) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string" || value.trim().length > maxLength) {
    throw new Error(`El texto opcional debe tener máximo ${maxLength} caracteres.`);
  }
  return value.trim();
}

function validDate(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error("La fecha indicada no es válida.");
  }
  return value;
}

export async function getDashboard(dateValue: unknown) {
  await requireFamilyRole();
  await ensureSchema();
  const date = validDate(dateValue);
  const db = getDb();

  const [tasksResult, stepsResult, rewardsResult, balanceResult, redemptionsResult, reviewTasksResult, goalResult, surpriseResult, familyGoalResult] =
    await Promise.all([
      db.execute({
        sql: `SELECT t.id, t.title, t.details, t.routine, t.points, t.auto_approve, t.days,
                c.id AS completion_id, c.status AS completion_status
              FROM tasks t
              LEFT JOIN task_completions c ON c.task_id = t.id AND c.task_date = ?
              WHERE t.active = 1
              ORDER BY CASE t.routine
                WHEN 'Mañana' THEN 1 WHEN 'Después de clases' THEN 2
                WHEN 'Tarde' THEN 3 WHEN 'Noche' THEN 4 ELSE 5 END, t.created_at`,
        args: [date],
      }),
      db.execute({
        sql: `SELECT s.id, s.task_id, s.label, s.position,
                CASE WHEN c.step_id IS NULL THEN 0 ELSE 1 END AS completed
              FROM task_steps s
              LEFT JOIN task_step_completions c ON c.step_id = s.id AND c.task_date = ?
              ORDER BY s.task_id, s.position`,
        args: [date],
      }),
      db.execute(
        "SELECT id, name, description, points, category, tier FROM rewards WHERE active = 1 ORDER BY points",
      ),
      db.execute("SELECT COALESCE(SUM(amount), 0) AS balance FROM point_transactions"),
      db.execute(
        `SELECT id, reward_name, cost, status, requested_at
         FROM redemptions ORDER BY requested_at DESC LIMIT 8`,
      ),
      db.execute(
        `SELECT c.id, t.title, t.points AS max_points, c.requested_at
         FROM task_completions c JOIN tasks t ON t.id = c.task_id
         WHERE c.status = 'pending_review' ORDER BY c.requested_at`,
      ),
      db.execute(
        `SELECT r.id, r.name, r.description, r.points, r.category, r.tier
         FROM family_settings s
         JOIN rewards r ON r.id = s.goal_reward_id
         WHERE s.id = 1 AND r.active = 1`,
      ),
      db.execute(
        `SELECT id, message, amount, created_at, seen FROM surprise_stars ORDER BY created_at DESC LIMIT 10`,
      ),
      db.execute("SELECT name, target_points FROM family_goals WHERE id = 1"),
    ]);

  const stepsByTask = new Map<string, TaskStepRow[]>();
  for (const row of stepsResult.rows) {
    const taskId = String(row.task_id);
    const steps = stepsByTask.get(taskId) ?? [];
    steps.push({
      id: String(row.id),
      task_id: taskId,
      label: String(row.label),
      position: Number(row.position),
      completed: Number(row.completed),
    });
    stepsByTask.set(taskId, steps);
  }

  const pendingCosts = await db.execute(
    "SELECT COALESCE(SUM(cost), 0) AS total FROM redemptions WHERE status = 'pending'",
  );
  const balance = Number(balanceResult.rows[0]?.balance ?? 0);

const dayOfWeek = new Date(`${date}T12:00:00`).getDay();
  const filteredTasks = tasksResult.rows.filter((row) => {
    const days = String(row.days ?? "0,1,2,3,4,5,6").split(",").map((d) => Number(d.trim()));
    return days.includes(dayOfWeek);
  });

  return {
    date,
    balance,
    availableBalance: balance - Number(pendingCosts.rows[0]?.total ?? 0),
    tasks: filteredTasks.map((row) => ({
      id: String(row.id),
      title: String(row.title),
      details: String(row.details),
      routine: String(row.routine),
      points: Number(row.points),
      auto_approve: Number(row.auto_approve) === 1,
      days: String(row.days),
      completion_id: row.completion_id == null ? null : String(row.completion_id),
      completion_status: row.completion_status == null ? null : String(row.completion_status),
      steps: (stepsByTask.get(String(row.id)) ?? []).map((step) => ({
        id: step.id,
        label: step.label,
        completed: step.completed === 1,
      })),
    })),
    rewards: rewardsResult.rows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      description: String(row.description),
      points: Number(row.points),
      category: String(row.category),
      tier: String(row.tier) as RewardRow["tier"],
    })),
    goalReward: goalResult.rows[0]
      ? {
          id: String(goalResult.rows[0].id),
          name: String(goalResult.rows[0].name),
          points: Number(goalResult.rows[0].points),
          tier: String(goalResult.rows[0].tier) as RewardRow["tier"],
        }
      : null,
    redemptions: redemptionsResult.rows.map((row) => ({
      id: String(row.id),
      name: String(row.reward_name),
      cost: Number(row.cost),
      status: String(row.status),
      requestedAt: String(row.requested_at),
    })),
    pendingTasks: reviewTasksResult.rows.map((row) => ({
      id: String(row.id),
      title: String(row.title),
      maxPoints: Number(row.max_points),
      requestedAt: String(row.requested_at),
    })),
    surpriseStars: surpriseResult.rows.map((row) => ({
      id: String(row.id),
      message: String(row.message),
      amount: Number(row.amount),
      createdAt: String(row.created_at),
      seen: Number(row.seen) === 1,
    })),
    familyGoal: familyGoalResult.rows[0]
      ? { name: String(familyGoalResult.rows[0].name), targetPoints: Number(familyGoalResult.rows[0].target_points) }
      : { name: "Nuestra meta familiar", targetPoints: 50 },
  };
}

export async function createTask(input: Record<string, unknown>) {
  await requireParentRole();
  await ensureSchema();
  const title = requiredText(input.title, "El nombre de la tarea", 80);
  const details = optionalText(input.details);
  const routine = requiredText(input.routine, "La rutina", 40);
  const rawSteps = input.steps ?? [];
  if (!Array.isArray(rawSteps)) {
    throw new Error("Los micro-pasos deben enviarse como una lista.");
  }
  const steps = rawSteps.map((step) => requiredText(step, "Cada micro-paso", 100));
  if (steps.length === 1 || steps.length > 4) {
    throw new Error("Agrega dos, tres o cuatro micro-pasos, o deja la lista vacía.");
  }
  const points = Number(input.points);
  if (!Number.isInteger(points) || points < 1 || points > 3) {
    throw new Error("La tarea debe valer entre 1 y 3 estrellas.");
  }

  const autoApprove = input.autoApprove === true || input.autoApprove === "on" || input.autoApprove === "true";
  const rawDays = input.days;
  let days = "0,1,2,3,4,5,6";
  if (Array.isArray(rawDays)) {
    const valid = rawDays.map((d) => Number(d)).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
    if (valid.length) days = valid.join(",");
  } else if (typeof rawDays === "string" && rawDays.trim()) {
    days = rawDays.trim();
  }

  const db = getDb();
  const transaction = await db.transaction("write");
  const taskId = randomUUID();
  try {
    await transaction.execute({
      sql: "INSERT INTO tasks (id, title, details, routine, points, auto_approve, days) VALUES (?, ?, ?, ?, ?, ?, ?)",
      args: [taskId, title, details, routine, points, autoApprove ? 1 : 0, days],
    });
    for (const [position, label] of steps.entries()) {
      await transaction.execute({
        sql: "INSERT INTO task_steps (id, task_id, position, label) VALUES (?, ?, ?, ?)",
        args: [randomUUID(), taskId, position, label],
      });
    }
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

export async function toggleTaskStep(input: Record<string, unknown>) {
  const role = await requireFamilyRole();
  if (role !== "child") throw new Error("Solo la cuenta de tu hija puede marcar micro-pasos.");
  await ensureSchema();
  const stepId = requiredText(input.stepId, "El micro-paso", 80);
  const date = validDate(input.date);
  if (typeof input.completed !== "boolean") {
    throw new Error("Indica si el micro-paso está terminado.");
  }

  const db = getDb();
  const transaction = await db.transaction("write");
  try {
    const step = await transaction.execute({
      sql: `SELECT t.id AS task_id FROM task_steps s
            JOIN tasks t ON t.id = s.task_id
            WHERE s.id = ? AND t.active = 1`,
      args: [stepId],
    });
    const taskId = step.rows[0]?.task_id;
    if (!taskId) throw new Error("Ese micro-paso ya no está disponible.");

    const submitted = await transaction.execute({
      sql: "SELECT id FROM task_completions WHERE task_id = ? AND task_date = ?",
      args: [String(taskId), date],
    });
    if (submitted.rows.length) {
      throw new Error("La tarea ya fue enviada a revisión; sus pasos no se pueden cambiar.");
    }

    if (input.completed) {
      await transaction.execute({
        sql: "INSERT OR IGNORE INTO task_step_completions (step_id, task_date) VALUES (?, ?)",
        args: [stepId, date],
      });
    } else {
      await transaction.execute({
        sql: "DELETE FROM task_step_completions WHERE step_id = ? AND task_date = ?",
        args: [stepId, date],
      });
    }
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

export async function createReward(input: Record<string, unknown>) {
  await requireParentRole();
  await ensureSchema();
  const name = requiredText(input.name, "El nombre de la recompensa", 80);
  const description = optionalText(input.description);
  const category = requiredText(input.category, "La categoría", 40);
  const tier = input.tier ?? "small";
  if (tier !== "small" && tier !== "medium" && tier !== "large") {
    throw new Error("El escalón del premio no es válido.");
  }
  const points = Number(input.points);
  if (!Number.isInteger(points) || points < 1 || points > 10000) {
    throw new Error("El costo debe ser un número entero mayor que cero.");
  }

  await getDb().execute({
    sql: "INSERT INTO rewards (id, name, description, points, category, tier) VALUES (?, ?, ?, ?, ?, ?)",
    args: [randomUUID(), name, description, points, category, tier],
  });
}

export async function chooseGoalReward(input: Record<string, unknown>) {
  const role = await requireFamilyRole();
  if (role !== "child") throw new Error("Solo la cuenta de tu hija puede elegir su premio-meta.");
  await ensureSchema();
  const rewardId = requiredText(input.rewardId, "El premio", 80);
  const db = getDb();
  const transaction = await db.transaction("write");

  try {
    const reward = await transaction.execute({
      sql: "SELECT id FROM rewards WHERE id = ? AND active = 1",
      args: [rewardId],
    });
    if (!reward.rows.length) throw new Error("Ese premio ya no está disponible.");

    await transaction.execute({
      sql: "UPDATE family_settings SET goal_reward_id = ? WHERE id = 1",
      args: [rewardId],
    });
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

export async function requestTaskReview(input: Record<string, unknown>) {
  const role = await requireFamilyRole();
  if (role !== "child") throw new Error("Solo la cuenta de tu hija puede enviar tareas a revisión.");
  await ensureSchema();

  const taskId = requiredText(input.taskId, "La tarea", 80);
  const date = validDate(input.date);
  const task = await getDb().execute({
    sql: "SELECT id, auto_approve, points FROM tasks WHERE id = ? AND active = 1",
    args: [taskId],
  });
  if (!task.rows.length) throw new Error("La tarea ya no está disponible.");
  const autoApprove = Number(task.rows[0].auto_approve) === 1;
  const maxPoints = Number(task.rows[0].points);

  const stepProgress = await getDb().execute({
    sql: `SELECT COUNT(s.id) AS total, COUNT(c.step_id) AS completed
          FROM task_steps s
          LEFT JOIN task_step_completions c ON c.step_id = s.id AND c.task_date = ?
          WHERE s.task_id = ?`,
    args: [date, taskId],
  });
  const totalSteps = Number(stepProgress.rows[0]?.total ?? 0);
  const completedSteps = Number(stepProgress.rows[0]?.completed ?? 0);
  if (totalSteps > 0 && completedSteps < totalSteps) {
    throw new Error("Completa todos los micro-pasos antes de enviar la tarea a revisión.");
  }

  if (autoApprove) {
    try {
      const completionId = randomUUID();
      await getDb().execute({
        sql: `INSERT INTO task_completions (id, task_id, task_date, status, awarded_points, reviewed_at)
              VALUES (?, ?, ?, 'approved', ?, CURRENT_TIMESTAMP)`,
        args: [completionId, taskId, date, maxPoints],
      });
      await getDb().execute({
        sql: `INSERT INTO point_transactions (id, amount, reason, task_completion_id)
              VALUES (?, ?, 'Tarea completada', ?)`,
        args: [randomUUID(), maxPoints, completionId],
      });
    } catch (error) {
      if (error instanceof Error && error.message.includes("UNIQUE constraint failed: task_completions.task_id")) {
        throw new Error("Esta tarea ya fue enviada a revisión hoy.");
      }
      throw error;
    }
    return;
  }

  try {
    await getDb().execute({
      sql: `INSERT INTO task_completions (id, task_id, task_date, status)
            VALUES (?, ?, ?, 'pending_review')`,
      args: [randomUUID(), taskId, date],
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("UNIQUE constraint failed: task_completions.task_id")
    ) {
      throw new Error("Esta tarea ya fue enviada a revisión hoy.");
    }
    throw error;
  }
}

export async function reviewTask(input: Record<string, unknown>) {
  const reviewer = await requireParentRole();
  await ensureSchema();
  const completionId = requiredText(input.completionId, "La tarea", 80);
  const points = Number(input.points);
  const db = getDb();
  const transaction = await db.transaction("write");

  try {
    const completion = await transaction.execute({
      sql: `SELECT c.status, t.points AS max_points
            FROM task_completions c JOIN tasks t ON t.id = c.task_id
            WHERE c.id = ?`,
      args: [completionId],
    });
    const row = completion.rows[0];
    if (!row || row.status !== "pending_review") {
      throw new Error("Esta tarea ya fue revisada o no existe.");
    }

    const maxPoints = Number(row.max_points);
    if (!Number.isInteger(points) || points < 1 || points > maxPoints) {
      throw new Error(`La puntuación debe estar entre 1 y ${maxPoints}.`);
    }

    const updated = await transaction.execute({
      sql: `UPDATE task_completions SET status = 'approved', awarded_points = ?,
              reviewed_at = CURRENT_TIMESTAMP, reviewed_by = ?
            WHERE id = ? AND status = 'pending_review'`,
      args: [points, reviewer, completionId],
    });
    if (updated.rowsAffected !== 1) throw new Error("La tarea ya fue revisada.");

    await transaction.execute({
      sql: `INSERT INTO point_transactions (id, amount, reason, task_completion_id)
            VALUES (?, ?, 'Tarea completada', ?)`,
      args: [randomUUID(), points, completionId],
    });
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

export async function requestRedemption(input: Record<string, unknown>) {
  const role = await requireFamilyRole();
  if (role !== "child") throw new Error("Solo la cuenta de tu hija puede solicitar canjes.");
  await ensureSchema();
  const rewardId = requiredText(input.rewardId, "La recompensa", 80);
  const db = getDb();
  const transaction = await db.transaction("write");
  try {
    const rewardResult = await transaction.execute({
      sql: "SELECT id, name, points FROM rewards WHERE id = ? AND active = 1",
      args: [rewardId],
    });
    const reward = rewardResult.rows[0];
    if (!reward) throw new Error("La recompensa ya no está disponible.");

    const balanceResult = await transaction.execute(
      "SELECT COALESCE(SUM(amount), 0) AS balance FROM point_transactions",
    );
    const pendingResult = await transaction.execute(
      "SELECT COALESCE(SUM(cost), 0) AS total FROM redemptions WHERE status = 'pending'",
    );
    const available =
      Number(balanceResult.rows[0]?.balance ?? 0) -
      Number(pendingResult.rows[0]?.total ?? 0);
    const cost = Number(reward.points);
    if (available < cost) {
      throw new Error("Aún no hay suficientes puntos disponibles para este canje.");
    }

    await transaction.execute({
      sql: `INSERT INTO redemptions (id, reward_id, reward_name, cost, status)
            VALUES (?, ?, ?, ?, 'pending')`,
      args: [randomUUID(), rewardId, String(reward.name), cost],
    });
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

export async function giftSurpriseStar(input: Record<string, unknown>) {
  const reviewer = await requireParentRole();
  await ensureSchema();
  const message = requiredText(input.message, "El mensaje", 200);
  const amount = Number(input.amount ?? 1);
  if (!Number.isInteger(amount) || amount < 1 || amount > 5) {
    throw new Error("La cantidad debe estar entre 1 y 5.");
  }
  const db = getDb();
  const transaction = await db.transaction("write");
  try {
    await transaction.execute({
      sql: "INSERT INTO surprise_stars (id, message, amount, created_by) VALUES (?, ?, ?, ?)",
      args: [randomUUID(), message, amount, reviewer],
    });
    await transaction.execute({
      sql: "INSERT INTO point_transactions (id, amount, reason) VALUES (?, ?, ?)",
      args: [randomUUID(), amount, `Estrella sorpresa: ${message}`],
    });
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

export async function markSurpriseSeen(input: Record<string, unknown>) {
  await requireFamilyRole();
  await ensureSchema();
  const id = requiredText(input.id, "La estrella", 80);
  await getDb().execute({
    sql: "UPDATE surprise_stars SET seen = 1 WHERE id = ?",
    args: [id],
  });
}

export async function reviewRedemption(input: Record<string, unknown>) {

  const reviewer = await requireParentRole();
  await ensureSchema();
  const redemptionId = requiredText(input.redemptionId, "El canje", 80);
  const decision = input.decision;
  if (decision !== "approve" && decision !== "reject") {
    throw new Error("La decisión de revisión no es válida.");
  }

  const db = getDb();
  const transaction = await db.transaction("write");
  try {
    const result = await transaction.execute({
      sql: "SELECT cost, status FROM redemptions WHERE id = ?",
      args: [redemptionId],
    });
    const redemption = result.rows[0];
    if (!redemption || redemption.status !== "pending") {
      throw new Error("Este canje ya fue revisado o no existe.");
    }

    if (decision === "approve") {
      const balanceResult = await transaction.execute(
        "SELECT COALESCE(SUM(amount), 0) AS balance FROM point_transactions",
      );
      const otherPendingResult = await transaction.execute({
        sql: "SELECT COALESCE(SUM(cost), 0) AS total FROM redemptions WHERE status = 'pending' AND id != ?",
        args: [redemptionId],
      });
      const balance = Number(balanceResult.rows[0]?.balance ?? 0);
      const otherPending = Number(otherPendingResult.rows[0]?.total ?? 0);
      const cost = Number(redemption.cost);
      if (balance - otherPending < cost) {
        throw new Error("El saldo disponible cambió y ya no alcanza para aprobar este canje.");
      }

      const update = await transaction.execute({
        sql: `UPDATE redemptions SET status = 'approved', reviewed_at = CURRENT_TIMESTAMP,
                reviewed_by = ? WHERE id = ? AND status = 'pending'`,
        args: [reviewer, redemptionId],
      });
      if (update.rowsAffected !== 1) throw new Error("El canje ya fue revisado.");
      await transaction.execute({
        sql: `INSERT INTO point_transactions (id, amount, reason, redemption_id)
              VALUES (?, ?, 'Canje aprobado', ?)`,
        args: [randomUUID(), -cost, redemptionId],
      });
    } else {
      const update = await transaction.execute({
        sql: `UPDATE redemptions SET status = 'rejected', reviewed_at = CURRENT_TIMESTAMP,
                reviewed_by = ? WHERE id = ? AND status = 'pending'`,
        args: [reviewer, redemptionId],
      });
      if (update.rowsAffected !== 1) throw new Error("El canje ya fue revisado.");
    }
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}


export async function setFamilyGoal(input: Record<string, unknown>) {
  const reviewer = await requireParentRole();
  await ensureSchema();
  const name = requiredText(input.name, 'El nombre de la meta', 80);
  const target = Number(input.targetPoints);
  if (!Number.isInteger(target) || target < 1) {
    throw new Error('El objetivo debe ser un número mayor que cero.');
  }
  await getDb().execute({
    sql: 'UPDATE family_goals SET name = ?, target_points = ? WHERE id = 1',
    args: [name, target],
  });
}

export async function getWeeklySummary() {
  await requireParentRole();
  await ensureSchema();
  const db = getDb();
  const [completions, redemptions, earned] = await Promise.all([
    db.execute(`SELECT t.title, t.routine, COUNT(c.id) AS count
      FROM task_completions c JOIN tasks t ON t.id = c.task_id
      WHERE c.status = 'approved' AND c.reviewed_at >= date('now', '-7 days')
      GROUP BY t.id ORDER BY count DESC`),
    db.execute(`SELECT COALESCE(SUM(cost), 0) AS total, COUNT(*) AS count
      FROM redemptions WHERE status = 'approved' AND reviewed_at >= date('now', '-7 days')`),
    db.execute(`SELECT COALESCE(SUM(awarded_points), 0) AS total
      FROM task_completions WHERE status = 'approved' AND reviewed_at >= date('now', '-7 days')`),
  ]);
  const byRoutine: Record<string, number> = {};
  for (const row of completions.rows) {
    const r = String(row.routine);
    byRoutine[r] = (byRoutine[r] ?? 0) + Number(row.count);
  }
  return {
    tasksCompleted: completions.rows.reduce((s, r) => s + Number(r.count), 0),
    starsEarned: Number(earned.rows[0]?.total ?? 0),
    redemptionsApproved: Number(redemptions.rows[0]?.count ?? 0),
    starsRedeemed: Number(redemptions.rows[0]?.total ?? 0),
    byRoutine,
    topTasks: completions.rows.slice(0, 5).map((r) => ({ title: String(r.title), count: Number(r.count) })),
  };
}
