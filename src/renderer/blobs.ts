// Blobs (GLOSSARY), a Food Patch's or a Thicket's shape, drawn into PixiJS Graphics.

import type { FillInput, Graphics } from "pixi.js";
import { discsOf, type Disc, type KeptBlob } from "../core";
import { blobOutline, type BlobPiece } from "./blobOutline";

// Each Blob's outline, kept for as long as the core keeps its discs, which it does until the Blob
// is painted over or erased.
const outlines = new WeakMap<readonly Disc[], BlobPiece[]>();

/**
 * Draws every one of `blobs` into `graphics` in World units, each filled by `fillOf`. A Blob of one
 * disc is a circle; one of several is one smooth outline, so its overlaps show no seams and its
 * joins are rounded.
 */
export function drawBlobs<Blob extends KeptBlob>(
  graphics: Graphics,
  blobs: readonly Blob[],
  fillOf: (blob: Blob) => FillInput,
): void {
  graphics.clear();
  for (const blob of blobs) {
    const fill = fillOf(blob);
    if (blob.moreDiscs.length === 0) {
      graphics.circle(blob.x, blob.y, blob.radius).fill(fill);
      continue;
    }
    let shapes = outlines.get(blob.moreDiscs);
    if (!shapes) {
      shapes = blobOutline(discsOf(blob));
      outlines.set(blob.moreDiscs, shapes);
    }
    for (const { outline, holes } of shapes) {
      graphics.poly([...outline]).fill(fill);
      for (const hole of holes) graphics.poly([...hole]).cut();
    }
  }
}
