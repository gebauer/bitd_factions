/* ------------------------------------------------------------------
 * Storage: one world setting. Only the active GM writes; other GMs
 * send their change over the socket and wait for the answer.
 * ------------------------------------------------------------------ */
import { MOD } from "./data.mjs";
import { applyOp, gmView, migrate, playerView, seededState } from "./model.mjs";
import { planImport } from "./transfer.mjs";

const CHANNEL = `module.${MOD}`;
const TIMEOUT = 10000;
export const env = { id: () => foundry.utils.randomID(), now: () => Date.now() };

let cache = null;
export function invalidate() {
  cache = null;
  Hooks.callAll(`${MOD}.changed`);
}

/** Current state in the newest schema. Treat it as read-only. */
export const getState = () => (cache ??= migrate(game.settings.get(MOD, "data")));

/** GM only: look at everything the way players see it. Local to this client. */
export const preview = {
  on: false,
  toggle() { this.on = !this.on; Hooks.callAll(`${MOD}.changed`); }
};

/** What a player sees. Every player and projector window uses this. */
export const getPlayerView = () => playerView(getState(), { showTier: game.settings.get(MOD, "showTier") });

/** The view for this client. */
export const getView = () => (game.user.isGM && !preview.on ? gmView(getState()) : getPlayerView());

/* ---------------- Writing ---------------- */

let queue = Promise.resolve();
function write(op, args) {
  const job = queue.then(async () => {
    let state, result = null;
    if (op === "import") {
      const plan = planImport(getState(), args.json, { mode: args.mode }, env);
      if (!plan.ok) throw new Error(plan.errors.join(" "));
      state = plan.state;
    } else ({ state, result } = applyOp(getState(), op, args, env));
    await game.settings.set(MOD, "data", state);
    cache = null;
    return result;
  });
  queue = job.catch(() => {});
  return job;
}

const waiting = new Map();
function ask(op, args) {
  const id = foundry.utils.randomID();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      waiting.delete(id);
      reject(new Error("Die aktive SL hat nicht geantwortet. Bitte prüfen, ob die Änderung angekommen ist."));
    }, TIMEOUT);
    waiting.set(id, { resolve, reject, timer });
    game.socket.emit(CHANNEL, { type: "op", id, op, args, userId: game.user.id });
  });
}

/** Change the data. Rejects with a German message if the change is not possible. */
export async function commit(op, args = {}) {
  if (!game.user.isGM) throw new Error("Nur die SL kann Fraktionen ändern.");
  if (game.user === game.users.activeGM) return write(op, args);
  return ask(op, args);
}

/** Like commit(), but shows errors as a notification and returns undefined. */
export async function tryCommit(op, args) {
  try { return await commit(op, args); }
  catch (err) {
    console.error(`${MOD} |`, err);
    ui.notifications.error(`Fraktionen: ${err.message}`);
    return undefined;
  }
}

export function registerSocket() {
  game.socket.on(CHANNEL, async (msg, senderId) => {
    if (msg?.type === "op") {
      if (game.user !== game.users.activeGM) return;
      const userId = typeof senderId === "string" ? senderId : msg.userId;
      if (!game.users.get(userId)?.isGM) return;
      const answer = { type: "answer", id: msg.id, to: userId };
      try { answer.result = await write(msg.op, msg.args); } catch (err) { answer.error = err.message; }
      game.socket.emit(CHANNEL, answer);
    } else if (msg?.type === "answer" && msg.to === game.user.id) {
      const w = waiting.get(msg.id);
      if (!w) return;
      waiting.delete(msg.id);
      clearTimeout(w.timer);
      if (msg.error) w.reject(new Error(msg.error)); else w.resolve(msg.result);
    }
  });
}

/** Fill a new world with the book factions, or store migrated data. Active GM only. */
export async function initializeData() {
  if (game.user !== game.users.activeGM) return;
  const raw = game.settings.get(MOD, "data");
  if (!Array.isArray(raw?.factions)) await game.settings.set(MOD, "data", seededState());
  else if (raw.schema !== getState().schema) await game.settings.set(MOD, "data", getState());
  cache = null;
}
