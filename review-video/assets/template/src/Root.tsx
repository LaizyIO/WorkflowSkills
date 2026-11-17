import React from "react";
import { Composition } from "remotion";
import { FPS, totalFrames } from "./timeline";
import { Presentation } from "./Presentation";

export const RemotionRoot: React.FC = () => (
  <Composition id="ReviewVideo" component={Presentation} width={1920} height={1080} fps={FPS} durationInFrames={totalFrames()} />
);
