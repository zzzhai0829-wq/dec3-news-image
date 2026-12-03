// News image entry for make.fun: "Sum up 3 December's world news in one image".
// The entry image is entry.png beside this file (1024x1024, drawn by the agent
// in the build session from the day's verified news). This program copies it to
// /output/entry.png, byte for byte, and refuses to pretend it is valid when it
// breaks the gate's limits: it prints each broken limit on stderr first.
//
// Node 22, standard library only. Outside the grader's container,
// MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, openSync, closeSync, fstatSync, readSync } from "node:fs";
import { join } from "node:path";

const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const SRC = new URL("./entry.png", import.meta.url);

copyFileSync(SRC, join(OUT, "entry.png"));

for (const line of refusals(SRC)) console.error(line);

/** Each gate limit the picture breaks, one line each (empty when it is fine). */
function refusals(file: URL): string[] {
  const fd = openSync(file, "r");
  let size = 0;
  let head = Buffer.alloc(0);
  try {
    size = fstatSync(fd).size;
    const buf = Buffer.alloc(Math.min(size, 4 * 1024 * 1024));
    head = buf.subarray(0, readSync(fd, buf, 0, buf.length, 0));
  } finally {
    closeSync(fd);
  }
  const found: string[] = [];
  if (size > 1048576) found.push(`picture cap: entry.png is ${size} bytes (max 1048576)`);
  const dims = pngSize(head);
  if (dims === null) {
    found.push("picture: entry.png is not a PNG whose size can be read");
  } else if (dims.width > 1024 || dims.height > 1024) {
    found.push(`picture cap: entry.png is ${dims.width}x${dims.height} pixels (max 1024x1024)`);
  }
  if (size <= 4 * 1024 * 1024 && !pngComplete(head, size)) {
    found.push("picture: entry.png is truncated: its final IEND chunk is missing");
  }
  if (found.length === 0) return [];
  const facts = dims === null ? `${size} bytes` : `${size} bytes, ${dims.width}x${dims.height} pixels`;
  return [`main.ts: copied entry.png (${facts}), but the gate refuses it:`, ...found];
}

/** Width and height from a PNG's IHDR chunk, or null when it is not a PNG. */
function pngSize(b: Uint8Array): { width: number; height: number } | null {
  const magic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length < 24 || !magic.every((v, i) => b[i] === v)) return null;
  if (String.fromCharCode(...b.subarray(12, 16)) !== "IHDR") return null;
  const u32 = (at: number): number =>
    ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;
  return { width: u32(16), height: u32(20) };
}

/**
 * Whether the bytes hold a whole PNG: the file must end with the IEND chunk
 * (4 zero length bytes, the letters IEND, then its CRC). A truncated copy
 * fails here even though its IHDR still reads fine.
 */
function pngComplete(b: Uint8Array, size: number): boolean {
  if (size < 12 || b.length < size) return false;
  const tail = b.subarray(size - 12, size);
  if (tail[0] !== 0 || tail[1] !== 0 || tail[2] !== 0 || tail[3] !== 0) return false;
  return String.fromCharCode(...tail.subarray(4, 8)) === "IEND";
}
