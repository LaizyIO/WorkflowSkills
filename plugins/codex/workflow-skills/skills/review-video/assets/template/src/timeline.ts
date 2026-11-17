import narration from "../script/narration.json";
import config from "../video.config.json";
import voix from "./voix.json";
import clips from "./clips.json";

import timing from "./timing.json";

// Partagé avec scripts/render.mjs, qui découpe le rendu par scène.
export const FPS = timing.fps;
export const LEAD = timing.lead; // images de silence avant la voix
export const TAIL = timing.tail; // images après la voix
export const TRANSITION = timing.transition;

export type Clip = {
  file: string;
  duration: number;
  start: number;
  width: number;
  height: number;
  camera: { t: number; box: { x: number; y: number; w: number; h: number } | null; max?: number }[];
};
/** Contenu d'un carton animé ; `at` est une part de la voix, de 0 à 1. */
export type Carton = {
  surtitre?: string;
  titre: string;
  grand?: boolean;
  sousTitre?: string;
  blocs?: { at: number; texte: string; detail?: string; fort?: boolean }[];
  etiquettes?: { at: number; liste: string[] };
  liste?: { at: number; texte: string }[];
  note?: { at: number; texte: string };
  encadre?: { at: number; texte: string };
};
export type Scene = {
  id: string;
  type: "carton" | "vue";
  titre: string;
  profil: string | null;
  seconds: number;
  frames: number;
  audio: string;
  clip: Clip | null;
  carton: Carton | null;
  phrases: { text: string; from: number }[];
  index: number;
};

const people = (config as { personnes?: Record<string, { nom: string; role: string }> }).personnes ?? {};
export const profil = (id: string | null) => (id ? people[id] ?? null : null);

// Sous-titres : une phrase à la fois, durée proportionnelle à sa longueur.
const split = (texte: string, seconds: number) => {
  const parts = texte.match(/[^.?!]+[.?!]+(\s|$)|[^.?!]+$/g)?.map((s) => s.trim()).filter(Boolean) ?? [texte];
  const total = parts.reduce((t, s) => t + s.length, 0);
  let acc = 0;
  return parts.map((text) => {
    const from = (acc / total) * seconds;
    acc += text.length;
    return { text, from };
  });
};

type Raw = { id: string; type?: string; titre: string; profil?: string | null; texte: string; carton?: Carton };
const V = voix as Record<string, { fichier: string; secondes: number }>;
const C = clips as unknown as Record<string, Clip>;
export const scenes: Scene[] = (narration.scenes as Raw[]).map((s, index) => {
  if (!V[s.id]) throw new Error(`Voix manquante pour la scène ${s.id} : lancer scripts/synthesize.mjs`);
  const type = s.type === "carton" || s.carton ? "carton" : "vue";
  if (type === "vue" && !C[s.id]) throw new Error(`Capture manquante pour la scène ${s.id} : lancer scripts/record.mjs`);
  const seconds = V[s.id].secondes;
  return {
    id: s.id,
    type,
    titre: s.titre,
    profil: s.profil ?? null,
    seconds,
    frames: LEAD + Math.ceil(seconds * FPS) + TAIL,
    audio: V[s.id].fichier,
    clip: type === "vue" ? C[s.id] : null,
    carton: type === "carton" ? s.carton ?? { titre: s.titre } : null,
    phrases: split(s.texte, seconds),
    index,
  };
});
export const views = scenes.filter((s) => s.type === "vue");
export const totalFrames = () => Math.max(1, scenes.reduce((t, s) => t + s.frames, 0) - TRANSITION * (scenes.length - 1));
