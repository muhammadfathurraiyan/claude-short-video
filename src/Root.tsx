import React from "react";
import { Composition } from "remotion";
import { TrojanShort, TROJAN_FRAMES } from "./videos/trojan/Trojan";

export const Root: React.FC = () => (
  <Composition id="TrojanShort" component={TrojanShort} durationInFrames={TROJAN_FRAMES} fps={30} width={1080} height={1920} />
);
