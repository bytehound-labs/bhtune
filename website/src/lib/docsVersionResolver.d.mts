export type DocsVersionResult =
  | {
      kind: "latest" | "next" | "versioned";
      route: string;
      page: string;
      requestedVersion: string | null;
      versions: readonly string[];
      latestVersion: string | null;
    }
  | {
      kind: "archived";
      route: string;
      page: string;
      requestedVersion: string;
      versions: readonly string[];
      latestVersion: string;
      archiveUrl: string;
    };

export function resolveDocsVersion(
  requestedVersion: string | null | undefined,
  page: string | null | undefined,
  versions: readonly string[],
): DocsVersionResult;
