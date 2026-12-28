---
sidebar_position: 4
---

# DCS/PLC templates

A **template** defines how a DCS/PLC PID block maps over OPC DA: tag suffixes, raw Manual/Auto
mode values, PID unit conventions, and controller rounding. Selecting a template turns one PV tag
into the loop's full tag set.

BHTune ships four built-in templates (**Yokogawa CentumVP**, **Honeywell Experion**,
**Schneider Modicon**, **Allen-Bradley PlantPAx**). Adding a new control system is a TOML pull
request, not a Rust change — see [Contributing a template](#contributing-a-template).

## Where templates come from

| Origin    | Source                                                                     | Re-seeded on startup?      |
| --------- | -------------------------------------------------------------------------- | -------------------------- |
| `builtin` | Embedded `crates/bhtune-core/templates/builtin.toml`                       | Yes (matching origin only) |
| `catalog` | External TOML catalog (`--templates` / `BHTUNE_TEMPLATES` / `bhtune.toml`) | Yes (matching origin only) |
| `user`    | Imported (`bhtune template import`) or created in Full Web UI              | No                         |

- Startup re-upserts `builtin`/`catalog` rows only when the existing row shares that origin;
  `user` rows are never auto-edited, and read-only `bhtune check` never seeds the database.
- Deleting a `builtin`/`catalog` row returns it on the next start unless removed from its source.
- User templates can be created, copied, edited (name immutable), and deleted in the Full Web UI.
- Every tune snapshots its template before mutation, isolating history from later edits.

### Catalog loading

Precedence: `--templates` > `BHTUNE_TEMPLATES` > `templates` in `bhtune.toml` > platform config
dir `templates.toml`. A missing default path is ignored; an explicit missing path or malformed
file fails startup ([CLI reference](reference/cli.md) · [Config schema](reference/config.md)).

## TOML catalog format

Both embedded and site catalogs use `[[template]]` tables (shown with the built-in Yokogawa entry):

```toml
[[template]]
name = "Yokogawa CentumVP"
revert_mode = true
proportional_type = "band"
integral_type = "reset_time"
integral_unit = "seconds"
derivative_type = "derivative_time"
derivative_unit = "seconds"
pid_rounding = { kind = "decimal_places", digits = 1 }
process_variable_suffix = "PV"
manipulated_variable_suffix = "MV"
setpoint_variable_suffix = "SV"
controller_direction_suffix = "DR"
controller_mode_suffix = "MODE"
mode_attribute_suffix = ""
upper_pv_range_suffix = "SH"
lower_pv_range_suffix = "SL"
upper_mv_range_suffix = "MSH"
lower_mv_range_suffix = "MSL"
proportional_constant_suffix = "P"
integral_constant_suffix = "I"
derivative_constant_suffix = "D"
mode_manual_value = "MAN"
mode_auto_value = "AUT"
controller_action_direct_value = "0"
versions = ["R5", "R6"]
description = "Yokogawa CENTUM VP DCS: PID station function block, proportional-band convention, MAN/AUT mode tag."
source = "Field-confirmed tag mapping from a live CENTUM VP deployment."
```

## Field reference

The generated JSON Schema lives in [Configuration reference](reference/config.md).

### Identity

| Field         | Required | Meaning                                                                                                                  |
| ------------- | -------- | ------------------------------------------------------------------------------------------------------------------------ |
| `name`        | Yes      | Unique lookup key. Use a distinct name for incompatible vendor releases (see [Versions](#versions-not-a-verified-flag)). |
| `versions`    | No       | Vendor release strings known to match (e.g. `["R5", "R6"]`).                                                             |
| `description` | No       | Short summary of the control system and PID convention.                                                                  |
| `source`      | No       | Provenance citation (manual, block reference, or field deployment).                                                      |

### PID convention

| Field               | Values                                                                       | Meaning                                                                                                                                                                                                                                                   |
| ------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `proportional_type` | `"gain"` (`Kp`) \| `"band"` (`PB% = 100 / Kp`)                               | Proportional term representation.                                                                                                                                                                                                                         |
| `integral_type`     | `"reset_time"` (`Ti`) \| `"reset_rate"` (`1/Ti`) \| `"reset_gain"` (`Kp/Ti`) | Integral term representation.                                                                                                                                                                                                                             |
| `integral_unit`     | `"seconds"` \| `"minutes"`                                                   | Time unit for integral term.                                                                                                                                                                                                                              |
| `derivative_type`   | `"derivative_time"` (`Td`) \| `"derivative_gain"` (`Kp*Td`)                  | Derivative term representation.                                                                                                                                                                                                                           |
| `derivative_unit`   | `"seconds"` \| `"minutes"`                                                   | Time unit for derivative term.                                                                                                                                                                                                                            |
| `revert_mode`       | `true` \| `false`                                                            | Restore original mode after test. Live Auto-starts with an SP tag capture SP pre-mutation, hold in Manual for 1/3 period after MV restore, then write Auto before SP and mode-attribute restores ([Safety](guides/safety.md#live-auto-release-settling)). |

### PID precision

Every template explicitly declares `pid_rounding` (`{ kind, digits }`), applied to active P/I/D
terms after unit conversion: `decimal_places` accepts `0–7`; `significant_digits` accepts `1–7`.

| Template                                                                  | Built-in default                                      |
| ------------------------------------------------------------------------- | ----------------------------------------------------- |
| Yokogawa CentumVP                                                         | `decimal_places: 1` (e.g. `155.21` → `155.2`)         |
| Honeywell Experion, Schneider Modicon, Allen-Bradley PlantPAx, new custom | `significant_digits: 3` (e.g. `0.004873` → `0.00487`) |

- Rounding uses nearest (`f32`), ties away from zero, and is snapshotted per run.
- Results, write review, CLI, and new writes share the rounded targets; raw math, CSV/JSON
  exports, originals, readbacks, rollback, revert, and loop recovery stay unrounded.
- Disable sentinels (`9999` for P-only reset time, `0` otherwise) remain exact.
- If rounding zeros an active term, the target is marked unwritable (never silently disabled).

### Tag suffixes

BHTune derives each tag by replacing the final component after the last `.`, `!`, or `/` in the
PV tag, preserving the prefix and separator (`Unit1.LIC101.PV` → `Unit1.LIC101.MV`;
`FCS0201/Control/PV` → `FCS0201/Control/MV`).

Selecting a tag in the OPC browser (e.g. `Area01.FIC101.OUT`) first reads that exact ItemID to
verify OPC quality, then replaces the final component with `process_variable_suffix`
(`Area01.FIC101.PV`) — never blindly appending `.PV`. This rule applies only to template
derivation; browse hierarchy always comes from gateway-provided opaque keys.

{/* web-ui-screenshot: full-opc-tag-browser */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-opc-tag-browser.png?v=8fd0c5ec0baf">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-opc-tag-browser.png?v=8fd0c5ec0baf" alt="BHTune OPC tag browser with Area01.FIC101.OUT selected and its quality read visible" />
  </a>
  <figcaption>The browser verifies the selected item's OPC quality before applying the template's PV suffix.</figcaption>
</figure>

{/* web-ui-screenshot: full-opc-tag-applied */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-opc-tag-applied.png?v=5d232e67b02e">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-opc-tag-applied.png?v=5d232e67b02e" alt="BHTune Loop mapping showing Area01.FIC101.PV after selecting Area01.FIC101.OUT" />
  </a>
  <figcaption>Final-component replacement turns <code>Area01.FIC101.OUT</code> into <code>Area01.FIC101.PV</code> while keeping the path intact.</figcaption>
</figure>

| Field                                                                                      | Meaning                                                          |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| `process_variable_suffix` / `manipulated_variable_suffix`                                  | PV and MV suffixes (**required non-empty**).                     |
| `setpoint_variable_suffix`                                                                 | Setpoint (SP) tag suffix.                                        |
| `controller_direction_suffix`                                                              | Direct/Reverse action tag suffix.                                |
| `controller_mode_suffix`                                                                   | Manual/Auto mode tag suffix.                                     |
| `mode_attribute_suffix`                                                                    | Optional secondary write-enable tag (e.g. Honeywell `MODEATTR`). |
| `upper_pv_range_suffix` / `lower_pv_range_suffix`                                          | PV engineering range suffixes.                                   |
| `upper_mv_range_suffix` / `lower_mv_range_suffix`                                          | MV engineering range suffixes.                                   |
| `proportional_constant_suffix` / `integral_constant_suffix` / `derivative_constant_suffix` | P, I, D write-back tag suffixes.                                 |

Every suffix key is required; set unused concepts to `""` (empty string).

### Raw tag values

All raw tag values must be **quoted TOML strings** (e.g. `"0"`, `"false"`, `"true"`):

| Field                                   | Meaning                                                                                                                 |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `mode_manual_value` / `mode_auto_value` | Raw Manual/Auto values (e.g. `"MAN"`/`"AUT"`, `"false"`/`"true"`). Required when `controller_mode_suffix` is non-empty. |
| `mode_attribute_program_value`          | Required value for external writes (e.g. `"2"`). Required when `mode_attribute_suffix` is non-empty; otherwise omit.    |
| `controller_action_direct_value`        | Raw value indicating Direct action (e.g. `"0"`).                                                                        |

## Validation

Rejected at catalog load or `template import` (never mid-tune):

- Non-empty trimmed `name`, `process_variable_suffix`, and `manipulated_variable_suffix`.
- Both `mode_manual_value` and `mode_auto_value` non-empty if `controller_mode_suffix` is set.
- `mode_attribute_program_value` present if `mode_attribute_suffix` is set.
- Explicit valid `pid_rounding` (`decimal_places` 0–7 or `significant_digits` 1–7).

## Versions, not a "verified" flag

`versions` records known matching releases without claiming exhaustive hardware certification.
When a newer vendor release changes tags, add a **new** `[[template]]` with a new `name` rather
than mutating an existing one. Always verify mappings with `bhtune check` before a live tune.

## Contributing a template

1. Copy a close block in [`crates/bhtune-core/templates/builtin.toml`](../crates/bhtune-core/templates/builtin.toml) or run `bhtune template export "<name>" out.toml --format toml`.
2. Populate all suffixes, raw values, `pid_rounding`, `versions`, `description`, and `source`.
3. Open a PR against `builtin.toml` (CI validates the catalog) — see [`CONTRIBUTING.md`](https://github.com/bytehound-labs/bhtune/blob/main/CONTRIBUTING.md). For private site mappings, use a local [catalog file](#catalog-loading).

## CLI usage

```sh
bhtune template list
bhtune template show "Yokogawa CentumVP"
bhtune template export "Yokogawa CentumVP" ./my-template.json
bhtune template export "Yokogawa CentumVP" ./my-template.toml --format toml
bhtune template import ./my-template.json      # content-detected: JSON object or TOML catalog
bhtune template import ./site-catalog.toml     # skips existing names, adds new entries as `user`
bhtune template delete "My Custom Template"    # refuses if referenced by a saved loop
```
