const DOCS_ORIGIN = "https://bytehound-labs.github.io";
const DOCS_ROOT = `${DOCS_ORIGIN}/bhtune/`;
const SEMVER_PATTERN =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

export function docsUrlForVersion(version?: string): string {
  if (!version || !SEMVER_PATTERN.test(version)) return DOCS_ROOT;

  const url = new URL(`${DOCS_ROOT}version`);
  url.searchParams.set("v", version);
  return url.toString();
}
