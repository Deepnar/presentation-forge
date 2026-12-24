import { test, after } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtemp, rm, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import JSZip from "jszip";
import sharp from "sharp";

const scratch = await mkdtemp(path.join(tmpdir(), "forge-pictures-"));
process.env.FORGE_CONFIG_DIR = scratch;
const { documentPictures, listPictures, pagesToRead, writePictures } = await import("../src/ai/document-pictures.js");
const { captionIn, isListed, pictureFor } = await import("../packages/brief/captions.js");
const { stageUpload, readStagedPictures, sweepStagedUploads, uploadStageDir } = await import("../src/ai/upload.js");
const { frameLabel } = await import("../src/ai/generate.js");
after(() => rm(scratch, { recursive: true, force: true }));

const has = (bin) => { try { execSync(`command -v ${bin}`, { stdio: "pipe" }); return true; } catch { return false; } };
const poppler = has("pdftohtml") ? false : "poppler is not installed";
const office = poppler || (has("soffice") ? false : "LibreOffice is not installed");

/** Red on the left half, blue on the right. */
const halves = async (width = 400, height = 200) => sharp({ create: { width, height, channels: 3, background: "#c00000" } })
  .composite([{ input: await sharp({ create: { width: width / 2, height, channels: 3, background: "#0000c0" } }).png().toBuffer(), left: width / 2, top: 0 }]).png().toBuffer();
const colourAt = async (bytes, fx, fy = 0.5) => {
  const { data, info } = await sharp(bytes).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const i = (Math.floor(fy * info.height) * info.width + Math.floor(fx * info.width)) * info.channels;
  return data[i] > 120 && data[i + 2] < 90 ? "red" : data[i + 2] > 120 && data[i] < 90 ? "blue" : `${data[i]},${data[i + 1]},${data[i + 2]}`;
};

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const say = (text) => `<w:p><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
const drawing = ({ inches = 3, cut = "" } = {}) => { const [cx, cy] = [inches * 914400, inches * 457200].map(Math.round); return `<w:r><w:drawing><wp:inline><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="1" name="p"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="p"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId9"/>${cut}<a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`; };
const picture = (opts) => `<w:p>${drawing(opts)}</w:p>`;
async function word(body) {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file("_rels/.rels", '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file("word/_rels/document.xml.rels", '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/></Relationships>');
  zip.file("word/media/image1.png", await halves());
  zip.file("word/document.xml", `<?xml version="1.0"?><w:document ${NS}><w:body>${body.join("")}</w:body></w:document>`);
  return zip.generateAsync({ type: "nodebuffer" });
}

test("a Word file gives the picture beside each caption, and nothing for the rest", async () => {
  const found = await documentPictures(await word([
    say("LIST OF FIGURES"), say("Figure 1.1 The controller ........ 4"),
    picture({ inches: 0.4 }), say("Figure 1.0: A logo is no figure"),
    say("The controller has two halves, as Figure 1.1 shows below in some detail for the reader."),
    picture(), say(""), say("Figure 1.1: The controller and its halves"),
    say("Figure 1.1 shows that both halves are needed."),
    picture({ cut: '<a:srcRect l="50000"/>' }), say("Fig. 2: Its right half alone"),
    say("A paragraph of the report that speaks about something else entirely here."),
    say("Figure 3: Named and never drawn"),
  ]), "docx");
  assert.deepEqual(found.map((p) => [p.name, p.caption]), [["Figure 1.1", "The controller and its halves"], ["Figure 2", "Its right half alone"]]);
  assert.deepEqual([await colourAt(found[0].bytes, 0.2), await colourAt(found[0].bytes, 0.8)], ["red", "blue"]);
  assert.deepEqual([found[1].width, await colourAt(found[1].bytes, 0.1)], [200, "blue"], "cut as it is cut in Word");
});

test("a caption above its picture takes it, unless that picture has its own", async () => {
  const found = await documentPictures(await word([
    say("Figure 1: Set above"), picture(), say("A sentence that follows the first figure in the text of the report."),
    say("Figure 2: Nothing here"), picture(), say("Figure 3: The owner of the picture"),
  ]), "docx");
  assert.deepEqual(found.map((p) => p.name), ["Figure 1", "Figure 3"]);
});

test("a figure of two pictures is taken whole, as the page shows it", { skip: office }, async () => {
  const found = await documentPictures(await word([say("Both halves of the controller are set out next to one another in this figure."), `<w:p>${drawing({ inches: 2 })}${drawing({ inches: 2 })}</w:p>`, say("Figure 1: Side by side")]), "docx");
  assert.equal(found.length, 1);
  assert.deepEqual([await colourAt(found[0].bytes, 0.1), await colourAt(found[0].bytes, 0.4), await colourAt(found[0].bytes, 0.6), await colourAt(found[0].bytes, 0.9)], ["red", "blue", "red", "blue"]);
});

/** A small PDF: each page a list of ["text", x, y, size, words], ["box", x, y, w, h] and ["image", x, y, w, h], measured from the top. */
function pdf(pages) {
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  const rgb = "c00000".repeat(1) + "0000c0";
  objects.push(`<< /Type /XObject /Subtype /Image /Width 2 /Height 1 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /ASCIIHexDecode /Length ${rgb.length + 1} >>\nstream\n${rgb}>\nendstream`);
  const kids = pages.map((items) => {
    const content = items.map(([kind, x, y, a, b]) => kind === "text" ? `BT /F1 ${a} Tf ${x} ${792 - y} Td (${b}) Tj ET` : kind === "box" ? `2 w ${x} ${792 - y - b} ${a} ${b} re S` : `q ${a} 0 0 ${b} ${x} ${792 - y - b} cm /I1 Do Q`).join("\n");
    objects.push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${objects.length} 0 R /Resources << /Font << /F1 3 0 R >> /XObject << /I1 4 0 R >> >> >>`);
    return `${objects.length} 0 R`;
  });
  objects[1] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${kids.length} >>`;
  let out = "%PDF-1.4\n"; const at = [];
  objects.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, "latin1");
}
const PROSE = "The controller reads its sensors every minute and opens the valve when the soil is dry again.";
const prose = (y) => ["text", 72, y, 11, PROSE];
const MARK = ["image", 180, 300, 250, 250];

test("a PDF gives the part of the page above each caption, and not what every page repeats", { skip: poppler }, async () => {
  const pages = [
    [MARK, prose(80), prose(95)],
    [MARK, prose(80), ["image", 100, 120, 300, 100], ["text", 150, 240, 10, "Figure 1: Two halves of the controller"], prose(270)],
    [MARK, prose(80), ["box", 120, 130, 90, 50], ["text", 130, 160, 9, "Sensor"], ["box", 300, 130, 90, 50], ["text", 310, 160, 9, "Valve"], ["text", 150, 210, 10, "Figure 2: Drawn with lines"], prose(240)],
    [MARK, prose(80), ["text", 150, 200, 10, "Figure 3: Left out by its author"], prose(230)],
    [MARK, prose(80), prose(95)],
  ];
  const found = await documentPictures(pdf(pages), "pdf");
  assert.deepEqual(found.map((p) => [p.name, p.caption]), [["Figure 1", "Two halves of the controller"], ["Figure 2", "Drawn with lines"]]);
  assert.deepEqual([await colourAt(found[0].bytes, 0.1), await colourAt(found[0].bytes, 0.9)], ["red", "blue"]);
  assert.ok(Math.abs(found[0].width / found[0].height - 3) < 0.1, `${found[0].width} by ${found[0].height}`);
  const drawn = found[1].width / found[1].height;
  assert.ok(drawn > 4 && drawn < 6.5, `the two boxes and what is between them, not the page: ${drawn}`);
});

test("only pages with a caption are opened, and two others to compare them with", () => {
  const text = Array.from({ length: 60 }, (_, i) => (i === 29 ? "Figure 4: The pump" : i === 2 ? "Figure 4: The pump ........ 30" : "words")).join("\f");
  assert.deepEqual(pagesToRead(text), [29, 30, 31]);
  assert.deepEqual(pagesToRead(text, ["Figure 9"]), []);
});

test("a file whose pictures cannot be read is still a file", async () => {
  assert.deepEqual(await documentPictures(Buffer.from("not a zip"), "docx"), []);
  assert.deepEqual(await documentPictures(Buffer.from("not a pdf"), "pdf"), []);
  assert.deepEqual(await documentPictures(Buffer.from("Figure 1: words"), "txt"), []);
});

test("an uploaded document keeps its pictures until a deck is made, and they go with it when it is swept", async () => {
  const bytes = await word([picture(), say("Figure 1: The controller")]);
  const { token } = await stageUpload({ name: "r.docx", text: "words", ext: "docx", words: 1 }, { bytes });
  const [found] = await readStagedPictures(token);
  assert.deepEqual([found.name, await colourAt(found.bytes, 0.1)], ["Figure 1", "red"]);
  assert.deepEqual(await readStagedPictures("../../etc"), []);
  const old = new Date(Date.now() - 72 * 3600e3);
  await utimes(path.join(uploadStageDir(), `${token}.json`), old, old);
  await sweepStagedUploads();
  assert.deepEqual(await readStagedPictures(token), []);
});

test("the frame's own words find its picture, by caption where two files have the same number", async () => {
  const dir = path.join(scratch, "deck");
  const bytes = await halves();
  await writePictures(dir, [{ name: "Figure 1", caption: "Yearly rainfall in the valley", ext: "png", bytes, width: 1, height: 1, from: "a.docx" }, { name: "Figure 1", caption: "Block diagram of the pump controller", ext: "png", bytes, width: 1, height: 1, from: "b.docx" }]);
  const list = await listPictures(dir);
  const label = frameLabel({ from: "document", figure: "Figure 1", shows: "Block diagram of the pump controller" });
  assert.equal(pictureFor(label, list).from, "b.docx");
  assert.equal(pictureFor(frameLabel({ from: "document", figure: "Figure 7", shows: "Anything" }), list), null);
  assert.equal(pictureFor(frameLabel({ from: "person", shows: "Figure 1 of your album" }), list), null);
  assert.deepEqual([captionIn("Figure 2 shows the pump."), isListed("Figure 2 The pump ........ 12"), isListed("Figure 2: The pump")], [null, true, false]);
});

test("a PDF is read as text and known by its first page; one that cannot be opened says so plainly", { skip: poppler }, async () => {
  const { ingestUpload } = await import("../src/ai/upload.js");
  const { firstPage } = await import("../src/ai/document-pictures.js");
  const file = pdf([[prose(80), prose(95)], [["text", 72, 80, 11, "The second page"]]]);
  const read = await ingestUpload(file, { name: "notes.pdf" });
  assert.match(read.text, /opens the valve when the soil is dry again\.[\s\S]*The second page/);
  assert.match(await firstPage(file), /^data:image\/webp;base64,/);
  await assert.rejects(ingestUpload(Buffer.from("not a pdf at all"), { name: "x.pdf" }), (err) => /could not be opened/.test(err.message) && !/pdftotext|\/tmp/.test(err.message));
});
