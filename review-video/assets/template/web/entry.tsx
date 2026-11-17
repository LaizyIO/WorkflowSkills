// Page opened by scripts/render.mjs: renders the composition in the browser itself.
import { renderMediaOnWeb } from "@remotion/web-renderer";
import { Presentation } from "../src/Presentation";
import { FPS, totalFrames } from "../src/timeline";

type W = Window & { render?: unknown; save?: unknown; progress?: unknown; blob?: Blob };
const w = window as W;

w.render = async (range: [number, number] | null, muted: boolean, licenseKey: string) => {
  const t0 = performance.now();
  const { getBlob } = await renderMediaOnWeb({
    composition: { component: Presentation, id: "ReviewVideo", width: 1920, height: 1080, fps: FPS, durationInFrames: totalFrames() },
    frameRange: range,
    muted,
    licenseKey,
    videoBitrate: "very-high",
    hardwareAcceleration: "prefer-hardware",
    pageResponsiveness: "disabled",
    onProgress: (p) => (w.progress = p),
  });
  w.blob = await getBlob();
  return { ms: performance.now() - t0, frames: range ? range[1] - range[0] + 1 : totalFrames() };
};

w.save = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(w.blob!);
  a.download = "video.mp4";
  document.body.appendChild(a);
  a.click();
};
