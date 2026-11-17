// Shared paths and settings of the video project.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const config = JSON.parse(readFileSync(path.join(root, "video.config.json"), "utf8"));
export const narration = () => JSON.parse(readFileSync(path.join(root, "script", "narration.json"), "utf8"));
/** Exactly what is sent to the voice service for a scene, and therefore what is billed. */
export const spoken = (texte) => texte.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
