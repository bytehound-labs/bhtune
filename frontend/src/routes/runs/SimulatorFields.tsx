import type { SimulatorCapabilities } from "../../api/capabilities";
import {
  CollapsibleSection,
  FormSection,
  NumberField,
  SelectField,
} from "../../components/ui";
import { DIRECTION_LABELS } from "../../lib/enumLabels";
import type { NumOrBlank } from "./mappingState";
import type { FormState } from "./newRunFormState";
import type { NewRunSectionProps } from "./newRunSectionShared";

type SimulatorParameterProps = Pick<
  NewRunSectionProps,
  "form" | "onChange" | "simulatorCapabilities"
> &
  Partial<Pick<NewRunSectionProps, "fieldError">>;

function simulatorPvSpan(form: FormState): number | undefined {
  if (
    typeof form.simPvRangeHigh !== "number" ||
    typeof form.simPvRangeLow !== "number"
  ) {
    return undefined;
  }
  return form.simPvRangeHigh - form.simPvRangeLow;
}

function numericBounds(low: NumOrBlank, high: NumOrBlank) {
  return {
    min: typeof low === "number" ? low : undefined,
    max: typeof high === "number" ? high : undefined,
  };
}

function simulatorModelInfo(model: FormState["simModel"]) {
  if (model === "sopdt") {
    return {
      name: "second-order-plus-dead-time (SOPDT)",
      transfer: "G(s) = K · exp(−θs) / ((τ₁s + 1) · (τ₂s + 1))",
      continuous: "τ₁ · dx/dt = −x + K · ΔMV;  τ₂ · d(ΔPV)/dt = −ΔPV + x",
      update:
        "x_next = a₁x + (1 − a₁)K·ΔMV;  PV_next = a₂·ΔPV + c·x + (1 − a₂ − c)K·ΔMV + PV₀",
      parameters: [
        ["K", "Process gain: steady-state PV change per unit MV change."],
        ["τ₁", "Primary lag time constant."],
        ["τ₂", "Secondary lag time constant."],
        ["θ", "Dead time: MV samples delayed before affecting PV."],
      ],
      detail:
        "a₁ = exp(−Δt/τ₁), a₂ = exp(−Δt/τ₂), and c is the exact zero-order-hold cross-coupling coefficient.",
    };
  }
  if (model === "integrating_sopdt") {
    return {
      name: "integrating second-order-plus-dead-time",
      transfer: "G(s) = Kᵥ · exp(−θs) / (s · (τs + 1))",
      continuous: "τ · dv/dt = −v + Kᵥ · ΔMV;  dPV/dt = v",
      update:
        "v_next = av + (1 − a)Kᵥ·ΔMV;  PV_next = PV + τ(1 − a)v + [Δt − τ(1 − a)]Kᵥ·ΔMV",
      parameters: [
        ["Kᵥ", "Velocity gain: PV ramp rate per unit MV change."],
        ["τ", "Lag time constant before the integrating state."],
        ["θ", "Dead time: MV samples delayed before affecting PV."],
      ],
      detail:
        "a = exp(−Δt/τ). The integrator state is advanced independently from measurement noise.",
    };
  }
  return {
    name: "first-order-plus-dead-time (FOPDT)",
    transfer: "G(s) = K · exp(−θs) / (τs + 1)",
    continuous: "τ · dPV/dt = −(PV − PV₀) + K · (MV − MV₀)",
    update:
      "PV_next = PV · e^(−Δt/τ) + (1 − e^(−Δt/τ)) · (PV₀ − K · MV₀ + K · MV_delayed)",
    parameters: [
      ["K", "Process gain: PV change per unit MV change."],
      ["τ", "Time constant: response speed after the delay."],
      ["θ", "Dead time: MV samples delayed before affecting PV."],
    ],
    detail:
      "The first-order lag uses the exact zero-order-hold solution for each simulated step.",
  };
}

function SimulatorModelInfo({
  form,
  simulatorCapabilities,
}: Pick<SimulatorParameterProps, "form" | "simulatorCapabilities">) {
  const samplingDescription = simulatorCapabilities
    ? `The Demo uses a fixed ${simulatorCapabilities.defaults.poll_interval_ms} ms simulated step.`
    : "Full mode uses the configured [tuning].poll_interval_ms value.";

  const model = simulatorModelInfo(form.simModel);

  return (
    <div
      className="rounded-md border border-slate-700 bg-slate-950/50 p-4 sm:col-span-2"
      data-testid="simulator-model-info"
    >
      <h3 className="text-sm font-semibold text-slate-200">
        Model used: {model.name}
      </h3>
      <p className="mt-2 text-sm text-slate-400">
        Process type selects a representative simulated plant and preset
        parameters. These models are shown for demonstration only; MRFT also
        works on higher-order, nonlinear, and real-world processes without
        requiring a fitted model.
      </p>

      <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <p className="font-medium text-slate-300">Transfer function</p>
          <code className="mt-1 block overflow-x-auto rounded bg-slate-900 px-3 py-2 text-xs text-emerald-300">
            {model.transfer}
          </code>
        </div>
        <div>
          <p className="font-medium text-slate-300">Continuous-time form</p>
          <code className="mt-1 block overflow-x-auto rounded bg-slate-900 px-3 py-2 text-xs text-emerald-300">
            {model.continuous}
          </code>
        </div>
      </div>

      <div className="mt-4">
        <p className="font-medium text-slate-300">
          Exact update for each simulated step
        </p>
        <code className="mt-1 block overflow-x-auto rounded bg-slate-900 px-3 py-2 text-xs text-emerald-300">
          {model.update}
        </code>
      </div>

      <dl className="mt-4 grid gap-3 text-xs text-slate-400 sm:grid-cols-2">
        {model.parameters.map(([symbol, description]) => (
          <div key={symbol}>
            <dt className="font-medium text-slate-200">{symbol}</dt>
            <dd>{description}</dd>
          </div>
        ))}
      </dl>

      <p className="mt-4 text-xs text-slate-500">
        {samplingDescription} Dead time is represented by delaying MV through
        approximately ceil(θ / Δt) samples. Measurement noise is sampled
        uniformly from the configured range and added after the model update.
        Simulator timestamps advance by one fixed step per sample; host
        scheduling does not change those model-time gaps. The RNG seed makes
        noisy runs reproducible.
      </p>
      <p className="mt-2 text-xs text-slate-500">{model.detail}</p>
      <p className="mt-2 text-xs text-slate-500">
        MRFT drives the simulated MV directly. The separate VirtualPid helper is
        for closed-loop validation and is not used during a tune.
      </p>
    </div>
  );
}

function SimulatorProcessFields({
  form,
  onChange,
  simulatorCapabilities,
  fieldError,
}: SimulatorParameterProps) {
  const limits = simulatorCapabilities?.limits;
  const pvSpan = simulatorPvSpan(form);
  const maxNoise =
    limits && pvSpan !== undefined
      ? Math.max(0, pvSpan * limits.max_noise_fraction_of_pv_span)
      : undefined;
  let gainHint: string | undefined;
  if (limits) {
    if (limits.sim_gain.absolute_min) {
      gainHint = `Allowed magnitude: ${limits.sim_gain.absolute_min}–${limits.sim_gain.max}.`;
    } else {
      gainHint = `Allowed range: ${limits.sim_gain.min}–${limits.sim_gain.max}.`;
    }
  }
  let timeConstantLabel = "Time constant τ (s)";
  if (form.simModel === "sopdt") {
    timeConstantLabel = "Primary time constant τ₁ (s)";
  } else if (form.simModel === "integrating_sopdt") {
    timeConstantLabel = "Lag time constant τ (s)";
  }
  return (
    <>
      <NumberField
        label={
          form.simModel === "integrating_sopdt"
            ? "Velocity gain Kᵥ"
            : "Process gain"
        }
        value={form.simGain}
        onChange={(value) => onChange("simGain", value)}
        min={limits?.sim_gain.min}
        max={limits?.sim_gain.max}
        step="any"
        hint={gainHint}
        error={fieldError?.("simGain")}
      />
      <NumberField
        label={timeConstantLabel}
        value={form.simTau}
        onChange={(value) => onChange("simTau", value)}
        min={limits?.sim_tau.min}
        max={limits?.sim_tau.max}
        step="any"
        error={fieldError?.("simTau")}
      />
      {form.simModel === "sopdt" && (
        <NumberField
          label="Secondary time constant τ₂ (s)"
          value={form.simTau2}
          onChange={(value) => onChange("simTau2", value)}
          min={limits?.sim_tau2.min}
          max={limits?.sim_tau2.max}
          step="any"
          error={fieldError?.("simTau2")}
        />
      )}
      <NumberField
        label="Dead time (s)"
        value={form.simDeadTime}
        onChange={(value) => onChange("simDeadTime", value)}
        min={limits?.sim_dead_time.min}
        max={limits?.sim_dead_time.max}
        step="any"
        error={fieldError?.("simDeadTime")}
      />
      <NumberField
        label="Measurement noise"
        value={form.simNoise}
        onChange={(value) => onChange("simNoise", value)}
        min={limits ? 0 : undefined}
        max={maxNoise}
        step="any"
        hint={simulatorNoiseHint(limits)}
        error={fieldError?.("simNoise")}
      />
      <NumberField
        label="RNG seed"
        value={form.simSeed}
        onChange={(value) => onChange("simSeed", value)}
        min={limits?.sim_seed.min}
        max={limits?.sim_seed.max}
        step={1}
        hint="Fixed seed = reproducible noise."
        error={fieldError?.("simSeed")}
      />
    </>
  );
}

function simulatorNoiseHint(
  limits: SimulatorCapabilities["limits"] | undefined,
): string | undefined {
  return limits
    ? `At most ${limits.max_noise_fraction_of_pv_span * 100}% of the PV span.`
    : undefined;
}

function SimulatorInitialFields({
  form,
  onChange,
  simulatorCapabilities,
  fieldError,
}: SimulatorParameterProps) {
  const pvBounds = simulatorCapabilities
    ? numericBounds(form.simPvRangeLow, form.simPvRangeHigh)
    : { min: undefined, max: undefined };
  const mvBounds = simulatorCapabilities
    ? numericBounds(form.simMvRangeLow, form.simMvRangeHigh)
    : { min: undefined, max: undefined };
  return (
    <>
      <NumberField
        label="Initial PV"
        value={form.simInitialPv}
        onChange={(value) => onChange("simInitialPv", value)}
        min={pvBounds.min}
        max={pvBounds.max}
        step="any"
        error={fieldError?.("simInitialPv")}
      />
      <NumberField
        label="Initial MV"
        value={form.simInitialMv}
        onChange={(value) => onChange("simInitialMv", value)}
        min={mvBounds.min}
        max={mvBounds.max}
        step="any"
        error={fieldError?.("simInitialMv")}
      />
    </>
  );
}

function SimulatorRangeFields({
  form,
  onChange,
  simulatorCapabilities,
  fieldError,
}: SimulatorParameterProps) {
  const endpoint = simulatorCapabilities?.limits.range_endpoint;
  const span = simulatorCapabilities?.limits.range_span;
  return (
    <>
      <NumberField
        label="PV range low"
        value={form.simPvRangeLow}
        onChange={(value) => onChange("simPvRangeLow", value)}
        min={endpoint?.min}
        max={endpoint?.max}
        step="any"
        error={fieldError?.("simPvRangeLow")}
      />
      <NumberField
        label="PV range high"
        value={form.simPvRangeHigh}
        onChange={(value) => onChange("simPvRangeHigh", value)}
        min={endpoint?.min}
        max={endpoint?.max}
        step="any"
        hint={span ? `PV span must be ${span.min}–${span.max}.` : undefined}
        error={fieldError?.("simPvRangeHigh")}
      />
      <NumberField
        label="MV range low"
        value={form.simMvRangeLow}
        onChange={(value) => onChange("simMvRangeLow", value)}
        min={endpoint?.min}
        max={endpoint?.max}
        step="any"
        error={fieldError?.("simMvRangeLow")}
      />
      <NumberField
        label="MV range high"
        value={form.simMvRangeHigh}
        onChange={(value) => onChange("simMvRangeHigh", value)}
        min={endpoint?.min}
        max={endpoint?.max}
        step="any"
        hint={span ? `MV span must be ${span.min}–${span.max}.` : undefined}
        error={fieldError?.("simMvRangeHigh")}
      />
    </>
  );
}

export function SimulatorModelSection(props: SimulatorParameterProps) {
  if (props.form.driver !== "simulator") return null;
  return (
    <CollapsibleSection
      title="Model used"
      defaultOpen
      documentationId="new-tune.simulator-model"
    >
      <SimulatorModelInfo {...props} />
    </CollapsibleSection>
  );
}

export function SimulatorParameterSection(props: SimulatorParameterProps) {
  if (props.form.driver !== "simulator") return null;
  return (
    <FormSection
      title="Simulator parameters"
      collapsible
      defaultOpen
      documentationId="new-tune.simulator-parameters"
    >
      {!props.simulatorCapabilities && (
        <SelectField
          label="Controller direction"
          value={props.form.simDirection}
          onChange={(value) => props.onChange("simDirection", value)}
          options={["direct", "reverse"]}
          displayLabel={(value) => DIRECTION_LABELS[value]}
          required
          error={props.fieldError?.("simDirection")}
        />
      )}
      <SimulatorProcessFields {...props} />
      <SimulatorRangeFields {...props} />
      <SimulatorInitialFields {...props} />
    </FormSection>
  );
}
