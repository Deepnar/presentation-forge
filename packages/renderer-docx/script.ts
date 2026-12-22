// @forge/renderer-docx — a speaker script as its own .docx: a document read
// from while standing up, so large type, a heading per slide to find one's
// place by, and no institutional chrome (it is never handed in). It needs no
// donor template, unlike the report.
import JSZip from "jszip";
import { esc } from "./body.ts";

export interface ScriptSlide { title: string; notes: string; presenter?: string }
export interface SpeakerScript { title: string; slides: readonly ScriptSlide[] }

// A steady speaking pace, for the time printed at the top.
const WORDS_PER_MINUTE = 140;

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;

// XML 1.0 has no place for these, and one in a pasted note makes Word refuse
// the whole file.
// eslint-disable-next-line no-control-regex
const clean = (s: unknown): string => String(s ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "");

const para = (style: string, text: unknown): string =>
  `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr><w:r><w:t xml:space="preserve">${esc(clean(text))}</w:t></w:r></w:p>`;

export function scriptSummary(script: SpeakerScript): string {
  const said = script.slides.reduce((n, s) => n + words(s.notes), 0);
  const minutes = Math.max(1, Math.round(said / WORDS_PER_MINUTE));
  const count = script.slides.length;
  return `${count} slide${count === 1 ? "" : "s"}, about ${minutes} minute${minutes === 1 ? "" : "s"} of speaking`;
}

function body(script: SpeakerScript): string {
  const out = [para("Title", script.title), para("Subtitle", `Speaker script. ${scriptSummary(script)}.`)];
  script.slides.forEach((slide, i) => {
    out.push(para("Heading1", slide.title ? `${i + 1}. ${slide.title}` : `Slide ${i + 1}`));
    if (slide.presenter) out.push(para("Presenter", slide.presenter));
    const lines = clean(slide.notes).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length) out.push(...lines.map((l) => para("Normal", l)));
    else out.push(para("Empty", "No notes for this slide."));
  });
  return out.join("");
}

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const style = (id: string, name: string, ppr: string, rpr: string, isDefault = false): string =>
  `<w:style w:type="paragraph"${isDefault ? ' w:default="1"' : ""} w:styleId="${id}"><w:name w:val="${name}"/>` +
  `${isDefault ? "" : '<w:basedOn w:val="Normal"/><w:next w:val="Normal"/>'}<w:qFormat/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
const size = (pt: number): string => `<w:sz w:val="${pt * 2}"/><w:szCs w:val="${pt * 2}"/>`;

const STYLES = `${HEAD}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr>` +
  '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault></w:docDefaults>' +
  style("Normal", "Normal", '<w:widowControl/><w:spacing w:after="160" w:line="324" w:lineRule="auto"/>', size(14), true) +
  style("Title", "Title", '<w:spacing w:after="60" w:line="264" w:lineRule="auto"/>', `<w:b/>${size(26)}`) +
  style("Subtitle", "Subtitle", '<w:spacing w:after="240"/>', `<w:color w:val="595959"/>${size(12)}`) +
  style("Heading1", "heading 1", '<w:keepNext/><w:keepLines/><w:spacing w:before="400" w:after="100" w:line="264" w:lineRule="auto"/><w:outlineLvl w:val="0"/>', `<w:b/>${size(16)}`) +
  style("Presenter", "Presenter", '<w:keepNext/><w:spacing w:after="80"/>', `<w:color w:val="595959"/>${size(12)}`) +
  style("Empty", "Empty slide", "", `<w:i/><w:color w:val="595959"/>${size(12)}`) +
  style("Footer", "footer", '<w:spacing w:after="0"/><w:jc w:val="center"/>', `<w:color w:val="595959"/>${size(10)}`) +
  "</w:styles>";

const FOOTER = `${HEAD}<w:ftr ${W}><w:p><w:pPr><w:pStyle w:val="Footer"/></w:pPr>` +
  '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>' +
  '<w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>';

const TYPES = `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
  ["document.main:document", "styles:styles", "footer:footer1"].map((p) => { const [type, file] = p.split(":"); return `<Override PartName="/word/${file}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${type}+xml"/>`; }).join("") +
  "</Types>";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const rels = (list: [string, string][]): string => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${type}" Target="${target}"/>`).join("")}</Relationships>`;

export async function renderScriptDocx(script: SpeakerScript): Promise<Uint8Array> {
  const zip = new JSZip();
  // One fixed date, so the same script is the same bytes.
  const put = (name: string, xml: string) => zip.file(name, xml, { date: new Date("2000-01-01T00:00:00Z") });
  put("[Content_Types].xml", TYPES);
  put("_rels/.rels", rels([["officeDocument", "word/document.xml"]]));
  put("word/_rels/document.xml.rels", rels([["styles", "styles.xml"], ["footer", "footer1.xml"]]));
  put("word/styles.xml", STYLES);
  put("word/footer1.xml", FOOTER);
  put("word/document.xml", `${HEAD}<w:document ${W}><w:body>${body(script)}<w:sectPr><w:footerReference w:type="default" r:id="rId2"/>` +
    '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1304" w:right="1304" w:bottom="1304" w:left="1304" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>');
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
