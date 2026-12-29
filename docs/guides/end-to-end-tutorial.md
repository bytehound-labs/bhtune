---
sidebar_position: 8
---

# End-to-end tutorial

Walk through the full lifecycle: simulator dry-run → OPC DA discovery → read-only preflight →
live MRFT without PID writes → reviewed write-back → PID revert. Replace `<placeholders>` with
site-approved values.

:::warning[Live-plant safety]

A live MRFT is never a dry run: it changes controller mode and steps MV before restoring.
Follow site procedures and the [Safety guide](safety.md). Full mode has no v1 authentication —
keep it on loopback or a trusted network.

:::

## 1. Run a simulator tune

Start `bhtune-server` ([Web GUI quickstart](../getting-started/web-gui-quickstart.md#build-and-run)),
choose **Simulator** on **New Tune**, and start the run. Once complete, open **History** to
inspect the results/trend and export CSV or JSON samples. With the same SQLite database:

```sh
bhtune history show "<run-id>"
bhtune export "<run-id>" --format csv --output "samples.csv"
```

Exports contain samples only (no run metadata or PID results). Simulator runs have no PID tags.

## 2. Discover gateway servers and map a tag

Configure `opcda-bridge` ([gateway setup](https://github.com/bytehound-labs/opcda-bridge/blob/main/docs/troubleshooting.md)),
then verify compatibility and list registered ProgIDs:

```sh
bhtune opc gateway-info --bridge-host "<gateway-host>:7600"
bhtune opc servers --bridge-host "<gateway-host>:7600"
```

In Full-mode **New Tune**, enter the exact ProgID, click **Browse tags**, use **Read selected
tag** to verify quality, and select the item. Review **Loop mapping** — the template derives
related tags via suffix replacement; never infer hierarchy by splitting punctuation.

## 3. Run a read-only check

```sh
bhtune check \
  --driver opcda \
  --bridge-host "<gateway-host>:7600" \
  --server "<server-progid>" \
  --tagname "<pv-tag>" \
  --template "<template-name>" \
  --process-type "<approved-process-type>" \
  --controller-type "<approved-controller-type>" \
  --relay-amp "<approved-relay-amplitude>" \
  --write-pid moderate
```

Read-only: no history row, tune, or writes (`--yes` not required). `--write-pid` checks P/I/D
tag and mode-attribute readability only; it cannot prove write permission or physical actuation.

## 4. Run the live tune (no PID write-back)

```sh
bhtune tune \
  --driver opcda \
  --bridge-host "<gateway-host>:7600" \
  --server "<server-progid>" \
  --tagname "<pv-tag>" \
  --template "<template-name>" \
  --process-type "<approved-process-type>" \
  --controller-type "<approved-controller-type>" \
  --relay-amp "<approved-relay-amplitude>"
```

Omitting `--write-pid` skips PID constants, **not** mode/MV changes. Share `--db` / `BHTUNE_DB`
between CLI and server to inspect the completed run in the Web UI.

## 5. Review and write PID constants

Open the completed run in **History**, choose a response level, and click **Review & write**.
Verify the loop tag, each destination tag, and every displayed value in **Review PID settings**
before clicking **Write PID settings**. BHTune reads back every written constant and logs the
audit row. (CLI write-back requires `--write-pid <level> --yes`.)

## 6. Revert PID write-back

Restore the pre-write PID constants recorded on the run's last write-back:

```sh
bhtune history revert "<run-id>" --yes
```

Uses the run's recorded server and bridge (supplied `--server` / `--bridge-host` only
cross-check). Distinct from loop restoration (`bhtune restore-loop`).
