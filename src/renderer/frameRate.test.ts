import { describe, expect, it } from "vitest";
import { createFrameRateMeter } from "./frameRate";

const AT_60_FPS_MS = 1000 / 60;

describe("frame rate meter", () => {
  it("reads nothing until a second of display frames has been drawn", () => {
    const meter = createFrameRateMeter();
    for (let i = 0; i < 59; i++) meter.countFrame(AT_60_FPS_MS);
    expect(meter.framesPerSecond()).toBeUndefined();
  });

  it("reads 50 fps from a second of display frames 20 ms apart", () => {
    const meter = createFrameRateMeter();
    for (let i = 0; i < 50; i++) meter.countFrame(20);
    expect(meter.framesPerSecond()).toBe(50);
  });

  it("reads the latest whole second, so a slower second replaces a faster one", () => {
    const meter = createFrameRateMeter();
    for (let i = 0; i < 50; i++) meter.countFrame(20);
    for (let i = 0; i < 20; i++) meter.countFrame(50);
    expect(meter.framesPerSecond()).toBe(20);
  });

  it("holds the latest reading while the next second is still being counted", () => {
    const meter = createFrameRateMeter();
    for (let i = 0; i < 50; i++) meter.countFrame(20);
    for (let i = 0; i < 10; i++) meter.countFrame(50);
    expect(meter.framesPerSecond()).toBe(50);
  });

  it("reads a long stall, such as a hidden page, as under one display frame a second", () => {
    const meter = createFrameRateMeter();
    meter.countFrame(4000);
    expect(meter.framesPerSecond()).toBe(0.25);
  });
});
