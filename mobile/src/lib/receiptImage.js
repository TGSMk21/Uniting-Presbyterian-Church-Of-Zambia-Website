// A gift's receipt as a picture the member can share or keep (docs/design/GIVING.md).
// Drawn on a canvas in the crest's colours, always light, so it reads the same anywhere.
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { isNative } from "./device.js";
import { giftLabel, kwacha, networkName } from "./giving.js";

const SERIF = '"Newsreader Variable", Newsreader, Georgia, serif';
const SANS = '"Libre Franklin Variable", Roboto, sans-serif';
const NAVY = "#1b2a6b";
const RED = "#b0281f";
const INK = "#17191f";
const GREY = "#5b5f6b";

function wrap(ctx, text, width) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > width && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function drawReceipt(gift, doc = globalThis.document) {
  const scale = 2;
  const width = 360;
  const canvas = doc.createElement("canvas");
  const rows = [
    ["Gift", giftLabel(gift)],
    ["Branch", gift.branch?.name ?? ""],
    ["Amount", kwacha(gift.amount)],
    ...(Number(gift.fee) ? [["Fee", kwacha(gift.fee)], ["Total paid", kwacha(gift.total)]] : []),
    ["Paid with", networkName(gift.network) || "Mobile Money"],
    ["Reference", gift.reference],
    ...(gift.transaction_id ? [["Transaction", gift.transaction_id]] : []),
    ["Date", new Date(gift.received_at || gift.created_at).toLocaleString("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })],
  ];
  const measure = doc.createElement("canvas").getContext("2d");
  measure.font = `500 14px ${SANS}`;
  const rowLines = rows.map(([, value]) => wrap(measure, value, 190));
  // The rows start at 146 and each takes its lines plus a gap; the church's name sits under them.
  const height = 146 + rowLines.reduce((sum, lines) => sum + lines.length * 20 + 12, 0) + 56;

  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  ctx.fillStyle = "#fffdf8";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, width, 8);

  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = RED;
  ctx.font = `700 11px ${SANS}`;
  ctx.fillText("RECEIPT", 28, 46);
  ctx.fillStyle = INK;
  ctx.font = `500 30px ${SERIF}`;
  ctx.fillText(kwacha(gift.amount), 28, 88);
  ctx.font = `italic 400 17px ${SERIF}`;
  ctx.fillStyle = GREY;
  ctx.fillText("Thank you for your gift.", 28, 116);

  ctx.strokeStyle = "#ddd8cc";
  ctx.lineWidth = 1;
  let y = 146;
  rows.forEach(([label], index) => {
    ctx.beginPath();
    ctx.moveTo(28, y - 14);
    ctx.lineTo(width - 28, y - 14);
    ctx.stroke();
    ctx.fillStyle = GREY;
    ctx.font = `500 12px ${SANS}`;
    ctx.fillText(label, 28, y + 4);
    ctx.fillStyle = INK;
    ctx.font = `500 14px ${SANS}`;
    for (const line of rowLines[index]) {
      ctx.fillText(line, width - 28 - ctx.measureText(line).width, y + 4);
      y += 20;
    }
    y += 12;
  });

  ctx.fillStyle = NAVY;
  ctx.font = `600 13px ${SANS}`;
  ctx.beginPath();
  ctx.moveTo(28, y - 14);
  ctx.lineTo(width - 28, y - 14);
  ctx.stroke();
  ctx.fillText("Uniting Presbyterian Church in Zambia", 28, height - 24);
  return canvas;
}

// Share the picture (on the phone, the share sheet also offers saving it), or download it in a browser.
export async function shareReceiptPicture(gift, { native = isNative() } = {}) {
  const canvas = drawReceipt(gift);
  const name = `UPCZ-receipt-${gift.reference}.png`;
  const dataUrl = canvas.toDataURL("image/png");
  if (native) {
    try {
      const written = await Filesystem.writeFile({
        path: name,
        data: dataUrl.split(",")[1],
        directory: Directory.Cache,
      });
      await Share.share({ title: "Gift receipt", files: [written.uri], dialogTitle: "Share or save the receipt" });
      return "shared";
    } catch (error) {
      return /cancel/i.test(String(error?.message)) ? "cancelled" : "failed";
    }
  }
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = name;
  link.click();
  return "saved";
}
