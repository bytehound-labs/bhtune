const DOCS_REPOSITORY = "https://github.com/bytehound-labs/bhtune";

const DOCS_PAGE_ALLOWLIST = Object.freeze([
  "",
  "getting-started/web-gui-quickstart",
]);

/**
 * @typedef {"latest" | "next" | "versioned" | "archived"} DocsVersionResultKind
 *
 * @typedef {object} DocsVersionResult
 * @property {DocsVersionResultKind} kind
 * @property {string} route
 * @property {string} page
 * @property {string | null} requestedVersion
 * @property {readonly string[]} versions
 * @property {string | null} latestVersion
 * @property {string} [archiveUrl]
 */

const SEMVER_PATTERN =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

/**
 * @param {string} value
 */
function parseSemVer(value) {
  const match = SEMVER_PATTERN.exec(value);
  if (!match) {
    return null;
  }

  const prerelease = match[4];
  if (
    prerelease
      ?.split(".")
      .some(
        (identifier) =>
          /^\d+$/.test(identifier) &&
          identifier.length > 1 &&
          identifier[0] === "0",
      )
  ) {
    return null;
  }

  return {
    components: [match[1], match[2], match[3]],
    prerelease,
    stableVersion: `${match[1]}.${match[2]}.${match[3]}`,
  };
}

/**
 * @param {string} left
 * @param {string} right
 */
function compareNumericIdentifier(left, right) {
  if (left.length !== right.length) {
    return left.length < right.length ? -1 : 1;
  }
  return left === right ? 0 : left < right ? -1 : 1;
}

/**
 * @param {{ components: string[] }} left
 * @param {{ components: string[] }} right
 */
function compareStableVersions(left, right) {
  for (let index = 0; index < left.components.length; index += 1) {
    const comparison = compareNumericIdentifier(
      left.components[index],
      right.components[index],
    );
    if (comparison !== 0) {
      return comparison;
    }
  }
  return 0;
}

/**
 * @param {string | null | undefined} page
 */
function resolveAllowedPage(page) {
  return DOCS_PAGE_ALLOWLIST.includes(page ?? "") ? (page ?? "") : "";
}

/**
 * @param {"latest" | "next" | "versioned"} kind
 * @param {string} version
 * @param {string} page
 */
function routeFor(kind, version, page) {
  const prefix =
    kind === "latest" ? "/" : kind === "next" ? "/next/" : `/${version}/`;
  return `${prefix}${page}`;
}

/**
 * Resolve a BHTune runtime version to an internal Docusaurus documentation
 * route. External navigation is exposed only for validated stable versions.
 *
 * @param {string | null | undefined} requestedVersion
 * @param {string | null | undefined} page
 * @param {readonly string[]} versions
 * @returns {DocsVersionResult}
 */
export function resolveDocsVersion(requestedVersion, page, versions) {
  const safeVersions = [...versions];
  const safePage = resolveAllowedPage(page);
  const parsedRequested =
    typeof requestedVersion === "string" ? parseSemVer(requestedVersion) : null;
  const stablePublishedVersions = safeVersions
    .map((version) => ({ version, parsed: parseSemVer(version) }))
    .filter(
      (candidate) =>
        candidate.parsed !== null && candidate.parsed.prerelease === undefined,
    );
  const latest = stablePublishedVersions.reduce(
    (newest, candidate) =>
      newest === null ||
      compareStableVersions(
        /** @type {NonNullable<typeof candidate.parsed>} */ (candidate.parsed),
        /** @type {NonNullable<typeof newest.parsed>} */ (newest.parsed),
      ) > 0
        ? candidate
        : newest,
    /** @type {(typeof stablePublishedVersions)[number] | null} */ (null),
  );
  const common = {
    page: safePage,
    requestedVersion:
      typeof requestedVersion === "string" ? requestedVersion : null,
    versions: safeVersions,
    latestVersion: latest?.version ?? null,
  };

  if (!parsedRequested || !latest) {
    return {
      ...common,
      kind: "latest",
      route: routeFor("latest", "", safePage),
    };
  }

  if (parsedRequested.prerelease !== undefined) {
    return {
      ...common,
      kind: "next",
      route: routeFor("next", "", safePage),
    };
  }

  const latestComparison = compareStableVersions(
    parsedRequested,
    latest.parsed,
  );
  if (latestComparison > 0) {
    return {
      ...common,
      kind: "next",
      route: routeFor("next", "", safePage),
    };
  }

  if (latestComparison === 0) {
    return {
      ...common,
      kind: "latest",
      route: routeFor("latest", "", safePage),
    };
  }

  if (safeVersions.includes(parsedRequested.stableVersion)) {
    return {
      ...common,
      kind: "versioned",
      route: routeFor("versioned", parsedRequested.stableVersion, safePage),
    };
  }

  return {
    ...common,
    kind: "archived",
    route: routeFor("latest", "", safePage),
    archiveUrl: `${DOCS_REPOSITORY}/tree/v${parsedRequested.stableVersion}/docs`,
  };
}
