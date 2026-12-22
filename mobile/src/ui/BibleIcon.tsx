// The Bible tab's icon, drawn from the owner's picture and tuned to match Phosphor's filled
// tab icons: a closed Bible with a rounded spine, a cross cut out of the cover, and a ribbon
// bookmark hanging from the bottom pages. Cutouts use a mask so the active tab pill shows through.
import { useId } from "react";
import Svg, { Defs, Mask, Path, Rect } from "react-native-svg";

// Drawn on Phosphor's 256x256 grid with concentric 16-unit spine/bottom walls.
const COVER_AND_SPINE =
  "M68 20H188A24 24 0 0 1 212 44V178A10 10 0 0 1 202 188H70A10 10 0 0 0 70 208H200A8 8 0 0 1 200 224H70A26 26 0 0 1 44 198V44A24 24 0 0 1 68 20Z";

// Ribbon bookmark emerging from the page trough with a swallowtail notch at the bottom.
const RIBBON =
  "M71 196H93A3 3 0 0 1 96 199V244A2 2 0 0 1 92.8 245.6L82 237L71.2 245.6A2 2 0 0 1 68 244V199A3 3 0 0 1 71 196Z";

type Props = { size?: number; color?: string; weight?: string };

export function BibleIcon({ size = 24, color = "#000" }: Props) {
  const id = `bibleicon-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 256 256">
      <Defs>
        <Mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="256" height="256">
          <Rect x="0" y="0" width="256" height="256" fill="#fff" />
          {/* Latin cross cut cleanly out of the cover */}
          <Rect x="119" y="52" width="18" height="104" rx="3" fill="#000" />
          <Rect x="92" y="78" width="72" height="18" rx="3" fill="#000" />
        </Mask>
      </Defs>
      <Path d={COVER_AND_SPINE} fill={color} mask={`url(#${id})`} />
      <Path d={RIBBON} fill={color} />
    </Svg>
  );
}
