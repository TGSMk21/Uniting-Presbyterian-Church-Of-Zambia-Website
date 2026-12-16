// The Sermons and hymns tab's icon, drawn from the owner's picture: an open book with lines of
// text on the left page and a music note on the right. Filled, like the other tab icons, and
// it takes the same props (size, colour; weight is accepted and ignored) so the bar can treat
// all four alike. The gaps (the spine, the text lines and the ring around the note) are cut
// out with a mask, so they show whatever is behind the icon, the tab's pill included.
import { useId } from "react";
import Svg, { Defs, Mask, Path, Rect } from "react-native-svg";

// Traced in the picture's own 2048-unit square.
const BOOK =
  "M997 688C930 645 850 615 760 615L490 615Q410 615 410 695L410 1430Q410 1509 490 1509L840 1509C890 1509 925 1535 948 1563Q961 1586 985 1586L1062 1586Q1086 1586 1099 1563C1122 1535 1157 1509 1207 1509L1557 1509Q1637 1509 1637 1430L1637 695Q1637 615 1557 615L1287 615C1197 615 1117 645 1050 688L1050 1535L997 1535Z";
const LINES =
  "M590 870H818A25.5 25.5 0 0 1 818 921H590A25.5 25.5 0 0 1 590 870ZM590 1024H818A25.5 25.5 0 0 1 818 1075H590A25.5 25.5 0 0 1 590 1024ZM590 1177H818A25.5 25.5 0 0 1 818 1228H590A25.5 25.5 0 0 1 590 1177Z";
const STEM =
  "M1434 945L1434 481Q1434 461 1454 461L1490 461Q1503 461 1510 474C1535 520 1580 545 1620 570C1680 610 1705 690 1665 770L1650 795Q1632 822 1614 800Q1606 790 1612 775C1632 730 1628 690 1605 668C1580 645 1545 637 1509 633L1509 945Z";
const HEAD = "M1230.3 951.5A141 101 -12.5 1 0 1505.7 890.5A141 101 -12.5 1 0 1230.3 951.5Z";
// The page's corner behind the note's flag is cut away, as in the picture.
const CORNER = "M1509 560H1720V830H1509Z";
const GAP = 104; // twice the white gap around the note
const VIEW = "337 303 1440 1440"; // the drawing, centred, with the margin Phosphor's icons have

type Props = { size?: number; color?: string; weight?: string };

export function HymnBook({ size = 24, color = "#000" }: Props) {
  const id = `hymnbook-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <Svg width={size} height={size} viewBox={VIEW}>
      <Defs>
        <Mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="2048" height="2048">
          <Rect x="0" y="0" width="2048" height="2048" fill="#fff" />
          <Path d={LINES} fill="#000" />
          <Path d={CORNER} fill="#000" />
          <Path d={STEM} fill="#000" stroke="#000" strokeWidth={GAP} strokeLinejoin="round" />
          <Path d={HEAD} fill="#000" stroke="#000" strokeWidth={GAP} />
        </Mask>
      </Defs>
      <Path d={BOOK} fill={color} mask={`url(#${id})`} />
      <Path d={STEM} fill={color} />
      <Path d={HEAD} fill={color} />
    </Svg>
  );
}
