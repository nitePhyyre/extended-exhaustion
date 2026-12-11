import { MODULE_ID } from "./constants.mjs";
import { isImmune, maxLevel, setLevel } from "./exhaustion.mjs";
import { setting } from "./settings.mjs";

/**
 * Fatigue presets for freshly placed NPCs, in display order. Each preset rolls this many d6 of
 * exhaustion onto an NPC token when it is dropped onto the canvas.
 * @type {{id: string, dice: number, icon: string}[]}
 */
export const NPC_PRESETS = [
  { id: "fine", dice: 1, icon: "fa-solid fa-face-smile" },
  { id: "tired", dice: 2, icon: "fa-solid fa-face-meh" },
  { id: "weary", dice: 3, icon: "fa-solid fa-face-tired" },
  { id: "desperate", dice: 4, icon: "fa-solid fa-face-dizzy" }
];

const BAR_ID = "ee-npc-preset";

/* -------------------------------------------- */

/**
 * Register the GM-only preset row in the Actors directory and the token creation hook that
 * applies it.
 */
export function registerNpcPresets() {
  Hooks.on("renderActorDirectory", onRenderActorDirectory);
  Hooks.on("createToken", onCreateToken);
}

/* -------------------------------------------- */

/**
 * Add the preset selector to the Actors directory header, below its action buttons and above
 * the search field. GMs only. The directory re-renders often, so any previous copy is replaced.
 * @param {ApplicationV2} app
 * @param {HTMLElement} html
 */
function onRenderActorDirectory(app, html) {
  if ( !game.user.isGM ) return;
  const root = (html instanceof HTMLElement) ? html : html?.[0];
  const header = root?.querySelector(".directory-header");
  if ( !header ) return;
  header.querySelector(`#${BAR_ID}`)?.remove();

  const bar = buildBar();
  const search = header.querySelector(".header-search, search");
  if ( search ) search.before(bar);
  else header.append(bar);
  syncBar();
}

/* -------------------------------------------- */

/**
 * Build the row of preset buttons.
 * @returns {HTMLDivElement}
 */
function buildBar() {
  const bar = document.createElement("div");
  bar.id = BAR_ID;
  bar.classList.add("header-actions", "action-buttons", "flexrow");
  bar.setAttribute("role", "radiogroup");
  bar.ariaLabel = game.i18n.localize("EXTENDED_EXHAUSTION.NpcPreset.Label");

  for ( const preset of NPC_PRESETS ) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.preset = preset.id;
    button.setAttribute("role", "radio");
    button.dataset.tooltip = game.i18n.format("EXTENDED_EXHAUSTION.NpcPreset.Hint", { dice: `${preset.dice}d6` });
    const name = game.i18n.localize(`EXTENDED_EXHAUSTION.NpcPreset.${preset.id}`);
    button.innerHTML = `<i class="${preset.icon}" inert></i> ${name}`;
    button.addEventListener("click", () => game.settings.set(MODULE_ID, "npcPreset", preset.id));
    bar.append(button);
  }
  return bar;
}

/* -------------------------------------------- */

/**
 * Reflect the current setting in the bar's pressed state.
 */
export function syncBar() {
  const bar = document.getElementById(BAR_ID);
  if ( !bar ) return;
  const current = setting("npcPreset");
  for ( const button of bar.querySelectorAll("button[data-preset]") ) {
    const active = button.dataset.preset === current;
    button.classList.toggle("active", active);
    button.setAttribute("aria-checked", String(active));
  }
}

/* -------------------------------------------- */

/**
 * Roll the selected preset's exhaustion onto a newly placed, unlinked NPC token. Runs only on the
 * GM client that created the token, so the roll happens exactly once. Linked tokens are skipped
 * because their actor is the shared world actor rather than a per-token copy.
 * @param {TokenDocument} token
 * @param {object} options
 * @param {string} userId
 */
async function onCreateToken(token, options, userId) {
  if ( (userId !== game.user.id) || !game.user.isGM ) return;
  if ( token.actorLink ) return;
  const actor = token.actor;
  if ( (actor?.type !== "npc") || isImmune(actor) ) return;

  const preset = NPC_PRESETS.find(p => p.id === setting("npcPreset"));
  if ( !preset?.dice ) return;

  try {
    const roll = await new Roll(`${preset.dice}d6`).evaluate();
    await setLevel(actor, Math.min(roll.total, maxLevel()), { reason: "manual", chat: false });
  } catch(err) {
    console.error(`${MODULE_ID} | Could not apply starting exhaustion to ${actor.name}`, err);
  }
}
