import React from "react";
import { Audio, Video } from "@remotion/media";
import { AbsoluteFill, Easing, Img, interpolate, Sequence, staticFile, useCurrentFrame } from "remotion";
import { FPS, LEAD, profil, scenes, views, type Clip, type Scene } from "./timeline";
import { bandeau, brand, color, fontFamily } from "./theme";

const ease = Easing.bezier(0.22, 1, 0.36, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const appear = (frame: number, at: number, d = 14) => ({
  opacity: interpolate(frame, [at, at + d], [0, 1], clamp),
  translate: `0px ${interpolate(frame, [at, at + d + 4], [22, 0], { ...clamp, easing: ease })}px`,
});
const veil = (alpha: number) => `rgba(255,255,255,${alpha})`;

const Voice: React.FC<{ scene: Scene }> = ({ scene }) => (
  <Sequence from={LEAD} layout="none">
    <Audio src={staticFile(scene.audio)} />
  </Sequence>
);

/** Phrase en cours de la voix off. */
const Subtitle: React.FC<{ scene: Scene; size: number; minHeight: number }> = ({ scene, size, minHeight }) => {
  const frame = useCurrentFrame();
  const t = (frame - LEAD) / FPS;
  let i = 0;
  scene.phrases.forEach((p, k) => {
    if (p.from <= t) i = k;
  });
  const since = frame - LEAD - scene.phrases[i].from * FPS;
  return (
    <div style={{ fontSize: size, lineHeight: 1.32, fontWeight: 600, minHeight, ...appear(since, 0, 8) }}>
      {scene.phrases[i].text}
    </div>
  );
};

/** Carton animé : introduction, transition ou conclusion, décrit dans le script. */
export const CardScene: React.FC<{ scene: Scene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const c = scene.carton!;
  const at = (k: number) => LEAD + k * scene.seconds * FPS;
  return (
    <AbsoluteFill style={{ background: color.fond, fontFamily, color: color.texte }}>
      {brand.motif ? (
        <Img src={staticFile(brand.motif)} style={{ position: "absolute", right: -260, bottom: -90, width: 1250 }} />
      ) : null}
      <AbsoluteFill style={{ background: `linear-gradient(90deg, ${color.fond} 30%, transparent 78%)` }} />
      <Voice scene={scene} />
      {brand.logo ? (
        <div style={{ position: "absolute", left: 130, top: 96 }}>
          <Img src={staticFile(brand.logo)} style={{ width: 330 }} />
        </div>
      ) : null}
      <div style={{ position: "absolute", left: 130, top: brand.logo ? 250 : 130, width: 1400 }}>
        {c.surtitre ? <div style={{ fontSize: 30, fontWeight: 600, color: color.secondaire, ...appear(frame, 0) }}>{c.surtitre}</div> : null}
        <div style={{ fontSize: c.grand ? 150 : 84, fontWeight: 700, lineHeight: 1.04, ...appear(frame, 4, 18) }}>{c.titre}</div>
        {c.sousTitre ? <div style={{ fontSize: 44, color: color.texteDoux, marginTop: 14, ...appear(frame, 16) }}>{c.sousTitre}</div> : null}
        {c.blocs ? (
          <div style={{ display: "flex", gap: 22, marginTop: 56, alignItems: "stretch" }}>
            {c.blocs.map((b) => (
              <div
                key={b.texte}
                style={{
                  padding: "22px 30px",
                  borderRadius: 10,
                  fontSize: 34,
                  fontWeight: 600,
                  background: b.fort ? color.accent : veil(0.1),
                  border: b.fort ? "none" : `1px solid ${veil(0.22)}`,
                  ...appear(frame, at(b.at)),
                }}
              >
                {b.texte}
                {b.detail ? <div style={{ fontSize: 24, fontWeight: 400, marginTop: 4, color: b.fort ? color.texte : color.texteDoux }}>{b.detail}</div> : null}
              </div>
            ))}
          </div>
        ) : null}
        {c.etiquettes ? (
          <div style={{ display: "flex", gap: 14, marginTop: 34, flexWrap: "wrap" }}>
            {c.etiquettes.liste.map((e, i) => (
              <div key={e} style={{ padding: "10px 18px", borderRadius: 10, fontSize: 24, fontWeight: 600, background: veil(0.1), border: `1px solid ${veil(0.22)}`, ...appear(frame, at(c.etiquettes!.at) + i * 5) }}>
                {e}
              </div>
            ))}
          </div>
        ) : null}
        {c.liste ? (
          <div style={{ marginTop: 44 }}>
            {c.liste.map((l, i) => (
              <div key={l.texte} style={{ display: "flex", alignItems: "center", gap: 26, marginTop: 24, fontSize: 46, ...appear(frame, at(l.at)) }}>
                <span style={{ width: 56, height: 56, borderRadius: 28, background: color.accent, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 30, fontWeight: 700, flexShrink: 0 }}>{i + 1}</span>
                {l.texte}
              </div>
            ))}
          </div>
        ) : null}
        {c.note ? <div style={{ fontSize: 30, color: color.texteDoux, marginTop: 34, ...appear(frame, at(c.note.at)) }}>{c.note.texte}</div> : null}
        {c.encadre ? (
          <div style={{ marginTop: 60, fontSize: 34, padding: "20px 28px", borderRadius: 10, border: `2px dashed ${color.attention}`, display: "inline-block", ...appear(frame, at(c.encadre.at)) }}>
            {c.encadre.texte}
          </div>
        ) : null}
      </div>
      {c.liste ? null : (
        <div style={{ position: "absolute", left: 130, right: 620, bottom: 70, color: color.texteDoux }}>
          <Subtitle scene={scene} size={30} minHeight={84} />
        </div>
      )}
    </AbsoluteFill>
  );
};

type View = { s: number; x: number; y: number };
const CAMERA_SECONDS = 0.9;
const viewFor = (box: Clip["camera"][number]["box"], max: number, W: number, H: number): View => {
  if (!box) return { s: 1, x: 0, y: 0 };
  const s = Math.max(1, Math.min(max, W / box.w, H / box.h));
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  return { s, x: Math.max(0, Math.min(W - W / s, cx - W / s / 2)), y: Math.max(0, Math.min(H - H / s, cy - H / s / 2)) };
};
const mix = (a: View, b: View, k: number): View => {
  const e = ease(Math.max(0, Math.min(1, k)));
  return { s: Math.exp(Math.log(a.s) + (Math.log(b.s) - Math.log(a.s)) * e), x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e };
};
const cameraAt = (clip: Clip, t: number): View => {
  let from = viewFor(null, 1, clip.width, clip.height);
  let to = from;
  let at = -Infinity;
  for (const k of clip.camera ?? []) {
    if (k.t > t) break;
    from = mix(from, to, (k.t - at) / CAMERA_SECONDS);
    to = viewFor(k.box, k.max ?? 1.7, clip.width, clip.height);
    at = k.t;
  }
  return mix(from, to, (t - at) / CAMERA_SECONDS);
};

/** Une vue de l'application : la capture cadrée à gauche, le contexte et la voix à droite. */
export const ViewScene: React.FC<{ scene: Scene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const clip = scene.clip!;
  const offset = Math.max(0, clip.start - LEAD / FPS);
  const t = offset + frame / FPS;
  const scale = 1320 / clip.width;
  const w = clip.width * scale;
  const h = clip.height * scale;
  const cam = cameraAt(clip, t);
  const who = profil(scene.profil);
  const n = views.indexOf(scene) + 1;
  const previousView = views[n - 2];
  const newProfile = !!who && previousView?.profil !== scene.profil;
  const BAR = 44;
  const progress = interpolate(frame, [LEAD, LEAD + scene.seconds * FPS], [0, 1], clamp);
  return (
    <AbsoluteFill style={{ background: color.fond, fontFamily, color: color.texte }}>
      <Voice scene={scene} />
      <div style={{ position: "absolute", left: 56, top: (1080 - h - BAR) / 2, borderRadius: 14, overflow: "hidden", background: "#ffffff", boxShadow: "0 30px 80px rgba(0,0,0,.4)" }}>
        <div style={{ height: BAR, display: "flex", alignItems: "center", gap: 10, padding: "0 18px", background: "#ececf2" }}>
          {[0, 1, 2].map((i) => (
            <span key={i} style={{ width: 12, height: 12, borderRadius: 6, background: "#c9c9d6" }} />
          ))}
          <span style={{ marginLeft: 20, padding: "5px 16px", borderRadius: 8, background: "#ffffff", color: "#5f5f6e", fontSize: 17 }}>{bandeau}</span>
        </div>
        <div style={{ width: w, height: h, overflow: "hidden" }}>
          <div style={{ width: w, height: h, transformOrigin: "0 0", transform: `translate(${-cam.x * scale * cam.s}px, ${-cam.y * scale * cam.s}px) scale(${cam.s})` }}>
            <Video src={staticFile(clip.file)} trimBefore={Math.round(offset * FPS)} muted style={{ width: w, height: h, display: "block" }} />
          </div>
        </div>
      </div>
      <div style={{ position: "absolute", left: 1416, right: 48, top: 92, bottom: 92, display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: 22, fontWeight: 600, color: color.secondaire, ...appear(frame, 0) }}>
          Vue {n} sur {views.length}
        </div>
        <div style={{ fontSize: 44, fontWeight: 700, lineHeight: 1.1, marginTop: 10, ...appear(frame, 3) }}>{scene.titre}</div>
        {who ? (
          <div style={{ marginTop: 22, padding: "14px 16px", borderRadius: 10, background: newProfile ? color.accent : veil(0.09), ...appear(frame, 8) }}>
            <div style={{ fontSize: 24, fontWeight: 700 }}>{who.nom}</div>
            <div style={{ fontSize: 20, color: newProfile ? color.texte : color.texteDoux }}>{who.role}</div>
          </div>
        ) : null}
        <div style={{ flex: 1 }} />
        <Subtitle scene={scene} size={29} minHeight={310} />
        <div style={{ height: 6, borderRadius: 3, background: veil(0.18), marginTop: 18 }}>
          <div style={{ height: 6, borderRadius: 3, width: `${progress * 100}%`, background: color.accent }} />
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const SceneView: React.FC<{ scene: Scene }> = ({ scene }) => (scene.type === "vue" ? <ViewScene scene={scene} /> : <CardScene scene={scene} />);
export { scenes };
