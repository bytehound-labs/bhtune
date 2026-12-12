import Head from "@docusaurus/Head";
import Link from "@docusaurus/Link";
import useBaseUrl from "@docusaurus/useBaseUrl";
import useDocusaurusContext from "@docusaurus/useDocusaurusContext";
import Layout from "@theme/Layout";
import { type ReactElement, useEffect, useMemo, useState } from "react";

import {
  resolveDocsVersion,
  type DocsVersionResult,
} from "../lib/docsVersionResolver.mjs";

function docsVersionsFromConfig(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((version): version is string => typeof version === "string")
    : [];
}

export default function VersionRedirect(): ReactElement {
  const { siteConfig } = useDocusaurusContext();
  const versions = useMemo(
    () => docsVersionsFromConfig(siteConfig.customFields?.docsVersions),
    [siteConfig.customFields],
  );
  const [result, setResult] = useState<DocsVersionResult>(() =>
    resolveDocsVersion(undefined, undefined, versions),
  );
  const [queryResolved, setQueryResolved] = useState(false);
  const resultUrl = useBaseUrl(result.route);
  const latestUrl = useBaseUrl("/");

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const resolved = resolveDocsVersion(
      query.get("v"),
      query.get("page"),
      versions,
    );
    setResult(resolved);
    setQueryResolved(true);
  }, [versions]);

  useEffect(() => {
    if (queryResolved && result.kind !== "archived") {
      window.location.replace(resultUrl);
    }
  }, [queryResolved, result.kind, resultUrl]);

  if (result.kind === "archived") {
    return (
      <Layout title="Archived BHTune documentation">
        <Head>
          <meta name="robots" content="noindex" />
        </Head>
        <main className="container margin-vert--xl">
          <h1>Archived BHTune documentation</h1>
          <p>
            Documentation for BHTune {result.requestedVersion} is no longer part
            of the published version set.
          </p>
          <ul>
            <li>
              <Link to={resultUrl}>Open the latest documentation</Link>
            </li>
            <li>
              <a href={result.archiveUrl}>
                Open the archived source documentation
              </a>
            </li>
          </ul>
          <p>
            Published stable versions: {result.versions.join(", ") || "none"}.
          </p>
        </main>
      </Layout>
    );
  }

  return (
    <Layout title="BHTune documentation">
      <Head>
        <meta name="robots" content="noindex" />
      </Head>
      <main className="container margin-vert--xl">
        <h1>Opening BHTune documentation</h1>
        <p>
          If you are not redirected,{" "}
          <Link to={resultUrl}>open the current documentation</Link>.
        </p>
        <p>
          <Link to={latestUrl}>Current documentation home</Link>
        </p>
      </main>
    </Layout>
  );
}
