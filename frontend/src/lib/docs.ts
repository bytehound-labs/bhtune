const DOCS_ORIGIN = "https://bytehound-labs.github.io";
const DOCS_ROOT = `${DOCS_ORIGIN}/bhtune/`;
const CORE_VERSION_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const IDENTIFIER_PATTERN = /^[0-9A-Za-z-]+$/;
const DIGITS_PATTERN = /^\d+$/;

function isValidPrerelease(prerelease: string): boolean {
  if (!prerelease) return false;
  return prerelease.split(".").every((identifier) => {
    if (!IDENTIFIER_PATTERN.test(identifier)) return false;
    return !(
      DIGITS_PATTERN.test(identifier) &&
      identifier.length > 1 &&
      identifier.startsWith("0")
    );
  });
}

function isValidBuild(build: string): boolean {
  return (
    build.length > 0 &&
    build.split(".").every((identifier) => IDENTIFIER_PATTERN.test(identifier))
  );
}

function isValidSemVer(version: string): boolean {
  const plusIndex = version.indexOf("+");
  const withoutBuild = plusIndex >= 0 ? version.slice(0, plusIndex) : version;
  if (plusIndex >= 0 && !isValidBuild(version.slice(plusIndex + 1))) {
    return false;
  }

  const dashIndex = withoutBuild.indexOf("-");
  const core = dashIndex >= 0 ? withoutBuild.slice(0, dashIndex) : withoutBuild;
  if (!CORE_VERSION_PATTERN.test(core)) return false;
  if (dashIndex >= 0 && !isValidPrerelease(withoutBuild.slice(dashIndex + 1))) {
    return false;
  }
  return true;
}

export function docsUrlForVersion(version?: string): string {
  if (!version || !isValidSemVer(version)) return DOCS_ROOT;

  const url = new URL(`${DOCS_ROOT}version`);
  url.searchParams.set("v", version);
  return url.toString();
}
