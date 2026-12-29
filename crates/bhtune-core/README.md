# bhtune-core

Pure domain logic for BHTune: the `f32` MRFT state machine (`MrftEngine::step`), checked PID
tuning math, process/controller enums, tag suffix derivation, and embedded DCS/PLC templates.

No clock reads, network/filesystem I/O, or async runtime. Template `pid_rounding` applies after
unit conversion (preserving disable sentinels and rejecting active terms rounded to zero) while
raw calculations stay unrounded.

Documentation: <https://bytehound-labs.github.io/bhtune/reference/api>
