// What can be attached to a message, and what each file can be for.
export const DOCUMENTS = [".md", ".txt", ".markdown", ".docx", ".pdf"], PICTURES = [".png", ".jpg", ".jpeg", ".webp", ".gif"], POWERPOINT = ".pptx";
export const extOf = (name) => (/\.[a-z0-9]+$/i.exec(name ?? "")?.[0] ?? "").toLowerCase();
export const isPicture = (file) => PICTURES.includes(extOf(file.name)) || /^image\/(?:png|jpeg|webp|gif)$/.test(file.type ?? "");

export const USES = { material: "To write from", instructions: "The assignment", format: "Format to follow", picture: "For the slides" };

const SMALL = 240;
/** A picture made small enough to keep with the message it was sent in. */
export async function smallPicture(file) {
  const image = await createImageBitmap(file), side = Math.min(image.width, image.height), scale = Math.min(1, SMALL / side);
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(Math.min(image.width * scale, SMALL * 1.6)), height: Math.round(Math.min(image.height * scale, SMALL * 1.6)) });
  const g = canvas.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(image, (canvas.width - image.width * scale) / 2, (canvas.height - image.height * scale) / 2, image.width * scale, image.height * scale);
  image.close?.();
  return canvas.toDataURL("image/jpeg", 0.6);
}

/** What of an attached file goes along with the message. */
export const sentFile = ({ token, name, words, is, set, shows, thumb, preview }) => Object.fromEntries(Object.entries({ token, name, words, is, set, shows: shows?.trim(), thumb, preview: thumb ? undefined : preview?.slice(0, 260) }).filter(([, v]) => v));
/** What of a sent file its reader needs. */
export const fileAsked = ({ token, name, is, set, shows }) => ({ token, name, ...(is ? { is } : {}), ...(set ? { set } : {}), ...(shows ? { shows } : {}) });
