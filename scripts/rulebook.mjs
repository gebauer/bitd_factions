/* ------------------------------------------------------------------
 * 📖 links into the rulebook PDF, working the same way as in bitd-score.
 * Without own settings, the ones from bitd-score are used.
 * ------------------------------------------------------------------ */
import { MOD } from "./data.mjs";

const OTHER = "bitd-score";

function config() {
  const own = game.settings.get(MOD, "rulebookUuid")?.trim();
  if (own) return { uuid: own, offset: Number(game.settings.get(MOD, "rulebookOffset")) || 0 };
  if (game.modules.get(OTHER)?.active) {
    try { return { uuid: game.settings.get(OTHER, "rulebookUuid"), offset: Number(game.settings.get(OTHER, "rulebookOffset")) || 0 }; }
    catch { /* older bitd-score without these settings */ }
  }
  return { uuid: "", offset: 0 };
}

/** HTML link to a printed page; empty if no rulebook is set. */
export function ruleLink(page) {
  const n = Number(page);
  if (!n || !config().uuid) return "";
  return `<a class="bitdf-rule-link" data-rule-page="${n}" data-tooltip="Regelbuch S. ${n}">📖 S. ${n}</a>`;
}

async function openRulebook(printed) {
  const { uuid, offset } = config();
  const page = uuid ? await fromUuid(uuid).catch(() => null) : null;
  if (!page) return ui.notifications.warn("Fraktionen: Regelbuch nicht gefunden – „Regelbuch: UUID der PDF-Seite“ in den Einstellungen prüfen.");
  const n = printed + offset;
  const src = page.src ?? page.system?.src ?? "";
  if (game.settings.get(MOD, "rulebookOpen") === "tab" || page.type !== "pdf") {
    if (!src) return ui.notifications.warn("Fraktionen: Die Regelbuch-Seite hat keine PDF-Datei.");
    window.open(`${foundry.utils.getRoute(src)}#page=${n}`, "_blank");
    return;
  }
  const sheet = page.parent.sheet;
  await sheet.render(true, { pageId: page.id, anchor: `page=${n}` });
  sheet.bringToFront?.();
  gotoWhenLoaded(sheet, page, n);
}

/** Wait until the PDF viewer inside the journal is ready, then go to the page. */
function gotoWhenLoaded(sheet, page, n) {
  const deadline = Date.now() + 20000;
  const tick = () => {
    const root = sheet.element instanceof HTMLElement ? sheet.element : sheet.element?.[0];
    const frame = root?.querySelector(`[data-page-id="${page.id}"] iframe`) ?? root?.querySelector("iframe");
    let app = null;
    try { app = frame?.contentWindow?.PDFViewerApplication ?? null; } catch { app = null; }
    if (app?.pdfDocument && app.pagesCount) {
      if (n > app.pagesCount) return ui.notifications.warn(`Fraktionen: PDF-Seite ${n} gibt es nicht. „Regelbuch: Seitenversatz“ prüfen.`);
      app.page = n;
      setTimeout(() => { if (app.page !== n) app.page = n; }, 700);   // PDF Pager may still apply its own anchor
      return;
    }
    if (Date.now() < deadline) setTimeout(tick, 250);
    else ui.notifications.warn("Fraktionen: Der PDF-Viewer hat nicht geladen. Einstellung „Regelbuch öffnen in“ → „Neuer Browser-Tab“ probieren.");
  };
  tick();
}

export function registerRulebookLinks() {
  document.addEventListener("click", (ev) => {
    const a = ev.target.closest?.("a.bitdf-rule-link");
    if (!a) return;
    ev.preventDefault();
    ev.stopPropagation();
    openRulebook(Number(a.dataset.rulePage));
  }, true);
}
