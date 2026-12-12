import assert from "node:assert/strict";
import test from "node:test";

import { resolveDocsVersion } from "./docsVersionResolver.mjs";

const versions = ["0.3.0", "0.2.0", "0.1.0"];

test("missing, invalid, and unavailable docs versions use latest docs", () => {
  for (const requested of [undefined, "", "v0.3.0", "0.3", "0.03.0"]) {
    const result = resolveDocsVersion(requested, "", versions);
    assert.equal(result.kind, "latest");
    assert.equal(result.route, "/");
  }

  assert.equal(resolveDocsVersion("0.3.0", "", []).kind, "latest");
  assert.equal(resolveDocsVersion("9.0.0", "", []).route, "/");
});

test("prereleases and stable versions newer than published docs use Next", () => {
  for (const requested of ["0.4.0-rc.1", "0.4.0", "1.0.0"]) {
    const result = resolveDocsVersion(
      requested,
      "getting-started/web-gui-quickstart",
      versions,
    );
    assert.equal(result.kind, "next");
    assert.equal(result.route, "/next/getting-started/web-gui-quickstart");
  }
});

test("the newest and older retained stable versions use matching docs routes", () => {
  assert.deepEqual(
    (({ kind, route }) => ({ kind, route }))(
      resolveDocsVersion("0.3.0", "", versions),
    ),
    { kind: "latest", route: "/" },
  );
  assert.deepEqual(
    (({ kind, route }) => ({ kind, route }))(
      resolveDocsVersion("0.2.0", "", versions),
    ),
    { kind: "versioned", route: "/0.2.0/" },
  );
  assert.deepEqual(
    (({ kind, route }) => ({ kind, route }))(
      resolveDocsVersion("0.2.0+linux.1", "", versions),
    ),
    { kind: "versioned", route: "/0.2.0/" },
  );
  assert.equal(resolveDocsVersion("0.3.0+linux", "", versions).kind, "latest");
});

test("pruned stable versions return latest and exact archive links", () => {
  const result = resolveDocsVersion("0.0.9", "", versions);
  assert.equal(result.kind, "archived");
  assert.equal(result.route, "/");
  assert.equal(
    result.archiveUrl,
    "https://github.com/bytehound-labs/bhtune/tree/v0.0.9/docs",
  );
  assert.deepEqual(result.versions, versions);
});

test("the version and page inputs cannot create arbitrary routes or URLs", () => {
  for (const page of [
    "https://example.com",
    "//example.com",
    "../next",
    "reference/api?redirect=1",
  ]) {
    const result = resolveDocsVersion("0.2.0", page, versions);
    assert.equal(result.route, "/0.2.0/");
    assert.equal(result.page, "");
  }

  for (const version of [
    "0.2.0/../../../next",
    "https://example.com",
    "0.2.0-01",
  ]) {
    const result = resolveDocsVersion(version, "", versions);
    assert.equal(result.kind, "latest");
    assert.equal(result.route, "/");
    assert.equal("archiveUrl" in result, false);
  }
});

test("published versions are compared semantically rather than by array order", () => {
  const unordered = ["0.2.0", "0.10.0", "0.1.0"];
  assert.equal(resolveDocsVersion("0.10.0", "", unordered).kind, "latest");
  assert.equal(resolveDocsVersion("0.11.0", "", unordered).kind, "next");
});
