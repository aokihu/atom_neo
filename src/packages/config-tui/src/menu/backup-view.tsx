import { useState } from "react";
import { Spinner, useTerminalIntegration } from "@atom-neo/tui-kit";
import { readEnvKeys, readJsonFile } from "../wizard-logic";
import { buildConfigDiff } from "./config-diff";
import { MenuConfirm, MenuPrompt, MenuScreen, MenuSecretPrompt } from "./menu-frame";
import type { MenuPreview } from "./menu-frame";
import { MenuDiffConfirm } from "./menu-diff";
import type { MenuActions } from "./menu-types";

export function BackupView({ workspace, gateway, core, notice, onExport, onImport, onBack }: {
  workspace: string;
  gateway: "online" | "offline" | "unknown";
  core: "online" | "offline" | "unknown";
  notice?: string;
  onExport: () => void;
  onImport: () => void;
  onBack: () => void;
}) {
  return (
    <MenuScreen
      title="Backup"
      height={14}
      workspace={workspace}
      gateway={gateway}
      core={core}
      items={[
        { key: "export", label: "Export ›", detail: "config.json + .env" },
        { key: "import", label: "Import ›", detail: "Restore from .atombak" },
        { key: "back", label: "‹ Back" },
      ]}
      preview={(item): MenuPreview => {
        if (item.key === "export") return { title: "Export", lines: ["Includes config.json and .env.", "A password encrypts the archive.", "Unencrypted export requires confirmation."] };
        if (item.key === "import") return { title: "Import", lines: ["Restore from an .atombak archive.", "Review changes before restoring."] };
        return { title: "Back", lines: ["Return to Home."] };
      }}
      onSelect={(key) => key === "export" ? onExport() : key === "import" ? onImport() : onBack()}
      onBack={onBack}
      hint="↑/↓ move · Enter open · Esc back"
      notice={notice}
    />
  );
}

type ExportStep = "output" | "password" | "confirm-password" | "plaintext-confirm";

export function BackupExportView({ actions, title, onDone, onBack }: {
  actions: MenuActions;
  title: string;
  onDone: (message: string) => void;
  onBack: () => void;
}) {
  const [step, setStep] = useState<ExportStep>("output");
  const [output, setOutput] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const terminal = useTerminalIntegration();

  const runExport = (value?: string) => {
    if (busy) return;
    setBusy(true);
    terminal.working("Exporting archive…");
    void actions.exportBackup({ output: output || undefined, password: value })
      .then(message => {
        terminal.done("Backup exported");
        terminal.notify("Backup exported", "ATOM NEO");
        onDone(message);
      })
      .catch(caught => {
        const message = caught instanceof Error ? caught.message : String(caught);
        terminal.error(message);
        terminal.notify(`Backup export failed: ${message}`, "ATOM NEO");
        setError(message);
        setBusy(false);
        setStep("password");
      });
  };

  if (step === "output") {
    return (
      <MenuPrompt
        key="export-output"
        title={`${title} / Output`}
        label="Output path (optional)"
        value={output}
        placeholder="atom-backup-<time>.atombak"
        error={error}
        onSubmit={(value) => {
          setOutput(value);
          setError("");
          setStep("password");
        }}
        onCancel={onBack}
        hint="Enter continue · Esc cancel"
      />
    );
  }

  if (step === "password") {
    return (
      <MenuSecretPrompt
        key="export-password"
        title={`${title} / Password`}
        label="Password (leave blank for plaintext)"
        placeholder="Leave blank for unencrypted export"
        error={error}
        busyLabel={busy ? "Exporting archive…" : undefined}
        onSubmit={(value) => {
          if (!value) {
            setPassword("");
            setError("");
            setStep("plaintext-confirm");
            return;
          }
          const problem = actions.validateBackupPassword(value);
          if (problem) {
            setError(problem);
            return;
          }
          setPassword(value);
          setError("");
          setStep("confirm-password");
        }}
        onCancel={() => setStep("output")}
        hint="Enter continue · Esc back"
      />
    );
  }

  if (step === "confirm-password") {
    return (
      <MenuSecretPrompt
        key="export-confirm-password"
        title={`${title} / Confirm password`}
        label="Confirm password"
        error={error}
        busyLabel={busy ? "Exporting archive…" : undefined}
        onSubmit={(value) => {
          if (value !== password) {
            setError("Passwords do not match");
            return;
          }
          setError("");
          runExport(password);
        }}
        onCancel={() => setStep("password")}
        hint="Enter export · Esc back"
      />
    );
  }

  return (
    <MenuConfirm
      title={`${title} / Plaintext warning`}
      message="Export without a password? The archive will contain plaintext API keys."
      confirmLabel="Export plaintext"
      busyLabel={busy ? "Exporting archive…" : undefined}
      onConfirm={() => runExport(undefined)}
      onCancel={() => setStep("password")}
    />
  );
}

type ImportStep = "archive" | "password" | "env" | "preview";

export function BackupImportView({ actions, workspace, gateway, core, title, onDone, onBack }: {
  actions: MenuActions;
  workspace: string;
  gateway: "online" | "offline" | "unknown";
  core: "online" | "offline" | "unknown";
  title: string;
  onDone: (message: string) => void;
  onBack: () => void;
}) {
  const [step, setStep] = useState<ImportStep>("archive");
  const [archive, setArchive] = useState("");
  const [password, setPassword] = useState("");
  const [encrypted, setEncrypted] = useState(false);
  const [envMode, setEnvMode] = useState<"merge" | "replace">("merge");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewDiff, setPreviewDiff] = useState("");
  const [previewReady, setPreviewReady] = useState(false);
  const [previewId, setPreviewId] = useState("");
  const terminal = useTerminalIntegration();

  const beginPreview = (mode: "merge" | "replace") => {
    setEnvMode(mode);
    setStep("preview");
    setBusy(true);
    setPreviewReady(false);
    setPreviewDiff("");
    setPreviewId("");
    setError("");
    terminal.working("Reading archive…");
    const before = readJsonFile(`${workspace}/config.json`) ?? {};
    const envBeforeKeys = Object.keys(readEnvKeys(`${workspace}/.env`));
    void actions.previewImport({ archive, envMode: mode, password: password || undefined })
      .then(result => {
        setPreviewDiff(buildConfigDiff({
          before,
          after: result.config,
          envBeforeKeys,
          envAfterKeys: result.envKeys,
        }));
        setPreviewId(result.previewId);
        setPreviewReady(true);
        terminal.done("Import preview ready");
      })
      .catch(caught => {
        const message = caught instanceof Error ? caught.message : String(caught);
        terminal.error(message);
        setError(message);
        setStep(encrypted ? "password" : "archive");
      })
      .finally(() => setBusy(false));
  };

  if (step === "archive") {
    return (
      <MenuPrompt
        key="import-archive"
        title={`${title} / Archive`}
        label="Archive path"
        value={archive}
        placeholder="/path/to/backup.atombak"
        error={error}
        onSubmit={(value) => {
          if (!value) {
            setError("Archive path is required");
            return;
          }
          setArchive(value);
          setError("");
          setBusy(true);
          void actions.inspectBackup(value).then(summary => {
            setEncrypted(summary.encrypted);
            setStep(summary.encrypted ? "password" : "env");
          }).catch(caught => setError(caught instanceof Error ? caught.message : String(caught)))
            .finally(() => setBusy(false));
        }}
        onCancel={onBack}
        hint={busy ? "Inspecting archive…" : "Enter continue · Esc cancel"}
      />
    );
  }

  if (step === "password") {
    return (
      <MenuSecretPrompt
        key="import-password"
        title={`${title} / Password`}
        label="Archive password"
        placeholder="Encrypted archive"
        error={error}
        onSubmit={(value) => {
          if (!value) {
            setError("Password is required for an encrypted archive");
            return;
          }
          setPassword(value);
          setError("");
          setStep("env");
        }}
        onCancel={() => setStep("archive")}
        hint="Enter continue · Esc back"
      />
    );
  }

  if (step === "env") {
    return (
      <MenuScreen
        title={`${title} / .env mode`}
        workspace={workspace}
        gateway={gateway}
        core={core}
        items={[
          { key: "merge", label: "Merge .env", detail: "Keep unrelated keys" },
          { key: "replace", label: "Replace .env", detail: "Overwrite with archive" },
          { key: "back", label: "‹ Back" },
        ]}
        onSelect={(key) => {
          if (key === "back") {
            setStep(encrypted ? "password" : "archive");
            return;
          }
          beginPreview(key === "replace" ? "replace" : "merge");
        }}
        onBack={() => setStep(encrypted ? "password" : "archive")}
        hint="↑/↓ move · Enter continue · Esc back"
      />
    );
  }

  if (!previewReady) {
    return (
      <MenuScreen
        title={`${title} / Preview`}
        workspace={workspace}
        gateway={gateway}
        core={core}
        items={[{ key: "cancel", label: "‹ Cancel" }]}
        onSelect={() => setStep("env")}
        onBack={() => setStep("env")}
        hint="Preparing import preview… · Esc cancel"
      >
        <Spinner label="Reading archive and comparing config.json/.env…" />
      </MenuScreen>
    );
  }

  return (
    <MenuDiffConfirm
      title={`${title} / Review`}
      workspace={workspace}
      diff={previewDiff}
      message={`Apply ${envMode} import to config.json/.env in ${workspace}?`}
      confirmLabel={busy ? "Importing…" : "Import"}
      busy={busy}
      busyLabel="Importing archive…"
      onConfirm={() => {
        if (busy) return;
        setBusy(true);
        setError("");
        terminal.working("Importing archive…");
        void actions.importBackup({ archive, envMode, password: password || undefined, previewId: previewId || undefined })
          .then(message => {
            terminal.done("Backup imported");
            terminal.notify("Backup imported", "ATOM NEO");
            onDone(message);
          })
          .catch(caught => {
            const text = caught instanceof Error ? caught.message : String(caught);
            terminal.error(text);
            terminal.notify(`Backup import failed: ${text}`, "ATOM NEO");
            setError(text);
            setStep(encrypted ? "password" : "archive");
          })
          .finally(() => setBusy(false));
      }}
      onCancel={() => setStep("env")}
    />
  );
}
