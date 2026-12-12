import { describe, expect, it } from "vitest";
import { docsUrlForVersion } from "./docs";

describe("docsUrlForVersion", () => {
  it("links exact stable and prerelease versions through the resolver", () => {
    expect(docsUrlForVersion("0.1.0")).toBe(
      "https://bytehound-labs.github.io/bhtune/version?v=0.1.0",
    );
    expect(docsUrlForVersion("0.1.0-rc.1+build.7")).toBe(
      "https://bytehound-labs.github.io/bhtune/version?v=0.1.0-rc.1%2Bbuild.7",
    );
  });

  it("falls back to unversioned docs for unavailable or invalid versions", () => {
    expect(docsUrlForVersion()).toBe(
      "https://bytehound-labs.github.io/bhtune/",
    );
    expect(docsUrlForVersion("docs-fixture")).toBe(
      "https://bytehound-labs.github.io/bhtune/",
    );
    expect(docsUrlForVersion("01.2.3")).toBe(
      "https://bytehound-labs.github.io/bhtune/",
    );
    expect(docsUrlForVersion("0.1.0-01")).toBe(
      "https://bytehound-labs.github.io/bhtune/",
    );
    expect(docsUrlForVersion("0.1.0+")).toBe(
      "https://bytehound-labs.github.io/bhtune/",
    );
  });
});
