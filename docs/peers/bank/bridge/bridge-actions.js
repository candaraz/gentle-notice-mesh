// Shares this desk's read actions with the sites that call its network.
// The definitions (including callerOrigins) live in ../site-actions.js so
// the page and the bridge can never drift apart.
export { registerActions } from "../site-actions.js";
