import { Link } from "react-router";
import { runExportUrl } from "../../api/runs";
import type { StartRunRequest } from "../../api/runs";
import { CopyButton } from "../../components/CopyButton";
import type { CapabilityActions } from "../../api/capabilities";
import { Button, PageHeading } from "../../components/ui";

interface RunDetailActionsProps {
  readonly id: string | undefined;
  readonly runId: number;
  readonly historyHref: string;
  readonly demo: boolean;
  readonly actions: CapabilityActions;
  readonly isRunning: boolean;
  readonly hasSamples: boolean;
  readonly originalRequest?: StartRunRequest | null;
  readonly cancelPending: boolean;
  readonly deletePending: boolean;
  readonly duplicateTitle?: string;
  readonly onCancel: () => void;
  readonly onDelete: () => void;
  readonly onDuplicate: () => void;
}

export function RunDetailActions({
  id,
  runId,
  historyHref,
  demo,
  actions,
  isRunning,
  hasSamples,
  originalRequest,
  cancelPending,
  deletePending,
  duplicateTitle,
  onCancel,
  onDelete,
  onDuplicate,
}: RunDetailActionsProps) {
  const canDuplicate =
    originalRequest !== null && originalRequest !== undefined;

  return (
    <PageHeading
      sticky
      title={demo ? `Simulator demo #${id ?? ""}` : `Tune #${id ?? ""}`}
      documentationId="run-detail.page"
      titleActions={
        Number.isSafeInteger(runId) ? (
          <CopyButton value={String(runId)} label="run ID" />
        ) : undefined
      }
      actions={
        <>
          {isRunning && actions.cancel_run && (
            <Button
              variant="danger"
              disabled={cancelPending}
              onClick={onCancel}
            >
              {cancelPending ? "Cancelling…" : "Cancel tune"}
            </Button>
          )}
          {!isRunning && hasSamples && actions.export_run && (
            <>
              <a href={runExportUrl(runId, "csv")} download>
                <Button>Export CSV</Button>
              </a>
              <a href={runExportUrl(runId, "json")} download>
                <Button>Export JSON</Button>
              </a>
            </>
          )}
          {!isRunning && actions.delete_run && (
            <Button
              variant="danger"
              disabled={deletePending}
              onClick={onDelete}
            >
              {deletePending ? "Deleting…" : "Delete tune"}
            </Button>
          )}
          <Button
            disabled={!canDuplicate}
            title={duplicateTitle}
            onClick={onDuplicate}
          >
            Duplicate this run
          </Button>
          <Link to={historyHref}>
            <Button>{demo ? "Back to History" : "Back to tune history"}</Button>
          </Link>
        </>
      }
    />
  );
}
