// A request typed outside the editor, on its way to the Assistant of the
// project it is about. Kept in memory only and taken once, so a reload or a
// second visit never sends it again.
let waiting = null;

export function handOver(projectId, request) { waiting = { projectId, request }; }

export function takeHandover(projectId) {
  if (waiting?.projectId !== projectId) return null;
  const { request } = waiting;
  waiting = null;
  return request;
}
