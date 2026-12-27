// GentleNotice Mesh edit (documented in the repo README): the upstream
// minified LangChain bundle (1.6 MB, not line-auditable) was removed from
// this static deployment after a static security audit. The reference
// runtime only loads this module for the opt-in ?runner=langchain loop,
// which is disabled when deployment.mode is "static" (see ../index.js).
// This stub fails closed if anything ever imports it.
export async function runAgentLangChain() {
  throw new Error("LangChain runner removed from this static deployment.");
}
export default runAgentLangChain;
