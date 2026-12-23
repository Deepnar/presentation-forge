// Files a person adds to a project as material — a report to treat as the
// truth, a deck to take the look from, a dataset — kept with the text read
// out of them so the Assistant can use them. Deleting the project removes
// them with it. The bytes themselves are not kept: what a project needs from
// a file is its text and its role.
export const FILE_ROLES = Object.freeze(["source", "source-of-truth", "visual-reference", "template", "brand", "dataset", "asset", "unknown"]);
export const FILE_LIMITS = Object.freeze({ bytes: 40 * 1024 * 1024, chars: 400000, perProject: 50 });

export function fileSchema(dialect) {
  if (!['sqlite', 'postgres'].includes(dialect)) throw new Error('Invalid file adapter.');
  const integer = dialect === 'postgres' ? 'BIGINT' : 'INTEGER';
  return `
    CREATE TABLE IF NOT EXISTS v2_project_files (
      project_id TEXT NOT NULL REFERENCES v2_projects(id) ON DELETE CASCADE,
      id TEXT NOT NULL,
      name TEXT NOT NULL,
      kind TEXT NOT NULL,
      role TEXT NOT NULL,
      size ${integer} NOT NULL,
      chars ${integer} NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (project_id, id)
    );
  `;
}

// Slide layouts a person saved to reuse (F4c, F6b): a cleaned scene, a name
// and the pictures it shows. They are the account's, not a project's, so they
// are offered in every project and outlive the one they were saved from. An
// install without accounts keeps them under the empty owner.
export const LAYOUT_LIMITS = Object.freeze({ perAccount: 100, nameChars: 80, sceneChars: 200000, pictureBytes: 300 * 1024 * 1024 });
export function layoutSchema(dialect) {
  if (!['sqlite', 'postgres'].includes(dialect)) throw new Error('Invalid layout adapter.');
  const integer = dialect === 'postgres' ? 'BIGINT' : 'INTEGER';
  const blob = dialect === 'postgres' ? 'BYTEA' : 'BLOB';
  return `
    CREATE TABLE IF NOT EXISTS v2_project_layouts (
      project_id TEXT NOT NULL REFERENCES v2_projects(id) ON DELETE CASCADE,
      id TEXT NOT NULL,
      name TEXT NOT NULL,
      scene TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (project_id, id)
    );
    CREATE TABLE IF NOT EXISTS v2_layouts (
      owner TEXT NOT NULL,
      id TEXT NOT NULL,
      name TEXT NOT NULL,
      scene TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (owner, id)
    );
    CREATE TABLE IF NOT EXISTS v2_layout_assets (
      owner TEXT NOT NULL,
      layout_id TEXT NOT NULL,
      hash TEXT NOT NULL,
      mime TEXT NOT NULL,
      width ${integer} NOT NULL,
      height ${integer} NOT NULL,
      size ${integer} NOT NULL,
      bytes ${blob} NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (owner, layout_id, hash),
      FOREIGN KEY (owner, layout_id) REFERENCES v2_layouts(owner, id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_v2_layout_assets_hash ON v2_layout_assets(hash);
  `;
}
// Layouts were a project's until 2026-12-23. Their table stays only for these
// statements to empty: each row, with its pictures, moves to its owner.
export const MOVE_PROJECT_LAYOUTS = Object.freeze([
  `INSERT INTO v2_layouts (owner,id,name,scene,created_at)
     SELECT COALESCE(p.owner,''), l.id, l.name, l.scene, l.created_at
     FROM v2_project_layouts l JOIN v2_projects p ON p.id=l.project_id WHERE true ON CONFLICT DO NOTHING`,
  `INSERT INTO v2_layout_assets (owner,layout_id,hash,mime,width,height,size,bytes,created_at)
     SELECT COALESCE(p.owner,''), l.id, a.hash, a.mime, a.width, a.height, a.size, a.bytes, a.created_at
     FROM v2_project_layouts l JOIN v2_projects p ON p.id=l.project_id
     JOIN v2_project_assets a ON a.project_id=l.project_id AND l.scene LIKE '%asset:' || a.hash || '%' WHERE true ON CONFLICT DO NOTHING`,
  `DELETE FROM v2_project_layouts`,
]);

// Written documents a project produced (F7): the report as its structured
// spec, rendered to .docx on download so the donor and fonts in force then
// are the ones used. Several kept, newest first, so a regeneration never
// silently replaces the one the person already read.
export const DOCUMENT_KINDS = Object.freeze(["report"]);
export const DOCUMENT_LIMITS = Object.freeze({ perProject: 20, bodyChars: 600000, titleChars: 200 });
export function documentSchema() {
  return `
    CREATE TABLE IF NOT EXISTS v2_project_documents (
      project_id TEXT NOT NULL REFERENCES v2_projects(id) ON DELETE CASCADE,
      id TEXT NOT NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      basis_revision INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (project_id, id)
    );
  `;
}
