"use client";

import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Clock3,
  Gift,
  Heart,
  House,
  LockKeyhole,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Target,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

type Role = "child" | "mother" | "father";
type TaskStep = {
  id: string;
  label: string;
  completed: boolean;
};
type Task = {
  id: string;
  title: string;
  details: string;
  routine: string;
  points: number;
  completion_id: string | null;
  completion_status: string | null;
  steps: TaskStep[];
  auto_approve?: boolean;
  days?: string;
};
type Reward = {
  id: string;
  name: string;
  description: string;
  points: number;
  category: string;
  tier: "small" | "medium" | "large";
};
type GoalReward = Pick<Reward, "id" | "name" | "points" | "tier">;
type Redemption = {
  id: string;
  name: string;
  cost: number;
  status: string;
  requestedAt: string;
};
type PendingTask = {
  id: string;
  title: string;
  maxPoints: number;
  requestedAt: string;
};
type SurpriseStar = {
  id: string;
  message: string;
  amount: number;
  createdAt: string;
  seen: boolean;
};
type FamilyGoal = {
  name: string;
  targetPoints: number;
};
type Dashboard = {
  date: string;
  balance: number;
  availableBalance: number;
  tasks: Task[];
  rewards: Reward[];
  goalReward: GoalReward | null;
  redemptions: Redemption[];
  pendingTasks: PendingTask[];
  surpriseStars: SurpriseStar[];
  familyGoal: FamilyGoal;
};
type Tab = "today" | "store" | "admin";
type AdminTab = "review" | "tasks" | "rewards" | "summary";

const roleLabels: Record<Role, string> = {
  child: "Mi espacio",
  mother: "Mamá",
  father: "Papá",
};

const routineIcons: Record<string, string> = {
  Mañana: "☀️",
  "Después de clases": "🎒",
  Tarde: "🎒",
  Noche: "🌙",
  "Durante el día": "☀️",
};

const rewardTiers = [
  { id: "small", title: "Premios chicos", period: "Metas para hoy", label: "Chico", icon: "🌱" },
  { id: "medium", title: "Premios medianos", period: "Metas para esta semana", label: "Mediano", icon: "🌈" },
  { id: "large", title: "Premios grandes", period: "Metas para este mes", label: "Grande", icon: "🚀" },
] as const;

const SOUND_CHANGE_EVENT = "pasito-sound-change";

function subscribeSoundPreference(callback: () => void) {
  window.addEventListener(SOUND_CHANGE_EVENT, callback);
  return () => window.removeEventListener(SOUND_CHANGE_EVENT, callback);
}

function getSoundPreference() {
  return localStorage.getItem("pasito-sound-enabled") !== "false";
}

function todayKey() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function createFeedbackAudio() {
  if (typeof window === "undefined" || !window.AudioContext) return null;
  const context = new window.AudioContext();
  void context.resume();
  return context;
}

function playSuccessSound(context: AudioContext) {
  [660, 880].forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const startAt = context.currentTime + index * 0.11;
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(0.035, startAt + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.18);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(startAt);
    oscillator.stop(startAt + 0.19);
  });
  window.setTimeout(() => {
    if (context.state !== "closed") void context.close();
  }, 450);
}

function starLabel(count: number) {
  return count === 1 ? "estrella" : "estrellas";
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const result = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(result.error ?? "No se pudo completar la acción.");
  return result;
}

function Stars({ count, filled = true }: { count: number; filled?: boolean }) {
  return (
    <span className={`stars ${filled ? "" : "stars-muted"}`} aria-label={`${count} estrellas`}>
      {Array.from({ length: count }, (_, index) => (
        <Star key={index} size={15} strokeWidth={2.2} fill={filled ? "currentColor" : "none"} />
      ))}
    </span>
  );
}

function LoginScreen({
  onLogin,
  error,
  busy,
}: {
  onLogin: (role: Role, password: string) => Promise<void>;
  error: string;
  busy: boolean;
}) {
  const [role, setRole] = useState<Role>("child");
  const [password, setPassword] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onLogin(role, password);
  }

  return (
    <main className="login-page">
      <div className="login-card">
        <div className="brand-mark brand-mark-large"><Sparkles size={28} fill="currentColor" /></div>
        <p className="eyebrow">NUESTRO RINCÓN</p>
        <h1>Un día a la vez,<br /><span>una estrella a la vez.</span></h1>
        <p className="login-copy">Pequeños pasos, grandes logros. Elige tu espacio para entrar.</p>
        <form onSubmit={submit} className="login-form">
          <label htmlFor="profile">¿Quién va a entrar?</label>
          <select id="profile" value={role} onChange={(event) => setRole(event.target.value as Role)}>
            <option value="child">Mi espacio</option>
            <option value="mother">Mamá</option>
            <option value="father">Papá</option>
          </select>
          <label htmlFor="password">Contraseña familiar</label>
          <div className="password-field">
            <LockKeyhole size={17} />
            <input
              id="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Escribe tu contraseña"
              autoComplete="current-password"
              required
            />
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-primary login-submit" disabled={busy}>
            {busy ? "Entrando..." : "Entrar"} <ArrowRight size={17} />
          </button>
        </form>
        <p className="login-footnote"><Heart size={14} fill="currentColor" /> Un espacio para celebrar el esfuerzo</p>
      </div>
      <div className="login-decoration decoration-one">✦</div>
      <div className="login-decoration decoration-two">✧</div>
    </main>
  );
}

function TaskCard({
  task,
  isChild,
  busy,
  onComplete,
  onToggleStep,
}: {
  task: Task;
  isChild: boolean;
  busy: boolean;
  onComplete: (taskId: string, points: number) => void;
  onToggleStep: (stepId: string, completed: boolean) => void;
}) {
  const approved = task.completion_status === "approved";
  const awaiting = task.completion_status === "pending_review";
  const stepsComplete = task.steps.every((step) => step.completed);
  const [timerActive, setTimerActive] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(300);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (timerActive && timerSeconds > 0) {
      timerRef.current = setInterval(() => {
        setTimerSeconds((prev) => {
          if (prev <= 1) {
            setTimerActive(false);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [timerActive, timerSeconds]);

  const speak = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      const utterance = new SpeechSynthesisUtterance(task.title);
      utterance.lang = "es-ES";
      window.speechSynthesis.speak(utterance);
    }
  };

  const resetTimer = () => {
    setTimerActive(false);
    setTimerSeconds(300);
    if (timerRef.current) clearInterval(timerRef.current);
  };

  const timerProgress = timerSeconds / 300;
  const timerMinutes = Math.floor(timerSeconds / 60);
  const timerSecs = timerSeconds % 60;

  return (
    <article className={`task-card ${approved ? "task-done" : ""}`}>
      <div className="task-icon-visual">{routineIcons[task.routine] ?? "📋"}</div>
      <div className={`task-check ${approved ? "task-check-done" : awaiting ? "task-check-waiting" : ""}`}>
        {approved ? <Check size={18} /> : awaiting ? <Clock3 size={17} /> : <span />}
      </div>
      <div className="task-card-content">
        <div className="task-title-row">
          <h3>{task.title}</h3>
          <button className="speak-button" type="button" onClick={speak} aria-label="Leer tarea en voz alta" title="Leer en voz alta">
            🔊
          </button>
        </div>
        {task.details && <p>{task.details}</p>}
        {task.steps.length > 0 && (
          <div className="task-steps">
            <div className="task-steps-heading">
              <span>Mis pasitos</span>
              <span>{task.steps.filter((step) => step.completed).length} de {task.steps.length}</span>
            </div>
            {task.steps.map((step) => (
              <button
                className={`task-step ${step.completed ? "task-step-done" : ""}`}
                key={step.id}
                type="button"
                aria-pressed={step.completed}
                disabled={!isChild || approved || awaiting || busy}
                onClick={() => onToggleStep(step.id, !step.completed)}
              >
                <span className="task-step-check">{step.completed ? <Check size={15} /> : null}</span>
                <span>{step.label}</span>
              </button>
            ))}
          </div>
        )}
        <div className="task-meta">
          {approved ? (
            <span className="task-approved"><BadgeCheck size={14} /> ¡Listo!</span>
          ) : awaiting ? (
            <span className="task-awaiting"><Clock3 size={13} /> Esperando revisión</span>
          ) : (
            <Stars count={task.points} />
          )}
        </div>
        {!approved && !awaiting && (
          <div className="timer-section">
            <button
              className={`timer-toggle ${timerActive ? "timer-active" : ""}`}
              type="button"
              onClick={() => {
                if (timerActive) {
                  setTimerActive(false);
                } else {
                  if (timerSeconds === 0) setTimerSeconds(300);
                  setTimerActive(true);
                }
              }}
              title={timerActive ? "Pausar temporizador" : "Iniciar temporizador"}
            >
              ⏱️ {timerActive ? `${timerMinutes}:${String(timerSecs).padStart(2, "0")}` : "Temporizador"}
            </button>
            {timerActive && (
              <div className="timer-circle" aria-label={`Temporizador: ${timerMinutes} minutos ${timerSecs} segundos`}>
                <svg viewBox="0 0 36 36" className="timer-svg">
                  <path
                    className="timer-bg"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                  <path
                    className="timer-progress"
                    strokeDasharray={`${timerProgress * 100}, 100`}
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                </svg>
                <span className="timer-center">{timerMinutes}:{String(timerSecs).padStart(2, "0")}</span>
              </div>
            )}
            {timerSeconds === 0 && !timerActive && (
              <button className="timer-reset" type="button" onClick={resetTimer}>
                Reiniciar
              </button>
            )}
          </div>
        )}
      </div>
      {isChild && !approved && !awaiting && (
        <button
          className="task-action"
          onClick={() => onComplete(task.id, task.points)}
          disabled={busy || !stepsComplete}
          aria-label={`Marcar ${task.title} como terminada`}
          title={!stepsComplete ? "Completa primero todos los micro-pasos" : undefined}
        >
          <Check size={18} />
        </button>
      )}
      {!isChild && approved && <span className="task-earned">+{task.points}</span>}
    </article>
  );
}

function App() {
  const [role, setRole] = useState<Role | null>(null);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [tab, setTab] = useState<Tab>("today");
  const [adminTab, setAdminTab] = useState<AdminTab>("review");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const soundEnabled = useSyncExternalStore(subscribeSoundPreference, getSoundPreference, () => true);
  const [taskCelebration, setTaskCelebration] = useState(false);
  const [taskCelebrationPoints, setTaskCelebrationPoints] = useState(0);
  const [taskCelebrationStatus, setTaskCelebrationStatus] = useState<"sending" | "sent">("sending");
  const [showAllTasks, setShowAllTasks] = useState(false);

  const refresh = useCallback(async () => {
    const data = await requestJson<Dashboard>(`/api/dashboard?date=${todayKey()}`, {
      cache: "no-store",
    });
    setDashboard(data);
  }, []);

  useEffect(() => {
    let active = true;
    requestJson<{ role: Role | null; configured: boolean }>("/api/auth", { cache: "no-store" })
      .then(async ({ role: currentRole, configured }) => {
        if (!active) return;
        setRole(currentRole);
        if (!configured) {
          setError("La app aún no está configurada. Completa las variables de entorno indicadas en el README.");
        }
        if (currentRole) await refresh();
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "No se pudo conectar.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [refresh]);

  useEffect(() => {
    if (!("Notification" in window)) return;
    if (Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
    if (Notification.permission !== "granted") return;
    const now = new Date();
    const reminders: { hour: number; minute: number; title: string; body: string }[] = [
      { hour: 8, minute: 0, title: "☀️ Mañana", body: "Hora de tus tareas de mañana." },
      { hour: 14, minute: 30, title: "🎒 Después de clases", body: "Hora de preparar la mochila y ordenar." },
      { hour: 17, minute: 0, title: "🌈 Tarde", body: "Tareas de la tarde." },
      { hour: 20, minute: 0, title: "🌙 Noche", body: "Rutina de noche." },
    ];
    const timers: number[] = [];
    for (const r of reminders) {
      const target = new Date(now);
      target.setHours(r.hour, r.minute, 0, 0);
      if (target.getTime() > now.getTime()) {
        const delay = target.getTime() - now.getTime();
        const id = window.setTimeout(() => {
          new Notification(r.title, { body: r.body, icon: "/icon-192.png" });
        }, delay);
        timers.push(id);
      }
    }
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, []);
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);
  useEffect(() => {
    if (!taskCelebration || taskCelebrationStatus !== "sent") return;
    const timeout = window.setTimeout(() => setTaskCelebration(false), 2200);
    return () => window.clearTimeout(timeout);
  }, [taskCelebration, taskCelebrationStatus]);

  const isParent = role === "mother" || role === "father";
  const isChild = role === "child";
  const completedCount = dashboard?.tasks.filter((task) => task.completion_status).length ?? 0;
  const totalCount = dashboard?.tasks.length ?? 0;

  const visibleTasks = useMemo(() => {
    const tasks = dashboard?.tasks ?? [];
    if (!isChild || showAllTasks) return tasks;
    return tasks.filter((task) => !task.completion_status).slice(0, 3);
  }, [dashboard?.tasks, isChild, showAllTasks]);

  const groupedTasks = useMemo(() => {
    return visibleTasks.reduce<Record<string, Task[]>>((groups, task) => {
      const routine = task.routine === "Después de clases" || task.routine === "Durante el día"
        ? "Tarde"
        : task.routine;
      (groups[routine] ??= []).push(task);
      return groups;
    }, {});
  }, [visibleTasks]);

  const groupedRewards = useMemo(
    () =>
      rewardTiers.map((tier) => ({
        ...tier,
        rewards: (dashboard?.rewards ?? []).filter((reward) => reward.tier === tier.id),
      })),
    [dashboard?.rewards],
  );

  async function handleLogin(selectedRole: Role, password: string) {
    setBusy(true);
    setError("");
    try {
      await requestJson("/api/auth", {
        method: "POST",
        body: JSON.stringify({ role: selectedRole, password }),
      });
      setRole(selectedRole);
      setTab("today");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo iniciar sesión.");
      setRole(null);
    } finally {
      setBusy(false);
    }
  }

  async function runAction(action: () => Promise<unknown>, successMessage: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      await refresh();
      setNotice(successMessage);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo completar la acción.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function completeTask(taskId: string, points: number) {
    const audioContext = soundEnabled ? createFeedbackAudio() : null;
    setTaskCelebrationPoints(points);
    setTaskCelebrationStatus("sending");
    setTaskCelebration(true);
    const succeeded = await runAction(
      () => requestJson("/api/tasks", {
        method: "POST",
        body: JSON.stringify({ action: "complete", taskId, date: dashboard?.date }),
      }),
      "¡Bien hecho! Mamá o papá revisarán tus estrellas.",
    );

    if (succeeded) {
      setTaskCelebrationStatus("sent");
      if (audioContext) playSuccessSound(audioContext);
    } else {
      setTaskCelebration(false);
      if (audioContext && audioContext.state !== "closed") {
        void audioContext.close();
      }
    }
  }

  async function toggleTaskStep(stepId: string, completed: boolean) {
    await runAction(
      () => requestJson("/api/tasks/steps", {
        method: "POST",
        body: JSON.stringify({ stepId, completed, date: dashboard?.date }),
      }),
      completed ? "¡Un pasito más!" : "Paso actualizado.",
    );
  }

  function toggleSound() {
    localStorage.setItem("pasito-sound-enabled", String(!soundEnabled));
    window.dispatchEvent(new Event(SOUND_CHANGE_EVENT));
  }

  async function handleLogout() {
    await requestJson("/api/auth", { method: "DELETE" });
    setRole(null);
    setDashboard(null);
    setTab("today");
  }

  if (loading) {
    return <main className="loading-screen"><div className="brand-mark"><Sparkles size={22} fill="currentColor" /></div><p>Preparando tu espacio...</p></main>;
  }

  if (!role) {
    return <LoginScreen onLogin={handleLogin} error={error} busy={busy} />;
  }

  const dateLabel = new Intl.DateTimeFormat("es", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(`${dashboard?.date ?? todayKey()}T12:00:00`));
  const goalReward = dashboard?.goalReward ?? null;
  const goalMissing = goalReward
    ? Math.max(0, goalReward.points - (dashboard?.availableBalance ?? 0))
    : 0;
  const goalProgress = goalReward
    ? Math.min(100, Math.round(((dashboard?.availableBalance ?? 0) / goalReward.points) * 100))
    : 0;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={(event) => event.preventDefault()}>
          <span className="brand-mark"><Sparkles size={21} fill="currentColor" /></span>
          <span className="brand-name">Pasito<span> a pasito</span></span>
        </a>
        <div className="sidebar-family">
          <div className="family-avatar">🌼</div>
          <div><strong>Nuestra familia</strong><small>Un equipo, muchos logros</small></div>
        </div>
        <p className="nav-caption">MI ESPACIO</p>
        <nav className="side-nav" aria-label="Navegación principal">
          <button className={tab === "today" ? "nav-item active" : "nav-item"} onClick={() => setTab("today")}>
            <House size={18} /> Mi día <ChevronRight className="nav-chevron" size={16} />
          </button>
          <button className={tab === "store" ? "nav-item active" : "nav-item"} onClick={() => setTab("store")}>
            <Store size={18} /> Tienda de premios
          </button>
          {isParent && (
            <>
              <p className="nav-caption nav-caption-admin">FAMILIA</p>
              <button className={tab === "admin" ? "nav-item active" : "nav-item"} onClick={() => setTab("admin")}>
                <ShieldCheck size={18} /> Panel de padres
                {dashboard?.pendingTasks.length ? <span className="nav-badge">{dashboard.pendingTasks.length}</span> : null}
              </button>
            </>
          )}
        </nav>
        <div className="sidebar-bottom">
          <div className="gentle-note"><Heart size={16} fill="currentColor" /><p>Lo importante es intentarlo.<br /><b>¡Estamos orgullosos!</b></p></div>
          <button className="profile-button" onClick={handleLogout}>
            <span className="profile-avatar">{isChild ? "🌟" : <UserRound size={17} />}</span>
            <span className="profile-name"><strong>{roleLabels[role]}</strong><small>{isParent ? "Acceso de familia" : "¡Tú puedes!"}</small></span>
            <LogOut size={16} className="logout-icon" />
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="mobile-brand"><span className="brand-mark"><Sparkles size={18} fill="currentColor" /></span><b>Pasito a pasito</b></div>
          <div className="topbar-date"><CalendarDays size={16} /> {dateLabel}</div>
          <div className="topbar-right">
            <div className="points-pill"><Star size={16} fill="currentColor" /> <b>{dashboard?.balance ?? 0}</b><span>{starLabel(dashboard?.balance ?? 0)}</span></div>
            <button className="icon-button refresh-button" onClick={() => runAction(refresh, "¡Todo está actualizado!")} aria-label="Actualizar">
              <RefreshCw size={17} />
            </button>
            <button
              className="icon-button sound-toggle"
              onClick={toggleSound}
              aria-label={soundEnabled ? "Silenciar sonidos" : "Activar sonidos"}
              aria-pressed={soundEnabled}
              title={soundEnabled ? "Silenciar sonidos" : "Activar sonidos"}
            >
              {soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
            </button>
            <button className="icon-button mobile-logout" onClick={handleLogout} aria-label="Cerrar sesión">
              <LogOut size={16} />
            </button>
          </div>
        </header>

        {(error || notice) && (
          <div className={error ? "status-banner status-error" : "status-banner status-success"} role="status">
            {error ? <CircleHelp size={17} /> : <CheckCircle2 size={17} />}
            <span>{error || notice}</span>
            {error && <button onClick={() => setError("")} aria-label="Cerrar"><X size={15} /></button>}
          </div>
        )}
        {taskCelebration && isChild && (
          <div className="task-celebration" role="status" aria-live="polite">
            <span className="celebration-points">+{taskCelebrationPoints}<Star className="celebration-star" size={23} fill="currentColor" /></span>
            <div><strong>¡Lo lograste!</strong><span>{taskCelebrationStatus !== "sent" ? "Guardando tu tarea..." : "Estrellas enviadas para revisión de mamá o papá."}</span></div>
            <Sparkles className="celebration-sparkle" size={19} />
          </div>
        )}

        {tab === "today" && (
          <section className="page-section">
            <div className="welcome-row">
              <div>
                <p className="eyebrow">{isChild ? "TU PLAN PARA HOY" : "RUTINA FAMILIAR"}</p>
                <h1>{isChild ? "¡Hola, estrella!" : "Un día bonito para avanzar"}</h1>
                <p className="welcome-copy">{isChild ? "Cada pequeño paso cuenta. Tú decides por dónde empezar." : "Acompañemos cada paso con calma y ánimo."}</p>
              </div>
              <div className="sun-doodle" aria-hidden="true">☀️</div>
            </div>

            <div className="section-heading">
              <div><h2>Mis tareas de hoy</h2><p>Una a la vez, a tu ritmo.</p></div>
              <div className="task-heading-actions">
                <span className="task-count">{completedCount}/{totalCount} hechas</span>
                {isChild && (
                  <button className="task-view-toggle" onClick={() => setShowAllTasks(!showAllTasks)}>
                    {showAllTasks ? "Ver Ahora" : "Ver todas"}
                  </button>
                )}
              </div>
            </div>

            {totalCount === 0 ? (
              <div className="empty-card">
                <span className="empty-illustration">🪴</span>
                <h3>Tu lista está lista para crecer</h3>
                <p>Mamá o papá pueden agregar las primeras tareas desde el panel familiar.</p>
                {isParent && <button className="button button-primary" onClick={() => setTab("admin")}>Crear primera tarea <ArrowRight size={16} /></button>}
              </div>
            ) : visibleTasks.length === 0 && isChild && !showAllTasks ? (
              <div className="empty-card focus-complete-card">
                <span className="empty-illustration">🌟</span>
                <h3>¡Terminaste tus tareas de ahora!</h3>
                <p>Disfruta un descanso o mira todas tus tareas.</p>
                <button className="button button-primary" onClick={() => setShowAllTasks(true)}>Ver todas <ArrowRight size={16} /></button>
              </div>
            ) : (
              <div className="routine-list">
                {Object.entries(groupedTasks).map(([routine, tasks]) => (
                  <div className="routine-group" key={routine}>
                    <div className="routine-heading"><span className="routine-emoji">{routineIcons[routine] ?? "☁️"}</span><h3>{routine}</h3><span className="routine-line" /></div>
                    <div className="task-list">
                      {tasks.map((task) => (
                        <TaskCard
                          key={task.id}
                          task={task}
                          isChild={isChild}
                          busy={busy}
                          onComplete={completeTask}
                          onToggleStep={toggleTaskStep}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="stars-row">
              <div className="stars-label">
                <Star size={14} fill="currentColor" />
                <span>{dashboard?.balance ?? 0} {starLabel(dashboard?.balance ?? 0)}</span>
              </div>
              <button className="stars-goal" onClick={() => setTab("store")}>Tienda de premios <ArrowRight size={13} /></button>
            </div>
            {goalReward ? (
              <div className="goal-progress-card compact">
                <div className="goal-icon"><Target size={18} /></div>
                <div className="goal-progress-copy">
                  <div className="goal-progress-heading"><span>MI PREMIO META</span><strong>{goalReward.name}</strong></div>
                  <p>{goalMissing > 0 ? `Te faltan ${goalMissing} ${starLabel(goalMissing)} para llegar a tu meta.` : "¡Ya reuniste suficientes estrellas para tu meta!"}</p>
                  <div className="goal-progress-track"><span style={{ width: `${goalProgress}%` }} /></div>
                  <small>{dashboard?.availableBalance ?? 0} de {goalReward.points} estrellas</small>
                </div>
                <button className="goal-change-button" onClick={() => setTab("store")}>Cambiar meta <ArrowRight size={13} /></button>
              </div>
            ) : (
              <div className="goal-empty-card compact">
                <Target size={17} />
                <div><strong>{isChild ? "Elige un premio como tu meta" : "Meta para tu hija"}</strong><span>{isChild ? "Verás cuántas estrellas te faltan para alcanzarlo." : "Cuando ella elija un premio, su progreso aparecerá aquí."}</span></div>
                <button className="goal-change-button" onClick={() => setTab("store")}>{isChild ? "Elegir" : "Ver tienda"} <ArrowRight size={13} /></button>
              </div>
            )}

{(dashboard?.surpriseStars ?? []).filter((s) => !s.seen).map((star) => (
              <div className="surprise-star-card" key={star.id}>
                <span className="surprise-star-emoji">⭐</span>
                <div>
                  <strong>¡Estrella sorpresa!</strong>
                  <p>{star.message}</p>
                  <small>+{star.amount} {starLabel(star.amount)}</small>
                </div>
                <button
                  className="surprise-seen-button"
                  onClick={() => runAction(() => requestJson("/api/stars", { method: "POST", body: JSON.stringify({ action: "seen", id: star.id }) }), "¡Gracias!")}
                >
                  ❤️
                </button>
              </div>
            ))}

            <div className="family-goal-card">
              <div className="family-goal-icon">👨‍👩‍👧</div>
              <div className="family-goal-copy">
                <strong>{dashboard?.familyGoal?.name ?? "Nuestra meta familiar"}</strong>
                <p>Juntando estrellas entre todos.</p>
                <div className="family-goal-track"><span style={{ width: `${Math.min(100, Math.round(((dashboard?.balance ?? 0) / (dashboard?.familyGoal?.targetPoints ?? 50)) * 100))}%` }} /></div>
                <small>{dashboard?.balance ?? 0} de {dashboard?.familyGoal?.targetPoints ?? 50} estrellas</small>
              </div>
            </div>

            <div className="kind-reminder"><Heart size={17} fill="currentColor" /><span>Los días no tienen que ser perfectos. <b>Tu esfuerzo ya cuenta.</b></span></div>
          </section>
        )}

        {tab === "store" && (
          <section className="page-section">
            <div className="welcome-row store-welcome">
              <div><p className="eyebrow">UN PREMIO PARA CELEBRAR</p><h1>Tienda de momentos</h1><p className="welcome-copy">Elige algo bonito que quieras compartir o disfrutar.</p></div>
              <div className="store-header-points"><span>Tu saldo</span><strong><Star size={19} fill="currentColor" /> {dashboard?.availableBalance ?? 0}</strong><small>estrellas disponibles</small></div>
            </div>
            <div className="store-banner"><Gift size={21} /><span>Los premios se disfrutan más cuando los elegimos juntos.</span><Sparkles size={18} /></div>
            {dashboard?.rewards.length ? (
              <div className="reward-tier-list">
                {groupedRewards.map((group) => group.rewards.length > 0 && (
                  <section className="reward-tier-group" key={group.id}>
                    <div className="reward-tier-heading">
                      <span className={`tier-emoji tier-${group.id}`}>{group.icon}</span>
                      <div><h2>{group.title}</h2><p>{group.period}</p></div>
                      <span className={`tier-label tier-label-${group.id}`}>{group.label}</span>
                    </div>
                    <div className="reward-grid">
                      {group.rewards.map((reward, index) => {
                        const affordable = (dashboard.availableBalance ?? 0) >= reward.points;
                        const selected = goalReward?.id === reward.id;
                        const emoji = reward.category.toLowerCase().includes("salida") ? "🎡" : reward.category.toLowerCase().includes("compra") ? "🎁" : ["🎨", "🍦", "📚", "🌳"][index % 4];
                        return (
                          <article className={`reward-card ${selected ? "reward-card-goal" : ""}`} key={reward.id}>
                            <div className={`reward-art reward-art-${index % 4}`}><span>{emoji}</span><small>{reward.category}</small></div>
                            <div className="reward-content">
                              <h3>{reward.name}</h3>
                              {reward.description && <p>{reward.description}</p>}
                              {isChild ? (
                                <button
                                  className={`goal-select-button ${selected ? "goal-select-button-active" : ""}`}
                                  disabled={selected || busy}
                                  aria-pressed={selected}
                                  onClick={() => runAction(
                                    () => requestJson("/api/rewards/goal", { method: "POST", body: JSON.stringify({ rewardId: reward.id }) }),
                                    "¡Meta elegida! Tu progreso aparecerá en Mi día.",
                                  )}
                                >
                                  {selected ? <><Check size={13} /> Mi premio-meta</> : <><Target size={13} /> Elegir como meta</>}
                                </button>
                              ) : selected ? <span className="goal-selected-note">Meta elegida por ella</span> : null}
                              <div className="reward-footer">
                                <span className="reward-price"><Star size={15} fill="currentColor" /> {reward.points}</span>
                                {isChild ? (
                                  <button
                                    className={affordable ? "button button-small button-soft" : "button button-small button-disabled"}
                                    disabled={!affordable || busy}
                                    onClick={() => runAction(
                                      () => requestJson("/api/rewards", { method: "POST", body: JSON.stringify({ action: "redeem", rewardId: reward.id }) }),
                                      "¡Solicitud enviada! Mamá o papá te darán una respuesta.",
                                    )}
                                  >{affordable ? "Pedir premio" : "Sigue juntando"}</button>
                                ) : <span className="parent-can-approve">Para compartir</span>}
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            ) : (
              <div className="empty-card"><span className="empty-illustration">🎈</span><h3>Pronto habrá premios aquí</h3><p>Mamá o papá pueden agregar opciones que les gustaría disfrutar en familia.</p>{isParent && <button className="button button-primary" onClick={() => { setTab("admin"); setAdminTab("rewards"); }}>Agregar un premio <ArrowRight size={16} /></button>}</div>
            )}
            {dashboard?.redemptions.length ? (
              <div className="history-card"><h2>Mis solicitudes recientes</h2>{dashboard.redemptions.slice(0, 4).map((item) => <div className="history-row" key={item.id}><span>{item.name}</span><span className={`request-status status-${item.status}`}>{item.status === "pending" ? "Por revisar" : item.status === "approved" ? "Aprobado" : "No aprobado"}</span></div>)}</div>
            ) : null}
          </section>
        )}

        {tab === "admin" && isParent && (
          <AdminPanel
            dashboard={dashboard}
            activeTab={adminTab}
            setActiveTab={setAdminTab}
            busy={busy}
            onAction={runAction}
          />
        )}
      </main>
    </div>
  );
}

function WeeklySummary() {
  const [data, setData] = useState<{ tasksCompleted: number; starsEarned: number; redemptionsApproved: number; starsRedeemed: number; byRoutine: Record<string, number>; topTasks: { title: string; count: number }[] } | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    requestJson("/api/summary").then((d) => { setData(d as unknown as { tasksCompleted: number; starsEarned: number; redemptionsApproved: number; starsRedeemed: number; byRoutine: Record<string, number>; topTasks: { title: string; count: number }[] }); setLoading(false); }).catch(() => setLoading(false));
  }, []);
  if (loading) return <p>Cargando resumen...</p>;
  if (!data) return <p>No se pudo cargar el resumen.</p>;
  const maxRoutine = Math.max(1, ...Object.values(data.byRoutine));
  return (
    <div className="summary-grid">
      <div className="summary-stat"><strong>{data.tasksCompleted}</strong><span>Tareas cumplidas</span></div>
      <div className="summary-stat"><strong>{data.starsEarned}</strong><span>Estrellas ganadas</span></div>
      <div className="summary-stat"><strong>{data.redemptionsApproved}</strong><span>Premios canjeados</span></div>
      <div className="summary-stat"><strong>{data.starsRedeemed}</strong><span>Estrellas canjeadas</span></div>
      <div className="summary-section">
        <h3>Por momento del día</h3>
        {Object.entries(data.byRoutine).map(([routine, count]) => (
          <div className="summary-bar-row" key={routine}>
            <span>{routineIcons[routine] ?? "☁️"} {routine}</span>
            <div className="summary-bar"><span style={{ width: `${(count / maxRoutine) * 100}%` }} /></div>
            <strong>{count}</strong>
          </div>
        ))}
      </div>
      <div className="summary-section">
        <h3>Tareas más cumplidas</h3>
        {data.topTasks.map((t) => (
          <div className="summary-top-row" key={t.title}><span>{t.title}</span><strong>{t.count}x</strong></div>
        ))}
        {data.topTasks.length === 0 && <p className="muted-copy">Aún no hay datos esta semana.</p>}
      </div>
    </div>
  );
}
function AdminPanel({
  dashboard,
  activeTab,
  setActiveTab,
  busy,
  onAction,
}: {
  dashboard: Dashboard | null;
  activeTab: AdminTab;
  setActiveTab: (tab: AdminTab) => void;
  busy: boolean;
  onAction: (action: () => Promise<unknown>, successMessage: string) => Promise<boolean>;
}) {
  const [reviewPoints, setReviewPoints] = useState<Record<string, number>>({});
  const pendingRedemptions = dashboard?.redemptions.filter((item) => item.status === "pending") ?? [];

  async function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const formData = new FormData(formElement);
    const body: Record<string, unknown> = Object.fromEntries(formData.entries());
    body.steps = String(formData.get("steps") ?? "")
      .split("\n")
      .map((step) => step.trim())
      .filter(Boolean);
    body.autoApprove = formData.get("autoApprove") === "on";
    body.days = formData.getAll("days");
    if (await onAction(() => requestJson("/api/tasks", { method: "POST", body: JSON.stringify(body) }), "La tarea se agregó al día.")) {
      formElement.reset();
    }
  }

  async function addReward(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const formData = new FormData(formElement);
    const body = Object.fromEntries(formData.entries());
    if (await onAction(() => requestJson("/api/rewards", { method: "POST", body: JSON.stringify(body) }), "El premio ya está en la tienda.")) {
      formElement.reset();
    }
  }

  const tabs: { id: AdminTab; label: string; count?: number }[] = [
    { id: "review", label: "Por revisar", count: (dashboard?.pendingTasks.length ?? 0) + pendingRedemptions.length },
    { id: "tasks", label: "Tareas" },
    { id: "rewards", label: "Premios" },
    { id: "summary", label: "Resumen" },
  ];

  return (
    <section className="page-section admin-section">
      <div className="welcome-row admin-welcome">
        <div><p className="eyebrow">ESPACIO DE ACOMPAÑAMIENTO</p><h1>Panel de padres</h1><p className="welcome-copy">Reconoce el esfuerzo y ajusta la rutina cuando haga falta.</p></div>
        <div className="parent-stats"><span><strong>{dashboard?.balance ?? 0}</strong> estrellas</span><span><strong>{(dashboard?.pendingTasks.length ?? 0) + pendingRedemptions.length}</strong> por revisar</span></div>
      </div>
      <div className="admin-tabs" role="tablist">
        {tabs.map((item) => <button key={item.id} role="tab" aria-selected={activeTab === item.id} className={activeTab === item.id ? "admin-tab selected" : "admin-tab"} onClick={() => setActiveTab(item.id)}>{item.label}{item.count ? <span>{item.count}</span> : null}</button>)}
      </div>

      {activeTab === "review" && (
        <div className="admin-content">
          <div className="admin-intro"><div className="admin-icon"><Heart size={18} fill="currentColor" /></div><div><h2>Pequeños logros esperando un aplauso</h2><p>Revisa cada solicitud con calma. La puntuación puede ser de 1 a 5 estrellas.</p></div></div>
          <div className="review-list">
            {(dashboard?.pendingTasks ?? []).map((task) => (
              <div className="review-card" key={task.id}>
                <div className="review-card-icon">🌟</div><div className="review-card-copy"><strong>{task.title}</strong><small>Tarea completada · hasta {task.maxPoints} {starLabel(task.maxPoints)}</small></div>
                <div className="review-actions">
                  <select aria-label={`Estrellas para ${task.title}`} value={reviewPoints[task.id] ?? task.maxPoints} onChange={(event) => setReviewPoints({ ...reviewPoints, [task.id]: Number(event.target.value) })}>
                    {Array.from({ length: task.maxPoints }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} {index === 0 ? "estrella" : "estrellas"}</option>)}
                  </select>
                  <button className="button button-approve" disabled={busy} onClick={() => onAction(() => requestJson("/api/tasks/review", { method: "POST", body: JSON.stringify({ completionId: task.id, points: reviewPoints[task.id] ?? task.maxPoints }) }), "¡Puntos aprobados!")}>Aprobar <Check size={15} /></button>
                </div>
              </div>
            ))}
            {pendingRedemptions.map((item) => (
              <div className="review-card" key={item.id}>
                <div className="review-card-icon">🎁</div><div className="review-card-copy"><strong>Solicita: {item.name}</strong><small>Canje de {item.cost} estrellas</small></div>
                <div className="review-actions">
                  <button className="button button-approve" disabled={busy} onClick={() => onAction(() => requestJson("/api/rewards/review", { method: "POST", body: JSON.stringify({ redemptionId: item.id, decision: "approve" }) }), "Canje aprobado y puntos descontados.")}>Aprobar <Check size={15} /></button>
                  <button className="button button-reject" disabled={busy} onClick={() => onAction(() => requestJson("/api/rewards/review", { method: "POST", body: JSON.stringify({ redemptionId: item.id, decision: "reject" }) }), "Solicitud marcada como no aprobada.")}>Ahora no</button>
                </div>
              </div>
            ))}
            {!dashboard?.pendingTasks.length && !pendingRedemptions.length && <div className="empty-admin"><span>☕</span><h3>Todo al día</h3><p>Cuando haya algo por revisar, aparecerá aquí.</p></div>}
          </div>
          <div className="gentle-admin-tip"><Heart size={16} fill="currentColor" /><span>Un reconocimiento sincero puede ser tan valioso como los puntos.</span></div>
        </div>
      )}

      {activeTab === "tasks" && (
        <div className="admin-content admin-grid">
          <div className="admin-intro"><div className="admin-icon"><CheckCircle2 size={18} /></div><div><h2>Rutinas pequeñas y claras</h2><p>Empieza con unas pocas tareas que puedan completarse paso a paso.</p></div></div>
          <form className="editor-form" onSubmit={addTask}>
            <h3><Plus size={18} /> Agregar tarea</h3>
            <label>Nombre<input name="title" placeholder="Ej. Preparar la mochila" required maxLength={80} /></label>
            <label>Descripción opcional<input name="details" placeholder="Lo que hay que recordar" maxLength={240} /></label>
            <label>Micro-pasos opcionales (uno por línea)<textarea name="steps" placeholder={"Guardar los juguetes\nPoner la ropa en el cesto"} maxLength={420} rows={3} /></label>
            <p className="editor-hint">Puedes dejarlo vacío o escribir entre 2 y 4 pasos cortos.</p>
            <div className="form-row">
              <label>Momento del día<select name="routine" defaultValue="Mañana"><option>Mañana</option><option>Después de clases</option><option>Tarde</option><option>Noche</option><option>Durante el día</option></select></label>
              <label>Estrellas<select name="points" defaultValue="2">{[1, 2, 3].map((point) => <option key={point} value={point}>{point} {point === 1 ? "estrella" : "estrellas"}</option>)}</select></label>
            </div>
            <label className="checkbox-label"><input type="checkbox" name="autoApprove" /> Aprobación automática (tarea rutinaria)</label>
            <fieldset className="days-fieldset">
              <legend>Días de la semana</legend>
              {["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"].map((day, index) => (
                <label key={day} className="day-checkbox"><input type="checkbox" name="days" value={index} defaultChecked /> {day}</label>
              ))}
            </fieldset>
            <button className="button button-primary" disabled={busy}>Guardar tarea <ArrowRight size={16} /></button>
          </form>
          <div className="templates-row">
            <span>Plantillas rápidas:</span>
            {[
              { title: "Cepillarse los dientes", routine: "Mañana", points: 1, steps: ["Tomar el cepillo", "Poner pasta", "Cepillar 2 minutos", "Enjuagar"] },
              { title: "Preparar la mochila", routine: "Después de clases", points: 2, steps: ["Guardar cuadernos", "Meter lonchera", "Cerrar mochila"] },
              { title: "Poner la mesa", routine: "Tarde", points: 2, steps: ["Poner platos", "Poner vasos", "Poner cubiertos"] },
              { title: "Hacer la tarea escolar", routine: "Tarde", points: 3, steps: ["Sacar materiales", "Completar ejercicios", "Guardar todo"] },
            ].map((t) => (
              <button
                key={t.title}
                type="button"
                className="template-button"
                disabled={busy}
                onClick={() => {
                  const form = document.querySelector(".editor-form") as HTMLFormElement;
                  if (!form) return;
                  (form.elements.namedItem("title") as HTMLInputElement).value = t.title;
                  (form.elements.namedItem("routine") as HTMLSelectElement).value = t.routine;
                  (form.elements.namedItem("points") as HTMLSelectElement).value = String(t.points);
                  (form.elements.namedItem("steps") as HTMLTextAreaElement).value = t.steps.join("\n");
                }}
              >
                {t.title}
              </button>
            ))}
          </div>
          <div className="configured-list"><h3>Tareas activas <span>{dashboard?.tasks.length ?? 0}</span></h3>{dashboard?.tasks.length ? dashboard.tasks.map((task) => <div className="configured-row" key={task.id}><span className="configured-dot">{routineIcons[task.routine] ?? "☁️"}</span><span><b>{task.title}</b><small>{task.routine}{task.steps.length ? ` · ${task.steps.length} micro-pasos` : ""}{task.auto_approve ? " · auto" : ""}</small></span><Stars count={task.points} /></div>) : <p className="muted-copy">Aún no hay tareas. Agrega la primera desde el formulario.</p>}</div>

          <div className="admin-subsection">
            <h3>⭐ Regalar estrella sorpresa</h3>
            <form className="editor-form" onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              onAction(() => requestJson("/api/stars", { method: "POST", body: JSON.stringify({ message: fd.get("message"), amount: Number(fd.get("amount")) }) }), "¡Estrella enviada!");
              (e.currentTarget as HTMLFormElement).reset();
            }}>
              <label>Mensaje<input name="message" placeholder="Te vi ayudando a tu hermana ❤️" required maxLength={200} /></label>
              <label>Estrellas<select name="amount" defaultValue="1">{[1,2,3,4,5].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
              <button className="button button-primary" disabled={busy}>Regalar <ArrowRight size={16} /></button>
            </form>
          </div>

          <div className="admin-subsection">
            <h3>👨‍👩‍👧 Meta familiar</h3>
            <form className="editor-form" onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              onAction(() => requestJson("/api/family-goal", { method: "POST", body: JSON.stringify({ name: fd.get("name"), targetPoints: Number(fd.get("target")) }) }), "Meta actualizada.");
            }}>
              <label>Nombre<input name="name" defaultValue={dashboard?.familyGoal?.name ?? "Nuestra meta familiar"} required maxLength={80} /></label>
              <label>Objetivo (estrellas)<input name="target" type="number" defaultValue={dashboard?.familyGoal?.targetPoints ?? 50} min="1" required /></label>
              <button className="button button-primary" disabled={busy}>Guardar <ArrowRight size={16} /></button>
            </form>
          </div>
        </div>
      )}

      {activeTab === "summary" && (
        <div className="admin-content">
          <div className="admin-intro"><div className="admin-icon"><CalendarDays size={18} /></div><div><h2>Resumen semanal</h2><p>Últimos 7 días: qué se cumplió, cuándo cuesta más, estrellas ganadas y canjeadas.</p></div></div>
          <WeeklySummary />
        </div>
      )}
{activeTab === "rewards" && (
        <div className="admin-content admin-grid">
          <div className="admin-intro"><div className="admin-icon"><Gift size={18} /></div><div><h2>Premios que se disfrutan juntos</h2><p>Incluye experiencias, tiempo compartido u opciones que hayan acordado en familia.</p></div></div>
          <form className="editor-form" onSubmit={addReward}>
            <h3><Plus size={18} /> Agregar premio</h3>
            <label>Nombre<input name="name" placeholder="Ej. Elegir la película familiar" required maxLength={80} /></label>
            <label>Descripción opcional<input name="description" placeholder="Un detalle para recordar" maxLength={240} /></label>
            <div className="form-row">
              <label>Categoría<select name="category" defaultValue="Experiencias"><option>Experiencias</option><option>Salidas</option><option>Compras</option><option>Tiempo juntos</option><option>Actividades</option></select></label>
              <label>Costo en estrellas<input name="points" type="number" min="1" max="10000" defaultValue="20" required /></label>
            </div>
            <label>Escalón del premio<select name="tier" defaultValue="small"><option value="small">Chico · para hoy</option><option value="medium">Mediano · para esta semana</option><option value="large">Grande · para este mes</option></select></label>
            <p className="editor-hint">Ajusta el costo para que los premios chicos sean alcanzables pronto.</p>
            <button className="button button-primary" disabled={busy}>Guardar premio <ArrowRight size={16} /></button>
          </form>
          <div className="configured-list"><h3>Premios disponibles <span>{dashboard?.rewards.length ?? 0}</span></h3>{dashboard?.rewards.length ? dashboard.rewards.map((reward) => <div className="configured-row" key={reward.id}><span className="configured-dot">🎁</span><span><b>{reward.name}</b><small>{reward.category} · {rewardTiers.find((tier) => tier.id === reward.tier)?.label}</small></span><strong className="configured-price">{reward.points} ★</strong></div>) : <p className="muted-copy">Aún no hay premios. Agrega opciones que motiven a tu hija.</p>}</div>
        </div>
      )}
    </section>
  );
}

export default App;
