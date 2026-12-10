import { describe, expect, it } from "vitest";
import { parseBuildId, shouldReloadForBuild } from "../src/domain/appVersion";

describe("app version check", () => {
  it("reads the build id only from a well-formed version.json", () => {
    expect(parseBuildId({ buildId: "b2" })).toBe("b2");
    expect(parseBuildId({ buildId: "" })).toBeNull();
    expect(parseBuildId({ buildId: 3 })).toBeNull();
    expect(parseBuildId(null)).toBeNull();
    expect(parseBuildId("b2")).toBeNull();
  });

  it("reloads when a different build is deployed", () => {
    expect(shouldReloadForBuild("b1", "b2", null)).toBe(true);
  });

  it("does not reload for the running build or an unknown deployment", () => {
    expect(shouldReloadForBuild("b1", "b1", null)).toBe(false);
    expect(shouldReloadForBuild("b1", null, null)).toBe(false);
  });

  it("reloads at most once per deployed build to avoid loops", () => {
    expect(shouldReloadForBuild("b1", "b2", "b2")).toBe(false);
    expect(shouldReloadForBuild("b1", "b3", "b2")).toBe(true);
  });
});
