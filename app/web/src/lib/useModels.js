import { useEffect, useState } from "react";
import { api } from "../api.js";
import { getModelMode, onModelsChanged, setModelMode, subscribeModelMode } from "./modelMode.js";

export function anonymizeModel(name) {
  if (!name) return name;
  const n = String(name).toLowerCase();
  if (n.includes("tcet") || n === "auto") return "Forge";  // "tcet" for decks made before the rename
  return name;
}

export function useModels() {
  const [raw, setRaw] = useState({ models: [], default: "", cloud: null, auto: null, hosted: false, ready: false });
  const [mode, setMode] = useState(getModelMode());

  useEffect(() => {
    const load = () => api.models()
      .then((r) => {
        setRaw({
          models: r.models ?? [],
          default: r.default ?? "",
          cloud: r.cloud ?? null,
          auto: r.auto ?? null,
          hosted: Boolean(r.hosted),
          ready: true,
        });
        setModelMode(r.route);
      })
      .catch(() => {});
    load();
    const offs = [subscribeModelMode(setMode), onModelsChanged(load)];
    return () => offs.forEach((off) => off());
  }, []);

  const autoOn = mode === "auto" && Boolean(raw.auto?.models?.length);
  const cloudOn = mode === "cloud" && Boolean(raw.cloud?.models?.length);
  const models = autoOn ? raw.auto.models : cloudOn ? raw.cloud.models : raw.models;
  const rawDefault = autoOn ? raw.auto.models[0] : cloudOn ? raw.cloud.models[0] : raw.default;
  const defaultModel = anonymizeModel(rawDefault);
  return { models, cloud: raw.cloud, auto: raw.auto, mode, cloudOn, autoOn, hosted: raw.hosted, ready: raw.ready, defaultModel, rawDefault };
}
