"use client";

import Link from "next/link";
import type { FormEvent } from "react";
import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  api,
  errorMessage,
  type EisenhowerCategory,
  type EisenhowerTask,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { toast } from "@/lib/toast";
import {
  Button,
  DateTimeCell,
  ErrorState,
  LoadingState,
  Panel,
  ReadOnlyPanel,
  SelectField,
  TextArea,
  TextInput,
} from "@/components/ui";
import { FIELD_LIMIT } from "@/lib/field-limits";

const CATEGORIES: EisenhowerCategory[] = [
  "DO_FIRST",
  "SCHEDULE",
  "DELEGATE",
  "ELIMINATE",
];

export default function EisenhowerTaskDetailPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <EisenhowerTaskDetail />
    </Suspense>
  );
}

function EisenhowerTaskDetail() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const returnTo = searchParams.get("returnTo");
  const { token, hasPermission } = useAuth();
  const [task, setTask] = useState<EisenhowerTask | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    title: "",
    notes: "",
    category: "DO_FIRST" as EisenhowerCategory,
  });

  const canEdit = hasPermission("EISENHOWER_UPDATE");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!token || !params.id) return;
      try {
        const res = await api.getEisenhowerTask(token, params.id);
        if (!cancelled) {
          setTask(res.data.task);
          setForm({
            title: res.data.task.title,
            notes: res.data.task.notes ?? "",
            category: res.data.task.category,
          });
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, params.id]);

  async function onSave(e: FormEvent) {
    e.preventDefault();
    if (!token || !task) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.updateEisenhowerTask(token, task.id, {
        title: form.title,
        notes: form.notes.trim() || null,
        category: form.category,
      });
      setTask(res.data.task);
      setEditing(false);
      toast.success("Priority updated");
      if (returnTo) {
        router.push(returnTo);
      }
    } catch (err) {
      setError(errorMessage(err, "Unable to save priority"));
    } finally {
      setBusy(false);
    }
  }

  const backHref = returnTo || "/eisenhower";

  if (error && !task) {
    return (
      <div className="space-y-2">
        <Link href={backHref} className="text-sm text-slate-600 underline">
          ← Eisenhower
        </Link>
        <ErrorState message={error} />
      </div>
    );
  }
  if (!task) return <LoadingState />;

  const backLabel = returnTo
    ? `← Back to ${task.profile.displayName}`
    : "← Eisenhower";

  const detailPanel = task.isHistory ? (
    <ReadOnlyPanel title="Eisenhower priority">
      <dl className="grid gap-4 sm:grid-cols-2">
        <div>
          <dt className="text-xs uppercase text-slate-500">Created by</dt>
          <dd>
            {task.createdBy.firstName} {task.createdBy.lastName}
          </dd>
        </div>
        <div>
          <dt className="text-xs uppercase text-slate-500">Updated</dt>
          <dd>
            <DateTimeCell value={task.updatedAt} />
          </dd>
        </div>
      </dl>
      <div>
        <h2 className="text-xs uppercase text-slate-500">Notes</h2>
        <p className="mt-2 whitespace-pre-wrap">{task.notes ?? "—"}</p>
      </div>
    </ReadOnlyPanel>
  ) : (
    <Panel title="Current month priority" tone="active">
      <dl className="grid gap-4 p-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs uppercase text-slate-500">Created by</dt>
          <dd>
            {task.createdBy.firstName} {task.createdBy.lastName}
          </dd>
        </div>
        <div>
          <dt className="text-xs uppercase text-slate-500">Updated</dt>
          <dd>
            <DateTimeCell value={task.updatedAt} />
          </dd>
        </div>
      </dl>
      <div className="border-t border-slate-100 p-4">
        <h2 className="text-xs uppercase text-slate-500">Notes</h2>
        <p className="mt-2 whitespace-pre-wrap">{task.notes ?? "—"}</p>
      </div>
    </Panel>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={backHref} className="text-sm text-slate-600 underline">
            {backLabel}
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {task.title}
          </h1>
          <p className="text-sm text-slate-600">
            {task.profile.displayName} · {task.monthLabel} · {task.category}
            {task.isHistory ? " · history" : " · current month"}
            {task.isExpired ? " · expired" : ""}
          </p>
        </div>
        {canEdit && !editing && !task.isHistory && (
          <Button variant="secondary" onClick={() => setEditing(true)}>
            Edit
          </Button>
        )}
      </div>

      {error && <ErrorState message={error} />}

      {editing && !task.isHistory ? (
        <form
          onSubmit={onSave}
          className="space-y-4 rounded border border-slate-200 bg-white p-4"
        >
          <TextInput
            label="Title"
            required
            maxLength={FIELD_LIMIT.title}
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
          <SelectField
            label="Category"
            value={form.category}
            onChange={(e) =>
              setForm({
                ...form,
                category: e.target.value as EisenhowerCategory,
              })
            }
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </SelectField>
          <TextArea
            label="Notes"
            rows={4}
            maxLength={FIELD_LIMIT.longText}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </Button>
            <Button variant="secondary" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        detailPanel
      )}
    </div>
  );
}
