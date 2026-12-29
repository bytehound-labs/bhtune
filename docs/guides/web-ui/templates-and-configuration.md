---
sidebar_position: 4
---

# Templates and configuration

Manage DCS/PLC tag-mapping templates and installation-wide `bhtune.toml` policy in Full mode.

## Templates

Lists `builtin`, `catalog` (both re-seeded from source on startup), and `user` templates (editable
in place; name is immutable on edit — delete and recreate to rename). New custom templates
default to 3 significant digits for **PID rounding** (`0–7` decimal places or `1–7` significant
digits; Yokogawa built-in uses 1 decimal place). Run snapshots isolate historical results from
later edits. Failed user-template deletion keeps the confirmation modal open for retry. See
[DCS/PLC templates](../../dcs-templates.md) for the complete field and validation reference.

{/* web-ui-screenshot: full-template-list */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-template-list.png?v=5a16d4b319bb">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-template-list.png?v=5a16d4b319bb" alt="BHTune Templates page listing available DCS and PLC templates" />
  </a>
  <figcaption>Template catalog listing names and ownership origins.</figcaption>
</figure>

{/* web-ui-screenshot: full-template-detail */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-template-detail.png?v=611a4a854f01">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-template-detail.png?v=611a4a854f01" alt="BHTune template detail page showing identity, behavior, tag suffixes, and mode values" />
  </a>
  <figcaption>Read-only template detail grouped into identity, behavior, suffixes, and raw mode values.</figcaption>
</figure>

{/* web-ui-screenshot: full-template-create */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-template-create.png?v=eecd60f190b8">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-template-create.png?v=eecd60f190b8" alt="BHTune New template form with identity, behavior, suffix, and mode-value sections" />
  </a>
  <figcaption>Create form for user-owned templates.</figcaption>
</figure>

{/* web-ui-screenshot: full-template-edit */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-template-edit.png?v=77f62cd4cf74">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-template-edit.png?v=77f62cd4cf74" alt="BHTune edit-template form with the existing template name locked" />
  </a>
  <figcaption>Edit form with immutable Name field.</figcaption>
</figure>

{/* web-ui-screenshot: full-template-delete-confirmation */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-template-delete-confirmation.png?v=8b8a875ba6e0">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-template-delete-confirmation.png?v=8b8a875ba6e0" alt="BHTune failed user-template deletion confirmation with an inline retry error" />
  </a>
  <figcaption>Failed user-template deletion keeps the dialog open for retry without deleting the row.</figcaption>
</figure>

## Configuration

Edits the shared `bhtune.toml` (precedence: CLI flags > env > TOML > defaults; startup-only
keys like `db`, `bind`, `log`, and `templates` stay file/env settings). Saves preserve comments
and unknown keys, back up the previous file, replace atomically, and return `409` on stale
revisions. Changes apply to future runs and sweeps only — saving retention does not immediately
delete history. See [Configuration reference](../../reference/config.md) and
[CLI reference](../../reference/cli.md).

{/* web-ui-screenshot: full-config */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-config.png?v=3b188ebe8ab6">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-config.png?v=3b188ebe8ab6" alt="BHTune Configuration page showing OPC quality, retention, timing, safety, and guidance sections" />
  </a>
  <figcaption>Global OPC quality policy, history retention, and MRFT timing/safety settings.</figcaption>
</figure>
