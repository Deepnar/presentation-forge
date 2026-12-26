#!/usr/bin/env node
// Writes the Word template reports are drawn on when nobody has uploaded one:
// A4, inch margins, a page number at the foot and nobody's name anywhere.
//   node tools/plain-report-template.mjs
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import { PLAIN_REPORT } from "../src/paths.js";

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG = "http://schemas.openxmlformats.org/package/2006";
const TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml";
const FACE = '<w:rFonts w:ascii="Times New Roman" w:eastAsia="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>';
const PAGE = ["begin", null, "separate", 1, "end"].map((k) =>
  `<w:r><w:rPr>${FACE}<w:sz w:val="20"/></w:rPr>${k === null ? '<w:instrText xml:space="preserve"> PAGE </w:instrText>' : k === 1 ? "<w:t>1</w:t>" : `<w:fldChar w:fldCharType="${k}"/>`}</w:r>`).join("");

const PARTS = {
  "[Content_Types].xml": `<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${
    [["document", "document.main"], ["styles", "styles"], ["settings", "settings"], ["footer1", "footer"], ["footer2", "footer"]]
      .map(([file, type]) => `<Override PartName="/word/${file}.xml" ContentType="${TYPE}.${type}+xml"/>`).join("")}</Types>`,
  "_rels/.rels": `<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`,
  "word/_rels/document.xml.rels": `<Relationships xmlns="${PKG}/relationships">${
    [["styles", "styles"], ["settings", "settings"], ["footer", "footer1"], ["footer", "footer2"]]
      .map(([type, file], i) => `<Relationship Id="rId${i + 1}" Type="${R}/${type}" Target="${file}.xml"/>`).join("")}</Relationships>`,
  "word/styles.xml": `<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr>${FACE}<w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`
    + '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>'
    + '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>'
    + ["a", "a0"].map((id) => `<w:style w:type="table" w:customStyle="1" w:styleId="${id}"><w:name w:val="Report ${id}"/><w:basedOn w:val="TableNormal"/></w:style>`).join("") + "</w:styles>",
  "word/settings.xml": `<w:settings ${W}><w:zoom w:percent="100"/><w:defaultTabStop w:val="720"/></w:settings>`,
  "word/footer1.xml": `<w:ftr ${W}><w:p><w:pPr><w:spacing w:after="0"/><w:jc w:val="center"/></w:pPr>${PAGE}</w:p></w:ftr>`,
  // The cover carries no number.
  "word/footer2.xml": `<w:ftr ${W}><w:p/></w:ftr>`,
  "word/document.xml": `<w:document ${W} xmlns:r="${R}"><w:body><w:p/><w:sectPr><w:footerReference w:type="default" r:id="rId3"/><w:footerReference w:type="first" r:id="rId4"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/><w:pgNumType w:start="1"/><w:cols w:space="720"/><w:titlePg/></w:sectPr></w:body></w:document>`,
};

const zip = new JSZip(), date = new Date(Date.UTC(2026, 0, 1));
for (const [name, xml] of Object.entries(PARTS)) zip.file(name, HEAD + xml, { date, createFolders: false });
await mkdir(PLAIN_REPORT, { recursive: true });
const out = path.join(PLAIN_REPORT, "plain.docx");
await writeFile(out, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
console.log(out);
