import { useEffect, useState } from "react";
import { api } from "../api.js";
import { getModelMode, onModelsChanged, setModelMode, subscribeModelMode } from "./modelMode.js";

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
  return { models, installed: raw.models, usual: raw.default, cloud: raw.cloud, auto: raw.auto, mode, cloudOn, autoOn, hosted: raw.hosted, ready: raw.ready };
}
