import { FormSection } from "../../components/ui";
import { LoopMappingEditor } from "./LoopMappingEditor";
import type { NewRunSectionProps } from "./newRunSectionShared";

export function LoopMappingSection({
  form,
  template,
  onTagSourceChange,
  onTagChange,
  onValueSourceChange,
  onValueTagChange,
  onValueChange,
  onResetTag,
  onResetValue,
  onResetAll,
  fieldError,
  validationAttempt = 0,
}: Pick<
  NewRunSectionProps,
  | "form"
  | "template"
  | "onTagSourceChange"
  | "onTagChange"
  | "onValueSourceChange"
  | "onValueTagChange"
  | "onValueChange"
  | "onResetTag"
  | "onResetValue"
  | "onResetAll"
  | "fieldError"
> & { readonly validationAttempt?: number }) {
  if (form.driver === "simulator") return null;
  const overrides =
    Object.values(form.tagSources).filter((source) => source === "custom")
      .length +
    Object.values(form.valueSources).filter((source) => source !== "tag")
      .length;
  const overrideClass =
    overrides > 0
      ? "border-amber-700 bg-amber-950/50 text-amber-300"
      : "border-slate-700 bg-slate-900 text-slate-400";
  let overrideLabel = "Template defaults";
  if (overrides > 0) {
    overrideLabel = `${overrides} override${overrides === 1 ? "" : "s"}`;
  }
  return (
    <FormSection
      title="Loop mapping"
      collapsible
      defaultOpen={overrides > 0}
      autoExpand={validationAttempt}
      documentationId="new-tune.loop-mapping"
      trailing={
        <span
          className={`rounded-full border px-2 py-0.5 text-xs font-medium normal-case tracking-normal ${overrideClass}`}
        >
          {overrideLabel}
        </span>
      }
    >
      <LoopMappingEditor
        state={form}
        template={template}
        onTagSourceChange={onTagSourceChange}
        onTagChange={onTagChange}
        onValueSourceChange={onValueSourceChange}
        onValueTagChange={onValueTagChange}
        onValueChange={onValueChange}
        onResetTag={onResetTag}
        onResetValue={onResetValue}
        onResetAll={onResetAll}
        fieldError={fieldError}
      />
    </FormSection>
  );
}
