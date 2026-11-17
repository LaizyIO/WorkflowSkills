import React from "react";
import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { scenes, TRANSITION } from "./timeline";
import { SceneView } from "./scenes";

export const Presentation: React.FC = () => (
  <TransitionSeries>
    {scenes.flatMap((s, i) => [
      ...(i
        ? [<TransitionSeries.Transition key={`t-${s.id}`} presentation={fade()} timing={linearTiming({ durationInFrames: TRANSITION })} />]
        : []),
      <TransitionSeries.Sequence key={s.id} name={s.titre} durationInFrames={s.frames}>
        <SceneView scene={s} />
      </TransitionSeries.Sequence>,
    ])}
  </TransitionSeries>
);
