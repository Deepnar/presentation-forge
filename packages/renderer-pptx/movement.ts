// Slides that follow one another with a movement, and things that come in on
// a click, as PowerPoint's own transitions and animations. The library has no
// word for either, so they are written into the slide once it is made.
import { ENTRANCE_MS, buildSteps, inOrder } from "../model/motion.ts";
import type { SlideScene } from "../model/scene.generated.ts";

/** Which of the slide's shapes, counted in file order, each moving element became. */
export type Drawn = Map<string, [from: number, to: number]>;

const TRANSITION = { fade: "<p:fade/>", push: '<p:push dir="l"/>', wipe: '<p:wipe dir="r"/>' } as const;
const PRESET = { fade: [10, 0], rise: [42, 0], wipe: [22, 8] } as const;
const NODE = { click: "clickEffect", after: "afterEffect", with: "withEffect" } as const;

export const moves = (scene: SlideScene): boolean => Boolean(scene.transition) || inOrder(scene.elements).length > 0;

function timing(scene: SlideScene, xml: string, drawn: Drawn): string {
  const shapes = [...xml.matchAll(/<p:(sp|pic|graphicFrame|cxnSp)>[\s\S]*?<\/p:\1>/g)].map((m) => ({ tag: m[1], xml: m[0], id: /<p:cNvPr\b[^>]*\bid="(\d+)"/.exec(m[0])?.[1] }));
  const byId = new Map(scene.elements.map((e) => [e.id, e]));
  const paragraphs = (s: (typeof shapes)[number]) => (s.xml.match(/<a:p>|<a:p /g) ?? []).length;
  // One line at a time only where every line became a paragraph of one shape.
  const { arrival, clicks } = buildSteps(scene.elements.map((e) => {
    const [from, to] = drawn.get(e.id) ?? [0, 0];
    if (!e.entrance?.lines || (to - from === 1 && paragraphs(shapes[from]) === e.paragraphs?.length)) return e;
    const { lines: _whole, ...entrance } = e.entrance;
    return { ...e, entrance };
  }));
  let next = 3;
  const built = new Map<string, boolean>(), byLine = new Set<string>();
  const effect = (id: string, kind: keyof typeof PRESET, node: string, line?: number): string => {
    const shape = shapes.find((s) => s.id === id)!, words = shape.tag === "sp", [preset, sub] = PRESET[kind];
    if (words && line === undefined) built.set(id, !/<p:spPr>(?:(?!<\/p:spPr>)[\s\S])*<a:noFill\/>/.test(shape.xml));
    if (line !== undefined) byLine.add(id);
    const target = line === undefined ? `<p:tgtEl><p:spTgt spid="${id}"/></p:tgtEl>` : `<p:tgtEl><p:spTgt spid="${id}"><p:txEl><p:pRg st="${line}" end="${line}"/></p:txEl></p:spTgt></p:tgtEl>`, own = next++;
    const slide = (axis: string, from: string) => `<p:anim calcmode="lin" valueType="num"><p:cBhvr><p:cTn id="${next++}" dur="${ENTRANCE_MS}" fill="hold"/>${target}<p:attrNameLst><p:attrName>${axis}</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst><p:tav tm="0"><p:val><p:strVal val="${from}"/></p:val></p:tav><p:tav tm="100000"><p:val><p:strVal val="#${axis}"/></p:val></p:tav></p:tavLst></p:anim>`;
    return `<p:par><p:cTn id="${own}" presetID="${preset}" presetClass="entr" presetSubtype="${sub}" fill="hold"${words ? ' grpId="0"' : ""} nodeType="${node}"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>`
      + `<p:set><p:cBhvr><p:cTn id="${next++}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>${target}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>`
      + `<p:animEffect transition="in" filter="${kind === "wipe" ? "wipe(left)" : "fade"}"><p:cBhvr><p:cTn id="${next++}" dur="${ENTRANCE_MS}"/>${target}</p:cBhvr></p:animEffect>`
      + (kind === "rise" ? slide("ppt_x", "#ppt_x") + slide("ppt_y", "#ppt_y+.1") : "")
      + "</p:childTnLst></p:cTn></p:par>";
  };
  const step = (cues: typeof arrival, byItself: boolean): string => {
    const outer = next++, moments = [...new Set(cues.map((c) => c.delay))];
    const inner = moments.map((delay) => {
      const own = next++;
      const made = cues.filter((c) => c.delay === delay).flatMap((c) => {
        const [from, to] = drawn.get(c.id) ?? [0, 0];
        if (c.line !== undefined) return [effect(shapes[from].id!, c.effect, NODE[byId.get(c.id)!.entrance!.start], c.line)];
        return shapes.slice(from, to).map((s, i) => effect(s.id!, c.effect, i ? NODE.with : NODE[byId.get(c.id)!.entrance!.start]));
      });
      return `<p:par><p:cTn id="${own}" fill="hold"><p:stCondLst><p:cond delay="${delay}"/></p:stCondLst><p:childTnLst>${made.join("")}</p:childTnLst></p:cTn></p:par>`;
    });
    return `<p:par><p:cTn id="${outer}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/>${byItself ? '<p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond>' : ""}</p:stCondLst><p:childTnLst>${inner.join("")}</p:childTnLst></p:cTn></p:par>`;
  };
  const steps = [...(arrival.length ? [step(arrival, true)] : []), ...clicks.map((c) => step(c, false))].join("");
  const turn = (name: string, event: string) => `<p:${name}><p:cond evt="${event}" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:${name}>`;
  const each = [...byLine].map((id) => `<p:bldP spid="${id}" grpId="0" build="p"/>`).join("");
  const builds = each + [...built].map(([id, filled]) => `<p:bldP spid="${id}" grpId="0"${filled ? ' animBg="1"' : ""}/>`).join("");
  return '<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek">'
    + `<p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${steps}</p:childTnLst></p:cTn>${turn("prevCondLst", "onPrev")}${turn("nextCondLst", "onNext")}</p:seq></p:childTnLst></p:cTn></p:par></p:tnLst>${builds ? `<p:bldLst>${builds}</p:bldLst>` : ""}</p:timing>`;
}

/** One slide's part with its movement written in. */
export function withMovement(xml: string, scene: SlideScene, drawn: Drawn): string {
  const comes = inOrder(scene.elements).some((e) => { const [a, b] = drawn.get(e.id) ?? [0, 0]; return b > a; });
  const after = (scene.transition ? `<p:transition spd="med">${TRANSITION[scene.transition]}</p:transition>` : "") + (comes ? timing(scene, xml, drawn) : "");
  const at = xml.lastIndexOf("</p:sld>"), map = /<\/p:clrMapOvr>|<p:clrMapOvr\s*\/>/.exec(xml);
  const cut = map ? map.index + map[0].length : at;
  return xml.slice(0, cut) + after + xml.slice(cut);
}
