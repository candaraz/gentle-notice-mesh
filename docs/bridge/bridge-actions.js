// Read actions GentleNotice Mesh shares with other agent sites through
// its action bridge. Static public information only: no visitor state,
// no situation data, nothing writable.
const CALLERS = ["*"]; // public read: same facts the page itself shows

class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: "get_state",
      description: "Read what GentleNotice Mesh is: a privacy-preserving " +
        "bereavement-admin mesh. Families share category-only situations; " +
        "each organisation desk is asked only after visitor consent; " +
        "checklists are deterministic. Demo organisations are fictional.",
      effect: "read",
      availability: "shared",
      callerOrigins: CALLERS,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ({
        ok: true,
        service: "GentleNotice Mesh",
        demo: true,
        organisations: ["bank_desk", "telco_desk", "utility_desk"],
        privacy: "Category-only descriptors; no names, identity, document " +
          "or account numbers are accepted or stored.",
        disclaimer: "Preparation help, not legal advice. Demo " +
          "organisations are fictional.",
      }),
    });
  }
}
export const registerActions = BridgeActions.registerActions;
