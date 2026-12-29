#!/usr/bin/env node

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { join, relative, resolve } from "node:path";
import { inflateSync } from "node:zlib";

const root = resolve(import.meta.dirname, "..");
const manifestPath = resolve(root, "docs/reference/web-ui-screenshots.json");
const screenshotDir = resolve(root, "website/static/generated/web-ui");
const galleryDir = resolve(root, "frontend/test-results/docs-screenshots");
const galleryScreenshotsDir = join(galleryDir, "screenshots");
const pagesBaseUrl = "https://bytehound-labs.github.io/bhtune/generated/web-ui";
const publishedScreenshotUrlPattern =
  /https:\/\/bytehound-labs\.github\.io\/bhtune\/generated\/web-ui\/([a-z0-9-]+\.png)(?:\?v=[0-9a-f]+)?/g;
const binaryExtensions = /\.(?:png|jpe?g|gif|webp|mp4|webm|mov)$/i;
const GIF_OUTPUT = "bhtune-tune-demo.gif";
const GIF_MAX_BYTES = 5 * 1024 * 1024;
const GIF_EXPECTED_WIDTH = 800;
const tuneDemoFramesDir = resolve(
  root,
  "frontend/test-results/docs-screenshots/tune-demo-frames",
);

const command = process.argv[2] ?? "capture";
const shouldUpdateLock = process.argv.includes("--update-lock");

function readManifest() {
  return JSON.parse(readFileSync(manifestPath, "utf8"));
}

function writeManifest(manifest) {
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}

function fail(message) {
  console.error(`web-ui screenshots: ${message}`);
  process.exitCode = 1;
}

function readPngChunks(png) {
  const signature = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);
  if (!png.subarray(0, signature.length).equals(signature)) {
    throw new Error("not a PNG file");
  }

  let offset = signature.length;
  let header = null;
  const compressed = [];
  while (offset < png.length) {
    if (offset + 12 > png.length) throw new Error("truncated PNG chunk");
    const length = png.readUInt32BE(offset);
    const type = png.subarray(offset + 4, offset + 8).toString("ascii");
    const end = offset + 12 + length;
    if (end > png.length) throw new Error("truncated PNG chunk data");
    const data = png.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      if (data.length !== 13) throw new Error("invalid PNG IHDR chunk");
      header = {
        width: data.readUInt32BE(0),
        height: data.readUInt32BE(4),
        bitDepth: data[8],
        colorType: data[9],
        compression: data[10],
        filter: data[11],
        interlace: data[12],
      };
    } else if (type === "IDAT") {
      compressed.push(data);
    } else if (type === "IEND") {
      break;
    }
    offset = end;
  }
  return { header, compressed };
}

function pngBytesPerPixel(header) {
  if (!header) {
    throw new Error("PNG is missing an IHDR chunk");
  }
  const bytesPerPixel = {
    0: 1,
    2: 3,
    4: 2,
    6: 4,
  }[header.colorType];
  if (
    header.bitDepth !== 8 ||
    !bytesPerPixel ||
    header.compression !== 0 ||
    header.filter !== 0 ||
    header.interlace !== 0
  ) {
    throw new Error("unsupported PNG format");
  }
  return bytesPerPixel;
}

function paethPredictor(left, up, upperLeft) {
  const estimate = left + up - upperLeft;
  const leftDistance = Math.abs(estimate - left);
  const upDistance = Math.abs(estimate - up);
  const upperLeftDistance = Math.abs(estimate - upperLeft);
  if (leftDistance <= upDistance && leftDistance <= upperLeftDistance) {
    return left;
  }
  if (upDistance <= upperLeftDistance) {
    return up;
  }
  return upperLeft;
}

function pngPredictor(filterType, left, up, upperLeft) {
  switch (filterType) {
    case 0:
      return 0;
    case 1:
      return left;
    case 2:
      return up;
    case 3:
      return Math.floor((left + up) / 2);
    case 4:
      return paethPredictor(left, up, upperLeft);
    default:
      throw new Error(`unsupported PNG filter type: ${filterType}`);
  }
}

function unfilterPngRow(filtered, source, target, previous, bytesPerPixel) {
  const filterType = filtered[source];
  for (let column = 0; column < target.length; column += 1) {
    const left = column >= bytesPerPixel ? target[column - bytesPerPixel] : 0;
    const upperLeft =
      column >= bytesPerPixel ? previous[column - bytesPerPixel] : 0;
    const predictor = pngPredictor(
      filterType,
      left,
      previous[column],
      upperLeft,
    );
    target[column] = (filtered[source + 1 + column] + predictor) & 0xff;
  }
  return target;
}

function unfilterPng(png) {
  const { header, compressed } = readPngChunks(png);
  const bytesPerPixel = pngBytesPerPixel(header);
  if (compressed.length === 0) {
    throw new Error("PNG is missing IDAT chunks");
  }

  const rowBytes = header.width * bytesPerPixel;
  const filtered = inflateSync(Buffer.concat(compressed));
  const expected = (rowBytes + 1) * header.height;
  if (filtered.length !== expected) {
    throw new Error(
      `unexpected PNG data length: ${filtered.length} != ${expected}`,
    );
  }

  const pixels = Buffer.alloc(rowBytes * header.height);
  let source = 0;
  let previous = Buffer.alloc(rowBytes);
  for (let row = 0; row < header.height; row += 1) {
    const targetOffset = row * rowBytes;
    const target = pixels.subarray(targetOffset, targetOffset + rowBytes);
    previous = unfilterPngRow(
      filtered,
      source,
      target,
      previous,
      bytesPerPixel,
    );
    source += rowBytes + 1;
  }
  return { header, pixels };
}

function sha256(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function pixelRgb(pixels, offset, colorType) {
  const first = pixels[offset];
  if (colorType === 0 || colorType === 4) {
    return [first, first, first];
  }
  return [first, pixels[offset + 1], pixels[offset + 2]];
}

function visualSample(
  pixels,
  header,
  bytesPerPixel,
  blockX,
  blockY,
  sampleSize,
) {
  const totals = [0, 0, 0];
  let count = 0;
  const endY = Math.min(blockY + sampleSize, header.height);
  const endX = Math.min(blockX + sampleSize, header.width);
  for (let y = blockY; y < endY; y += 1) {
    for (let x = blockX; x < endX; x += 1) {
      const offset = (y * header.width + x) * bytesPerPixel;
      const rgb = pixelRgb(pixels, offset, header.colorType);
      totals[0] += rgb[0];
      totals[1] += rgb[1];
      totals[2] += rgb[2];
      count += 1;
    }
  }
  return Buffer.from(totals.map((total) => Math.floor(total / count / 128)));
}

function visualSha256(path) {
  const { header, pixels } = unfilterPng(readFileSync(path));
  const bytesPerPixel = pngBytesPerPixel(header);
  const sampleSize = 8;
  const sampleWidth = Math.ceil(header.width / sampleSize);
  const sampleHeight = Math.ceil(header.height / sampleSize);
  const fingerprint = Buffer.alloc(sampleWidth * sampleHeight * 3);
  // Average 8x8 blocks and reduce each RGB channel to two levels. This keeps
  // layout and content drift visible while ignoring subpixel compositor noise.
  let output = 0;
  for (let blockY = 0; blockY < header.height; blockY += sampleSize) {
    for (let blockX = 0; blockX < header.width; blockX += sampleSize) {
      const sample = visualSample(
        pixels,
        header,
        bytesPerPixel,
        blockX,
        blockY,
        sampleSize,
      );
      fingerprint.set(sample, output);
      output += sample.length;
    }
  }

  const metadata = Buffer.from(
    `bhtune-screenshot-visual-v1:${header.width}x${header.height}:${sampleSize}`,
  );
  return createHash("sha256")
    .update(metadata)
    .update(fingerprint)
    .digest("hex");
}

function pngDimensions(path) {
  const bytes = readFileSync(path);
  const signature = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);
  if (bytes.length < 24 || !bytes.subarray(0, 8).equals(signature)) {
    throw new Error(`${path} is not a PNG file`);
  }
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  };
}

function gifDimensions(path) {
  const bytes = readFileSync(path);
  const header = bytes.subarray(0, 6).toString("ascii");
  if (bytes.length < 10 || (header !== "GIF87a" && header !== "GIF89a")) {
    throw new Error(`${path} is not a GIF file`);
  }
  return {
    width: bytes.readUInt16LE(6),
    height: bytes.readUInt16LE(8),
  };
}

function trustedFfmpegExecutable() {
  const candidates =
    process.platform === "win32"
      ? [
          join(
            process.env.ProgramW6432 ?? String.raw`C:\Program Files`,
            "ffmpeg",
            "bin",
            "ffmpeg.exe",
          ),
          join(
            process.env.ProgramFiles ?? String.raw`C:\Program Files`,
            "ffmpeg",
            "bin",
            "ffmpeg.exe",
          ),
          String.raw`C:\ffmpeg\bin\ffmpeg.exe`,
        ]
      : [
          "/usr/bin/ffmpeg",
          "/usr/local/bin/ffmpeg",
          "/opt/homebrew/bin/ffmpeg",
        ];
  return candidates.find((candidate) => existsSync(candidate));
}

function runFfmpeg(args) {
  const ffmpeg = trustedFfmpegExecutable();
  if (!ffmpeg) {
    throw new Error(
      `ffmpeg is required to encode ${GIF_OUTPUT}: no ffmpeg executable found in a trusted location; install ffmpeg and rerun pnpm docs:screenshots`,
    );
  }
  const result = spawnSync(ffmpeg, args, {
    encoding: "utf8",
    stdio: ["ignore", "ignore", "pipe"],
  });
  if (result.error) {
    throw new Error(
      `ffmpeg is required to encode ${GIF_OUTPUT}: ${result.error.message}`,
    );
  }
  if (result.status !== 0) {
    const stderr = (result.stderr ?? "").trim().split("\n").at(-1) ?? "";
    const detail = stderr ? `: ${stderr}` : "";
    throw new Error(
      `ffmpeg is required to encode ${GIF_OUTPUT} and exited with status ${result.status}${detail}`,
    );
  }
}

function encodeTuneDemoGif() {
  const planPath = join(tuneDemoFramesDir, "tune-demo-plan.json");
  const plan = JSON.parse(readFileSync(planPath, "utf8"));
  const buildDir = join(tuneDemoFramesDir, "build");
  const palettePath = join(buildDir, "palette.png");
  const tempGifPath = join(screenshotDir, `${GIF_OUTPUT}.tmp.gif`);
  const finalGifPath = join(screenshotDir, GIF_OUTPUT);
  rmSync(tempGifPath, { force: true });
  try {
    if (!Array.isArray(plan.frames) || plan.frames.length === 0) {
      throw new Error("tune demo plan has no frames");
    }
    if (
      typeof plan.clipHeight !== "number" ||
      !Number.isFinite(plan.clipHeight) ||
      plan.clipHeight <= 0
    ) {
      throw new Error(
        `tune demo plan has an invalid clipHeight: ${plan.clipHeight}`,
      );
    }
    if (!Number.isInteger(plan.fps) || plan.fps <= 0) {
      throw new Error(`tune demo plan has an invalid fps: ${plan.fps}`);
    }
    if (!Number.isInteger(plan.width) || plan.width <= 0) {
      throw new Error(`tune demo plan has an invalid width: ${plan.width}`);
    }
    const firstFrame = plan.frames[0];
    const firstDimensions = pngDimensions(
      resolve(tuneDemoFramesDir, firstFrame.file),
    );
    if (plan.clipHeight > firstDimensions.height) {
      throw new Error(
        `tune demo plan clipHeight ${plan.clipHeight} exceeds first frame height ${firstDimensions.height}`,
      );
    }

    rmSync(buildDir, { recursive: true, force: true });
    mkdirSync(buildDir, { recursive: true });
    let frameNumber = 0;
    for (const frame of plan.frames) {
      const source = resolve(tuneDemoFramesDir, frame.file);
      if (!Number.isInteger(frame.repeat) || frame.repeat <= 0) {
        throw new Error(
          `tune demo plan frame ${frame.file} has an invalid repeat: ${frame.repeat}`,
        );
      }
      for (let repeat = 0; repeat < frame.repeat; repeat += 1) {
        const framePath = join(
          buildDir,
          `frame-${String(frameNumber).padStart(5, "0")}.png`,
        );
        copyFileSync(source, framePath);
        frameNumber += 1;
      }
    }

    const filter =
      `crop=${firstDimensions.width}:${plan.clipHeight}:0:0,` +
      `scale=${plan.width}:-1:flags=lanczos`;
    runFfmpeg([
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      "-framerate",
      String(plan.fps),
      "-i",
      join(buildDir, "frame-%05d.png"),
      "-vf",
      `${filter},palettegen=stats_mode=diff`,
      palettePath,
    ]);
    runFfmpeg([
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      "-framerate",
      String(plan.fps),
      "-i",
      join(buildDir, "frame-%05d.png"),
      "-i",
      palettePath,
      "-filter_complex",
      `[0:v]${filter}[frames];[frames][1:v]paletteuse=dither=bayer:bayer_scale=4`,
      "-loop",
      "0",
      tempGifPath,
    ]);
    renameSync(tempGifPath, finalGifPath);
  } catch (error) {
    rmSync(tempGifPath, { force: true });
    throw error;
  } finally {
    rmSync(buildDir, { recursive: true, force: true });
  }
}

function validateGif({ required }, errors) {
  const path = join(screenshotDir, GIF_OUTPUT);
  if (!existsSync(path)) {
    if (required) {
      errors.push(`missing generated tune demo GIF: ${GIF_OUTPUT}`);
    }
    return;
  }
  try {
    const bytes = readFileSync(path);
    if (bytes.length > GIF_MAX_BYTES) {
      errors.push(
        `${GIF_OUTPUT} exceeds maximum size: ${bytes.length} > ${GIF_MAX_BYTES}`,
      );
    }
    const dimensions = gifDimensions(path);
    if (dimensions.width !== GIF_EXPECTED_WIDTH) {
      errors.push(
        `${GIF_OUTPUT} width mismatch: expected ${GIF_EXPECTED_WIDTH} != ${dimensions.width}`,
      );
    }
    if (dimensions.height <= 0) {
      errors.push(`${GIF_OUTPUT} has an invalid height: ${dimensions.height}`);
    }
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }
}

function publicUrl(output, hash) {
  return `${pagesBaseUrl}/${output}?v=${hash.slice(0, 12)}`;
}

function markdownFiles() {
  const files = [
    "README.md",
    "CONTRIBUTING.md",
    "frontend/README.md",
    "website/README.md",
  ];

  function visit(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        visit(path);
      } else if (entry.isFile() && entry.name.endsWith(".md")) {
        files.push(relative(root, path));
      }
    }
  }

  visit(resolve(root, "docs"));
  return [...new Set(files)];
}

function frontendSourceFiles() {
  const files = [];

  function visit(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        visit(path);
      } else if (entry.isFile() && /\.(?:ts|tsx)$/.test(entry.name)) {
        files.push(path);
      }
    }
  }

  visit(resolve(root, "frontend/src"));
  return files;
}

function sourceDocumentationSectionIds() {
  const ids = new Set();
  const markerPattern =
    /(?:documentationId|data-doc-section)\s*=\s*(?:\{\s*)?["']([a-z0-9-]+(?:\.[a-z0-9-]+)+)["'](?:\s*\})?/g;

  for (const path of frontendSourceFiles()) {
    const content = readFileSync(path, "utf8");
    for (const match of content.matchAll(markerPattern)) {
      ids.add(match[1]);
    }
  }

  return ids;
}

function rewriteDocumentationLinks(manifest) {
  const scenariosByOutput = new Map(
    manifest.scenarios.map((scenario) => [scenario.output, scenario]),
  );

  for (const path of markdownFiles()) {
    const absolutePath = resolve(root, path);
    if (!existsSync(absolutePath)) continue;
    const content = readFileSync(absolutePath, "utf8");
    const updated = content.replace(
      publishedScreenshotUrlPattern,
      (match, output) => {
        const scenario = scenariosByOutput.get(output);
        return scenario ? publicUrl(scenario.output, scenario.sha256) : match;
      },
    );
    writeFileSync(absolutePath, updated);
  }
}

function validateManifestShape(manifest, errors) {
  if (manifest.schemaVersion !== 1) {
    errors.push(
      `unsupported manifest schemaVersion: ${manifest.schemaVersion}`,
    );
  }
  if (!Array.isArray(manifest.scenarios) || manifest.scenarios.length === 0) {
    errors.push("manifest has no scenarios");
    return null;
  }
  return manifest.scenarios;
}

function validateSectionCoverage(scenarios, errors) {
  const manifestSectionIds = new Set(
    scenarios.flatMap((scenario) => scenario.coveredSections ?? []),
  );
  const sourceSectionIds = sourceDocumentationSectionIds();
  for (const id of sourceSectionIds) {
    if (!manifestSectionIds.has(id)) {
      errors.push(
        `frontend documentation section has no screenshot coverage: ${id}`,
      );
    }
  }
  for (const id of manifestSectionIds) {
    if (!sourceSectionIds.has(id)) {
      errors.push(
        `screenshot manifest references missing frontend documentation section: ${id}`,
      );
    }
  }
}

function validateScenarioMetadata(scenario, ids, outputs, errors) {
  if (ids.has(scenario.id)) {
    errors.push(`duplicate scenario id: ${scenario.id}`);
  }
  ids.add(scenario.id);

  if (!/^[a-z0-9-]+\.png$/.test(scenario.output)) {
    errors.push(
      `${scenario.id} has an unsafe output filename: ${scenario.output}`,
    );
  }
  if (outputs.has(scenario.output)) {
    errors.push(`duplicate screenshot output: ${scenario.output}`);
  }
  outputs.add(scenario.output);
  if (!/^[0-9a-f]{64}$/.test(scenario.sha256 ?? "")) {
    errors.push(`${scenario.id} has no valid file SHA-256`);
  }
  if (!/^[0-9a-f]{64}$/.test(scenario.visualSha256 ?? "")) {
    errors.push(`${scenario.id} has no valid visual SHA-256`);
  }

  if (
    !Array.isArray(scenario.coveredSections) ||
    scenario.coveredSections.length === 0
  ) {
    errors.push(`${scenario.id} has no covered UI sections`);
  }
  if (
    !Array.isArray(scenario.documentation) ||
    scenario.documentation.length === 0
  ) {
    errors.push(`${scenario.id} has no documentation references`);
  }
  if (
    scenario.capture !== undefined &&
    !["full-page", "content-fit"].includes(scenario.capture)
  ) {
    errors.push(
      `${scenario.id} has an unsupported capture mode: ${scenario.capture}`,
    );
  }
}

function validateScenarioImage(scenario, requireHashes, errors) {
  const path = join(screenshotDir, scenario.output);
  if (!existsSync(path)) {
    errors.push(
      `${scenario.id} is missing generated output: ${scenario.output}`,
    );
    return;
  }

  try {
    const dimensions = pngDimensions(path);
    const actualVisualHash = visualSha256(path);
    if (requireHashes && scenario.visualSha256 !== actualVisualHash) {
      errors.push(`${scenario.id} visual hash mismatch`);
    }
    if (requireHashes && scenario.width !== dimensions.width) {
      errors.push(
        `${scenario.id} width mismatch: manifest ${scenario.width ?? "<missing>"} != ${dimensions.width}`,
      );
    }
    if (requireHashes && scenario.height !== dimensions.height) {
      errors.push(
        `${scenario.id} height mismatch: manifest ${scenario.height ?? "<missing>"} != ${dimensions.height}`,
      );
    }
    if (
      requireHashes &&
      scenario.publicUrl !== publicUrl(scenario.output, scenario.sha256)
    ) {
      errors.push(`${scenario.id} has a stale publicUrl`);
    }
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }
}

function validateScenarioImages(scenarios, requireHashes, errors) {
  const ids = new Set();
  const outputs = new Set();
  for (const scenario of scenarios) {
    validateScenarioMetadata(scenario, ids, outputs, errors);
    validateScenarioImage(scenario, requireHashes, errors);
  }
  return outputs;
}

function validateGeneratedOutputs(outputs, errors) {
  if (!existsSync(screenshotDir)) return;
  for (const entry of readdirSync(screenshotDir)) {
    if (entry.endsWith(".png") && !outputs.has(entry)) {
      errors.push(`unexpected generated screenshot: ${entry}`);
    }
  }
}

function validateDocumentationMatch(
  path,
  content,
  match,
  scenarioById,
  requireHashes,
  referencedIds,
  errors,
) {
  const id = match[1] ?? match[2];
  const scenario = scenarioById.get(id);
  if (!scenario) {
    errors.push(`${path} references unknown screenshot scenario: ${id}`);
    return;
  }

  referencedIds.add(id);
  if (!(scenario.documentation ?? []).includes(path)) {
    errors.push(`${path} is not listed in ${id}'s documentation references`);
  }
  const expectedUrl =
    requireHashes && scenario.sha256
      ? publicUrl(scenario.output, scenario.sha256)
      : `${pagesBaseUrl}/${scenario.output}`;
  if (!content.includes(expectedUrl)) {
    errors.push(`${path} has no image URL for screenshot scenario ${id}`);
  }
}

function validateDocumentationFile(
  path,
  markerPattern,
  scenarioById,
  requireHashes,
  referencedIds,
  errors,
) {
  const absolutePath = resolve(root, path);
  if (!existsSync(absolutePath)) return;
  const content = readFileSync(absolutePath, "utf8");
  for (const match of content.matchAll(markerPattern)) {
    validateDocumentationMatch(
      path,
      content,
      match,
      scenarioById,
      requireHashes,
      referencedIds,
      errors,
    );
  }
}

function validateDocumentationMarkers(scenarios, requireHashes, errors) {
  const referencedIds = new Set();
  const scenarioById = new Map(
    scenarios.map((scenario) => [scenario.id, scenario]),
  );
  const markerPattern =
    /(?:<!--\s*web-ui-screenshot:\s*([a-z0-9-]+)\s*-->|{\/\*\s*web-ui-screenshot:\s*([a-z0-9-]+)\s*\*\/})/g;

  for (const path of markdownFiles()) {
    validateDocumentationFile(
      path,
      markerPattern,
      scenarioById,
      requireHashes,
      referencedIds,
      errors,
    );
  }
  return referencedIds;
}

function validateDocumentationReferences(scenarios, referencedIds, errors) {
  for (const scenario of scenarios) {
    if (!referencedIds.has(scenario.id)) {
      errors.push(
        `screenshot scenario has no documentation marker: ${scenario.id}`,
      );
    }
    for (const path of scenario.documentation ?? []) {
      const absolutePath = resolve(root, path);
      if (!existsSync(absolutePath)) {
        errors.push(
          `${scenario.id} references missing documentation file: ${path}`,
        );
      }
    }
  }
}

function validateManifest(manifest, { requireHashes = true } = {}) {
  const errors = [];
  const scenarios = validateManifestShape(manifest, errors);
  if (!scenarios) return errors;

  validateSectionCoverage(scenarios, errors);
  const outputs = validateScenarioImages(scenarios, requireHashes, errors);
  validateGeneratedOutputs(outputs, errors);
  const referencedIds = validateDocumentationMarkers(
    scenarios,
    requireHashes,
    errors,
  );
  validateDocumentationReferences(scenarios, referencedIds, errors);
  return errors;
}

function trustedGitExecutable() {
  const candidates =
    process.platform === "win32"
      ? [
          resolve(
            process.env.ProgramW6432 ?? String.raw`C:\Program Files`,
            "Git",
            "cmd",
            "git.exe",
          ),
          resolve(
            process.env.ProgramFiles ?? String.raw`C:\Program Files`,
            "Git",
            "cmd",
            "git.exe",
          ),
          resolve(
            process.env["ProgramFiles(x86)"] ??
              String.raw`C:\Program Files (x86)`,
            "Git",
            "cmd",
            "git.exe",
          ),
        ]
      : ["/usr/bin/git", "/usr/local/bin/git", "/bin/git"];
  const executable = candidates.find((candidate) => existsSync(candidate));
  if (!executable) {
    throw new Error("could not find Git in a trusted system location");
  }
  return executable;
}

function rejectTrackedBinaries() {
  const tracked = execFileSync(trustedGitExecutable(), ["ls-files", "-z"], {
    cwd: root,
    encoding: "buffer",
  })
    .toString("utf8")
    .split("\0")
    .filter(Boolean);
  return tracked
    .filter(
      (path) =>
        binaryExtensions.test(path) &&
        (path.startsWith("docs/") ||
          path.startsWith("website/static/generated/") ||
          path.startsWith("frontend/e2e/docs-screenshots/")),
    )
    .map((path) => `tracked screenshot/media binary: ${path}`);
}

function generateGallery(manifest) {
  rmSync(galleryDir, { recursive: true, force: true });
  mkdirSync(galleryScreenshotsDir, { recursive: true });

  const cards = manifest.scenarios
    .map((scenario) => {
      const source = join(screenshotDir, scenario.output);
      copyFileSync(source, join(galleryScreenshotsDir, scenario.output));
      const candidateUrl = `screenshots/${scenario.output}`;
      const liveUrl =
        scenario.publicUrl ?? `${pagesBaseUrl}/${scenario.output}`;
      return `
        <article class="card">
          <h2>${escapeHtml(scenario.title)}</h2>
          <p><strong>${escapeHtml(scenario.mode)}</strong> · <code>${escapeHtml(
            scenario.route,
          )}</code> · ${escapeHtml(scenario.state)}</p>
          <div class="comparison">
            <figure>
              <figcaption>Candidate</figcaption>
              <a href="${candidateUrl}"><img src="${candidateUrl}" alt="${escapeHtml(
                scenario.title,
              )} candidate screenshot"></a>
            </figure>
            <figure>
              <figcaption>Published reference</figcaption>
              <a href="${liveUrl}"><img src="${liveUrl}" alt="${escapeHtml(
                scenario.title,
              )} published reference screenshot"></a>
            </figure>
          </div>
          <p class="meta"><code>${escapeHtml(scenario.id)}</code> · ${
            scenario.sha256 ?? "hash not locked"
          }</p>
        </article>`;
    })
    .join("\n");

  writeFileSync(
    join(galleryDir, "index.html"),
    `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>BHTune Web UI screenshot review</title>
  <style>
    :root { color-scheme: dark; font-family: system-ui, sans-serif; }
    body { margin: 0; padding: 2rem; background: #111827; color: #e5e7eb; }
    h1 { margin-top: 0; }
    .card { margin: 2rem 0; padding: 1rem; border: 1px solid #374151; border-radius: .75rem; background: #1f2937; }
    .comparison { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
    figure { margin: 0; }
    figcaption { margin-bottom: .5rem; font-weight: 700; }
    img { display: block; width: 100%; height: auto; border: 1px solid #4b5563; }
    code { color: #c4b5fd; }
    .meta { color: #9ca3af; overflow-wrap: anywhere; }
    @media (max-width: 900px) { .comparison { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <h1>BHTune Web UI screenshot review</h1>
  <p>Candidate screenshots are generated from the canonical dark desktop profile. The second
  column loads the deployed Pages image for visual comparison when it exists.</p>
  ${cards}
</body>
</html>
`,
  );
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function capture(mode) {
  const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
  const result = spawnSync(
    pnpm,
    [
      "--filter",
      "bhtune-frontend",
      "exec",
      "playwright",
      "test",
      "--config",
      "playwright.docs.config.ts",
    ],
    {
      cwd: root,
      env: {
        ...process.env,
        DOCS_MODE: mode,
        DOCS_SCREENSHOT_DIR: screenshotDir,
      },
      stdio: "inherit",
    },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`Playwright documentation capture failed for ${mode}`);
  }
}

function updateManifestLock(manifest) {
  for (const scenario of manifest.scenarios) {
    const path = join(screenshotDir, scenario.output);
    const dimensions = pngDimensions(path);
    const hash = sha256(path);
    const visualHash = visualSha256(path);
    const visualChanged = scenario.visualSha256 !== visualHash;
    if (scenario.visualSha256 !== undefined && visualChanged) {
      scenario.sha256 = hash;
      scenario.publicUrl = publicUrl(scenario.output, hash);
    }
    scenario.visualSha256 = visualHash;
    scenario.width = dimensions.width;
    scenario.height = dimensions.height;
  }
  writeManifest(manifest);
  rewriteDocumentationLinks(manifest);
}

function validate(
  manifest,
  requireHashes = true,
  requiredGif = command === "capture",
) {
  const errors = [
    ...rejectTrackedBinaries(),
    ...validateManifest(manifest, { requireHashes }),
  ];
  validateGif({ required: requiredGif }, errors);
  if (errors.length > 0) {
    for (const error of errors) console.error(`- ${error}`);
    throw new Error(
      requireHashes
        ? "screenshot metadata or documentation references are invalid"
        : "screenshot metadata is invalid",
    );
  }
}

try {
  if (command === "capture") {
    rmSync(screenshotDir, { recursive: true, force: true });
    mkdirSync(screenshotDir, { recursive: true });
    capture("full");
    encodeTuneDemoGif();
    capture("demo");
    const manifest = readManifest();
    if (shouldUpdateLock) {
      updateManifestLock(manifest);
    }
    validate(manifest);
    generateGallery(manifest);
    console.log(
      `Generated ${manifest.scenarios.length} Web UI screenshots and ${join(
        relative(root, galleryDir),
        "index.html",
      )}.`,
    );
  } else if (command === "validate") {
    validate(readManifest());
  } else if (command === "gallery") {
    const manifest = readManifest();
    validate(manifest);
    generateGallery(manifest);
  } else {
    throw new Error(`unknown command: ${command}`);
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
