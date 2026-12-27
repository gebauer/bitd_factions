/* ------------------------------------------------------------------
 * "Auf Beamer zeigen": opens or closes a window on the projector client.
 * Only a faction id is sent. The projector builds the window from its own
 * player view, so this can't show anything secret.
 * ------------------------------------------------------------------ */
import { MOD } from "./data.mjs";

const OTHER = "bitd-score";
const CHANNEL = `module.${MOD}`;

/** Own setting first, then the one from bitd-score. */
export function beamerUser() {
  let id = game.settings.get(MOD, "beamerUser");
  if (!id && game.modules.get(OTHER)?.active) {
    try { id = game.settings.get(OTHER, "beamerUser"); } catch { /* older bitd-score without this setting */ }
  }
  return game.users.get(id) ?? null;
}

function send(show, factionId = null) {
  const user = beamerUser();
  if (!user) return ui.notifications.warn("Fraktionen: Bitte in den Moduleinstellungen zuerst den Beamer-Benutzer wählen.");
  if (!user.active) return ui.notifications.warn(`Fraktionen: ${user.name} ist nicht angemeldet.`);
  game.socket.emit(CHANNEL, { type: "beamer", to: user.id, userId: game.user.id, show, factionId });
  ui.notifications.info(show ? `Fraktionen: Wird bei ${user.name} gezeigt.` : `Fraktionen: Bei ${user.name} geschlossen.`);
}
export const showOnBeamer = (factionId) => send(true, factionId);
export const clearBeamer = () => send(false);

/** Projector side. open: { overview(), detail(id), close() } */
export function registerBeamer(open) {
  game.socket.on(CHANNEL, (msg, senderId) => {
    if (msg?.type !== "beamer" || msg.to !== game.user.id) return;
    if (!game.users.get(typeof senderId === "string" ? senderId : msg.userId)?.isGM) return;
    if (!msg.show) open.close();
    else if (msg.factionId) open.detail(msg.factionId);
    else open.overview();
  });
}
