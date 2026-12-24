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

// The report and the script somebody asked for along with their slides. Both
// are written from the finished slides, so the editor starts them.
let beside = null;
export function askBeside(projectId, makes) { beside = makes.length ? { projectId, makes } : null; }
export function takeBeside(projectId) {
  if (beside?.projectId !== projectId) return [];
  const { makes } = beside;
  beside = null;
  return makes;
}
