---
sidebar_position: 4
---

# Release verification

Run these checks before installing a release artifact or generating `bhtune-bin` AUR metadata.
Applies to both stable tags (`vX.Y.Z`) and validation-only release candidates (`vX.Y.Z-rc.N`).

## Evidence matrix

| Evidence                                             | Proves                                               | Does not prove                               |
| ---------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------- |
| SHA-256 checksums                                    | Downloaded bytes match published digest              | Builder identity or source commit            |
| Sigstore bundle (`.sigstore.json`)                   | Keyless signature & exact workflow/tag identity      | Authenticode trust or zero vulnerabilities   |
| GitHub provenance (`release-provenance.bundle.json`) | Attested manifest built by expected Actions workflow | Safe dependencies or post-download integrity |
| CycloneDX SBOM (`release-sbom.cdx.json`)             | Release dependency inventory                         | Security guarantee or binary signature       |
| Version / health / simulator checks                  | Binary runs and reports expected version             | Live-plant tuning safety                     |

## 1. Verify tag and asset inventory

Expected stable assets (prerelease packages normalize `-` to `.` in filenames and `~` in RPM
metadata; per-archive `.sha256` files omit the archive extension; do not rename assets):

```text
bhtune-vX.Y.Z-x86_64-unknown-linux-gnu.tar.gz
bhtune-vX.Y.Z-aarch64-apple-darwin.tar.gz
bhtune-vX.Y.Z-x86_64-pc-windows-msvc.zip
bhtune_X.Y.Z-1_amd64.deb
bhtune-X.Y.Z-1.x86_64.rpm
```

```sh
gh release view vX.Y.Z --repo bytehound-labs/bhtune --json tagName,isDraft,isPrerelease,assets
```

## 2. Download into a clean directory

```sh
tag=vX.Y.Z
mkdir -p "bhtune-$tag" && cd "bhtune-$tag"
gh release download "$tag" --repo bytehound-labs/bhtune \
  --pattern 'bhtune-*' --pattern '*.deb' --pattern '*.rpm' \
  --pattern 'release-assets.sha256' --pattern 'release-sbom.cdx.json' \
  --pattern 'release-provenance.bundle.json' --pattern '*.sigstore.json'
```

## 3. Verify SHA-256 checksums

```sh
# Linux (GNU)
sha256sum --ignore-missing -c release-assets.sha256

# macOS (shasum)
while read -r expected name; do
  actual="$(shasum -a 256 "$name" | awk '{print $1}')"
  test "$actual" = "$expected" || { printf 'checksum mismatch: %s\n' "$name" >&2; exit 1; }
done < release-assets.sha256
```

```powershell
# Windows PowerShell
foreach ($line in Get-Content .\release-assets.sha256) {
  if ([string]::IsNullOrWhiteSpace($line)) { continue }
  $expected, $name = $line -split '\s+', 2
  $actual = (Get-FileHash -Algorithm SHA256 -LiteralPath $name.TrimStart('*')).Hash.ToLowerInvariant()
  if ($actual -ne $expected.ToLowerInvariant()) { throw "SHA-256 mismatch for $name" }
}
```

## 4. Verify Sigstore bundles

Repeat for every archive, `.deb`, and `.rpm` using the exact workflow and tag identity:

```sh
cosign verify-blob \
  --bundle "bhtune-$tag-x86_64-unknown-linux-gnu.tar.gz.sigstore.json" \
  --certificate-identity "https://github.com/bytehound-labs/bhtune/.github/workflows/release.yml@refs/tags/$tag" \
  --certificate-oidc-issuer 'https://token.actions.githubusercontent.com' \
  "bhtune-$tag-x86_64-unknown-linux-gnu.tar.gz"
```

## 5. Verify GitHub artifact provenance

```sh
gh attestation verify release-assets.sha256 \
  --repo bytehound-labs/bhtune \
  --bundle release-provenance.bundle.json \
  --signer-workflow bytehound-labs/bhtune/.github/workflows/release.yml \
  --source-ref "refs/tags/$tag" \
  --cert-oidc-issuer 'https://token.actions.githubusercontent.com'
```

## 6. Inspect the CycloneDX SBOM

```sh
python3 -c 'import json, pathlib; s = json.loads(pathlib.Path("release-sbom.cdx.json").read_text()); assert s["bomFormat"] == "CycloneDX" and isinstance(s["components"], list); print("SBOM components:", len(s["components"]))'
```

## 7. Verify the Windows NSIS installer

Download `bhtune-vX.Y.Z-windows-x86_64-installer.exe` and its evidence artifacts (from the
`windows-installer.yml` run until attached to the GitHub Release; note it is not
Authenticode-signed):

```sh
gh run download <run-id> --repo bytehound-labs/bhtune --name bhtune-windows-installer-X.Y.Z --dir .
gh run download <run-id> --repo bytehound-labs/bhtune --name bhtune-windows-installer-evidence-bhtune-vX.Y.Z-windows-x86_64-installer.exe --dir .

cosign verify-blob \
  --bundle bhtune-vX.Y.Z-windows-x86_64-installer.exe.sigstore.json \
  --certificate-identity 'https://github.com/bytehound-labs/bhtune/.github/workflows/windows-installer.yml@refs/tags/vX.Y.Z' \
  --certificate-oidc-issuer 'https://token.actions.githubusercontent.com' \
  bhtune-vX.Y.Z-windows-x86_64-installer.exe

gh attestation verify bhtune-vX.Y.Z-windows-x86_64-installer.exe.sha256 \
  --repo bytehound-labs/bhtune --bundle installer.provenance.bundle.json \
  --signer-workflow bytehound-labs/bhtune/.github/workflows/windows-installer.yml \
  --source-ref 'refs/tags/vX.Y.Z' --cert-oidc-issuer 'https://token.actions.githubusercontent.com'
```

On an isolated Windows test host, verify SHA-256, silent default (gateway-free), explicit
gateway add-on, service accounts (`LocalService` / `LocalSystem`), port `7600` ownership,
`gateway-info` / `servers`, and the embedded gateway hash/provenance contract:

```powershell
$inst = '.\bhtune-vX.Y.Z-windows-x86_64-installer.exe'
$exp = ((Get-Content "$inst.sha256" | Select-Object -First 1) -split '\s+', 2)[0].ToLowerInvariant()
if ((Get-FileHash -Algorithm SHA256 $inst).Hash.ToLowerInvariant() -ne $exp) { throw 'installer checksum mismatch' }

& $inst /S
if (Get-Service OpcdaBridgeGateway -ErrorAction SilentlyContinue) { throw 'unexpected gateway on silent default' }
& $inst /S /INSTALL_GATEWAY=1
Invoke-RestMethod http://127.0.0.1:8787/api/health
sc.exe qc BhtuneServer; sc.exe qc OpcdaBridgeGateway
Get-NetTCPConnection -State Listen -LocalPort 7600
& "$env:ProgramFiles\ByteHound\bhtune\bhtune.exe" opc --output json gateway-info --bridge-host 127.0.0.1:7600

$gw = "$env:ProgramFiles\ByteHound\bhtune\gateway"
$c = Get-Content "$gw\opcda-gateway-release.json" -Raw | ConvertFrom-Json
$p = Get-Content "$gw\opcda-gateway-provenance.json" -Raw | ConvertFrom-Json
if ((Get-FileHash -Algorithm SHA256 "$gw\opcda-bridge-gateway.exe").Hash.ToLowerInvariant() -ne $c.executable.sha256.ToLowerInvariant()) { throw 'gateway hash mismatch' }
if (-not ($p.sigstore_verified -and $p.github_provenance_verified)) { throw 'incomplete gateway provenance' }
```

Also verify `/START_GATEWAY=0`, running/stopped upgrades, two-service rollback, ProgramData-
preserving uninstall, conflict refusal, and unchanged firewall rules.

## 8. Verify the Arch `bhtune-bin` package

Confirm `PKGBUILD` and non-root `makepkg --printsrcinfo`-generated `.SRCINFO` pin the exact
immutable tag URL and checksums, install `/usr/bin/{bhtune,bhtune-server}`, systemd unit, man
pages, and completions without enabling the service, and preserve `/etc/bhtune` and
`/var/lib/bhtune` across upgrade/removal:

```sh
makepkg --verifysource
makepkg --printsrcinfo | diff -u .SRCINFO -
makepkg --nodeps --noconfirm
pacman -Qip ./bhtune-bin-*.pkg.tar.zst
```

## 9. Verify the AUR commit

After manual first AUR publication (tracked files must be exactly `PKGBUILD` and `.SRCINFO`):

```sh
aur_commit="$(git ls-remote ssh://aur@aur.archlinux.org/bhtune-bin.git refs/heads/master | awk '{print $1}')"
tmp="$(mktemp -d)"
git clone --depth 1 ssh://aur@aur.archlinux.org/bhtune-bin.git "$tmp/bhtune-bin"
test "$(git -C "$tmp/bhtune-bin" rev-parse HEAD)" = "$aur_commit"
git -C "$tmp/bhtune-bin" ls-files
```

## 10. Record the verification

Archive tag, commit, asset list, checksum/Sigstore/provenance outputs, SBOM count, and any
Windows/Arch acceptance results. Stop immediately on any mismatch — never hand-edit checksums,
`.SRCINFO`, or tags.

## Related procedures

- [Installation](../getting-started/installation.md) · [Operator runbook](operator-runbook.md) · [Safety](safety.md) · [Release automation](releasing.md)
