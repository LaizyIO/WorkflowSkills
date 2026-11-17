import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";
import config from "../video.config.json";

type Brand = {
  logo?: string | null;
  motif?: string | null;
  polices?: { fichier: string; graisse: number }[];
  couleurs: { fond: string; accent: string; secondaire: string; attention: string; texte: string; texteDoux: string };
};
export const brand = config.marque as unknown as Brand;
export const bandeau = (config as { bandeau?: string }).bandeau ?? config.titre;

// Polices de la marque du projet, fournies dans public/ ; sinon police système.
const fonts = brand.polices ?? [];
for (const f of fonts) loadFont({ family: "Marque", url: staticFile(f.fichier), weight: String(f.graisse) });
export const fontFamily = fonts.length ? "Marque, system-ui, sans-serif" : "system-ui, 'Segoe UI', sans-serif";
export const color = brand.couleurs;
