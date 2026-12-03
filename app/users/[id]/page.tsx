"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import type { FormEvent, ReactNode } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, errorMessage, type ManagedUserDetail } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { toast } from "@/lib/toast";
import { roleLabel } from "@/lib/labels";
import { formatDateTime } from "@/lib/dates";
import { StatusBadge } from "@/components/StatusBadge";
import {
  Avatar,
  Button,
  ConfirmDialog,
  Drawer,
  ErrorState,
  Panel,
  PasswordInput,
  SelectField,
  Skeleton,
  TextInput,
} from "@/components/ui";

const ROLE_OPTIONS = [
  "SUPER_ADMIN",
  "TEAM_LEAD",
  "COMMANDO_EXECUTIVE",
  "SALES_EXECUTIVE",
  "SALES_SUPPORT_EXECUTIVE",
] as const;

function passwordChecks(password: string) {
  return {
    length: password.length >= 8,
    letter: /[A-Za-z]/.test(password),
    number: /\d/.test(password),
  };
}

function generateTemporaryPassword() {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  const numbers = "23456789";
  const all = `${letters}${numbers}`;
  const pick = (source: string) =>
    source[Math.floor(Math.random() * source.length)]!;
  const chars = [
    pick(letters),
    pick(letters),
    pick(numbers),
    pick(numbers),
    ...Array.from({ length: 6 }, () => pick(all)),
  ];
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join("");
}

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[10rem_1fr] sm:items-start sm:gap-4">
      <dt className="text-xs font-medium uppercase tracking-wide text-[var(--color-ink-subtle)]">
        {label}
      </dt>
      <dd className="text-sm text-[var(--color-ink)]">{children}</dd>
    </div>
  );
}

function Callout({
  tone = "info",
  title,
  children,
}: {
  tone?: "info" | "warning" | "danger";
  title: string;
  children: ReactNode;
}) {
  const tones = {
    info: "border-[var(--status-info-ring)] bg-[var(--status-info-bg)] text-[var(--status-info)]",
    warning:
      "border-[var(--status-warn-ring)] bg-[var(--status-warn-bg)] text-[var(--status-warn)]",
    danger:
      "border-[var(--status-danger-ring)] bg-[var(--status-danger-bg)] text-[var(--status-danger)]",
  };
  return (
    <div
      className={`rounded-[var(--radius-sm)] border px-3 py-3 text-sm ${tones[tone]}`}
      role="status"
    >
      <p className="font-medium">{title}</p>
      <div className="mt-1 text-[var(--color-ink-muted)]">{children}</div>
    </div>
  );
}

function detectRoleChangeBlock(
  user: ManagedUserDetail,
  targetRole: string,
): string | null {
  if (user.role.code !== "SALES_EXECUTIVE" || targetRole === user.role.code) {
    return null;
  }
  if (user.profile?.currentAssignment) {
    return "This user has an active Sales Executive assignment. Resolve the active assignment before changing their role.";
  }
  // SE ↔ SSE is a designation switch: the profile is archived, not blocking.
  if (targetRole === "SALES_SUPPORT_EXECUTIVE") return null;
  if (user.profile && !user.profile.archivedAt) {
    return "This user has a Sales Executive profile. Archive or resolve the profile before changing their role.";
  }
  return null;
}

export default function UserDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const { token, hasPermission, user: me } = useAuth();
  const [user, setUser] = useState<ManagedUserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
  });
  const [roleCode, setRoleCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusConfirm, setStatusConfirm] = useState(false);
  const [roleConfirm, setRoleConfirm] = useState(false);
  const [roleBlockReason, setRoleBlockReason] = useState<string | null>(null);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    password: "",
    confirmPassword: "",
  });
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>(
    {},
  );
  const [passwordCopied, setPasswordCopied] = useState(false);

  const canUpdate = hasPermission("USER_UPDATE");
  const canStatus = hasPermission("USER_STATUS_UPDATE");
  const canRole = hasPermission("USER_ROLE_UPDATE");
  const passwordCheck = useMemo(
    () => passwordChecks(passwordForm.password),
    [passwordForm.password],
  );
  const passwordReady =
    passwordCheck.length &&
    passwordCheck.letter &&
    passwordCheck.number &&
    passwordForm.password === passwordForm.confirmPassword &&
    passwordForm.password.length > 0;

  const load = useCallback(async () => {
    if (!token || !id) return;
    setLoading(true);
    try {
      const res = await api.getUser(token, id);
      setUser(res.data.user);
      setEditForm({
        firstName: res.data.user.firstName,
        lastName: res.data.user.lastName,
        email: res.data.user.email,
      });
      setRoleCode(res.data.user.role.code);
      setRoleBlockReason(null);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load user");
    } finally {
      setLoading(false);
    }
  }, [token, id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onSaveAccount(e: FormEvent) {
    e.preventDefault();
    if (!token || !user) return;
    setBusy(true);
    try {
      const res = await api.updateUser(token, user.id, {
        firstName: editForm.firstName.trim(),
        lastName: editForm.lastName.trim(),
        email: editForm.email.trim(),
      });
      setUser(res.data.user);
      setEditing(false);
      toast.success("User updated");
    } catch (err) {
      toast.error(errorMessage(err, "Unable to update user"));
    } finally {
      setBusy(false);
    }
  }

  async function onToggleStatus() {
    if (!token || !user) return;
    setBusy(true);
    try {
      const res = await api.updateUserStatus(token, user.id, !user.isActive);
      setUser(res.data.user);
      setStatusConfirm(false);
      toast.success(user.isActive ? "User deactivated" : "User reactivated");
    } catch (err) {
      toast.error(errorMessage(err, "Unable to update user status"));
    } finally {
      setBusy(false);
    }
  }

  async function onChangeRole() {
    if (!token || !user) return;
    setBusy(true);
    try {
      const res = await api.updateUserRole(token, user.id, roleCode);
      setUser(res.data.user);
      setRoleCode(res.data.user.role.code);
      setRoleBlockReason(null);
      setRoleConfirm(false);
      toast.success("Role updated");
    } catch (err) {
      setRoleBlockReason(errorMessage(err, "Unable to change role"));
      setRoleConfirm(false);
    } finally {
      setBusy(false);
    }
  }

  function openPasswordDrawer() {
    setPasswordForm({ password: "", confirmPassword: "" });
    setPasswordErrors({});
    setPasswordCopied(false);
    setPasswordOpen(true);
  }

  function closePasswordDrawer(options?: { force?: boolean }) {
    if (busy && !options?.force) return;
    setPasswordOpen(false);
    setPasswordForm({ password: "", confirmPassword: "" });
    setPasswordErrors({});
    setPasswordCopied(false);
  }

  function applyGeneratedPassword() {
    const next = generateTemporaryPassword();
    setPasswordForm({ password: next, confirmPassword: next });
    setPasswordErrors({});
    setPasswordCopied(false);
  }

  async function copyPassword() {
    if (!passwordForm.password) return;
    try {
      await navigator.clipboard.writeText(passwordForm.password);
      setPasswordCopied(true);
      toast.success("Password copied");
    } catch {
      toast.error("Could not copy password");
    }
  }

  async function onSavePassword(e: FormEvent) {
    e.preventDefault();
    if (!token || !user) return;

    const nextErrors: Record<string, string> = {};
    if (!passwordCheck.length || !passwordCheck.letter || !passwordCheck.number) {
      nextErrors.password =
        "Use at least 8 characters with a letter and a number";
    }
    if (!passwordForm.confirmPassword) {
      nextErrors.confirmPassword = "Confirm the new password";
    } else if (passwordForm.password !== passwordForm.confirmPassword) {
      nextErrors.confirmPassword = "Passwords do not match";
    }
    setPasswordErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setBusy(true);
    try {
      await api.setUserPassword(token, user.id, {
        password: passwordForm.password,
        confirmPassword: passwordForm.confirmPassword,
      });
      setBusy(false);
      closePasswordDrawer({ force: true });
      toast.success("Password updated", {
        description:
          "Share the new password securely. Their other signed-in sessions were signed out.",
      });
    } catch (err) {
      toast.error(errorMessage(err, "Unable to update password"));
      setBusy(false);
    }
  }

  const fullName = user ? `${user.firstName} ${user.lastName}` : "";
  const roleUnchanged = Boolean(user && roleCode === user.role.code);
  const roleBlockMessage =
    roleBlockReason ?? (user ? detectRoleChangeBlock(user, roleCode) : null);
  const roleChangeBlocked = Boolean(roleBlockMessage);
  const canSubmitRoleChange =
    Boolean(user) && !roleUnchanged && !roleChangeBlocked && !busy;

  const roleConfirmMessage = useMemo(() => {
    if (!user) return "";
    const base = `Change ${fullName} from ${roleLabel(user.role.code)} to ${roleLabel(roleCode)}?`;
    const isDesignationSwitch =
      ["SALES_EXECUTIVE", "SALES_SUPPORT_EXECUTIVE"].includes(user.role.code) &&
      ["SALES_EXECUTIVE", "SALES_SUPPORT_EXECUTIVE"].includes(roleCode);
    return isDesignationSwitch
      ? `${base}\n\nOnly the designation changes. Their profile, tasks, activities, logs, notes, reviews, performance and all other history stay intact and remain linked to them.`
      : base;
  }, [user, fullName, roleCode]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-16 w-full max-w-xl" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      </div>
    );
  }

  if (error || !user) {
    return <ErrorState message={error ?? "User not found"} onRetry={() => void load()} />;
  }

  const isSelf = me?.id === user.id;

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <Link
          href="/users"
          className="inline-flex text-sm font-medium text-[var(--color-brand)] hover:underline"
        >
          ← Back to Users
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <Avatar name={fullName} size="lg" />
            <div className="min-w-0">
              <h1 className="truncate text-[1.75rem] font-semibold tracking-tight text-[var(--color-ink)]">
                {fullName}
              </h1>
              <p className="mt-0.5 truncate text-sm text-[var(--color-ink-muted)]">
                {user.email}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <StatusBadge
                  status={user.role.code}
                  label={roleLabel(user.role.code)}
                />
                <StatusBadge status={user.isActive ? "ACTIVE" : "INACTIVE"} />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {user.profile?.id ? (
              <Button
                variant="secondary"
                onClick={() => router.push(`/profiles/${user.profile!.id}`)}
              >
                View profile
              </Button>
            ) : null}
            {canUpdate ? (
              <Button
                variant="secondary"
                onClick={openPasswordDrawer}
                disabled={!user.isActive}
              >
                Reset password
              </Button>
            ) : null}
            {canUpdate && !editing ? (
              <Button variant="secondary" onClick={() => setEditing(true)}>
                Edit
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Account">
          <div className="p-4">
            {!editing ? (
              <dl className="space-y-3">
                <InfoRow label="Name">{fullName}</InfoRow>
                <InfoRow label="Email">{user.email}</InfoRow>
                <InfoRow label="System Role">
                  {roleLabel(user.role.code)}
                </InfoRow>
                <InfoRow label="Status">
                  <StatusBadge status={user.isActive ? "ACTIVE" : "INACTIVE"} />
                </InfoRow>
                <InfoRow label="Created">
                  {formatDateTime(user.createdAt)}
                </InfoRow>
                <InfoRow label="Updated">
                  {formatDateTime(user.updatedAt)}
                </InfoRow>
              </dl>
            ) : (
              <form onSubmit={onSaveAccount} className="grid gap-3">
                <TextInput
                  label="First name"
                  required
                  value={editForm.firstName}
                  onChange={(e) =>
                    setEditForm({ ...editForm, firstName: e.target.value })
                  }
                />
                <TextInput
                  label="Last name"
                  required
                  value={editForm.lastName}
                  onChange={(e) =>
                    setEditForm({ ...editForm, lastName: e.target.value })
                  }
                />
                <TextInput
                  label="Email"
                  type="email"
                  required
                  value={editForm.email}
                  onChange={(e) =>
                    setEditForm({ ...editForm, email: e.target.value })
                  }
                  hint="Email is used as the login identifier."
                />
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button type="submit" disabled={busy}>
                    {busy ? "Saving…" : "Save"}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setEditing(false);
                      setEditForm({
                        firstName: user.firstName,
                        lastName: user.lastName,
                        email: user.email,
                      });
                    }}
                    disabled={busy}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            )}
          </div>
        </Panel>

        <Panel title="Organization">
          <div className="p-4">
            {user.team ? (
              <dl className="space-y-3">
                <InfoRow label="Team">
                  <Link
                    href={`/teams/${user.team.id}`}
                    className="font-medium text-[var(--color-brand)] hover:underline"
                  >
                    {user.team.name}
                  </Link>
                </InfoRow>
                <InfoRow label="Role in team">
                  {roleLabel(user.team.roleInTeam)}
                </InfoRow>
                <InfoRow label="Membership">
                  <StatusBadge status="ACTIVE" />
                </InfoRow>
              </dl>
            ) : (
              <div className="rounded-[var(--radius-sm)] border border-dashed border-[var(--color-line-strong)] px-4 py-8 text-center">
                <p className="text-sm font-medium text-[var(--color-ink)]">
                  No team membership
                </p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-[var(--color-ink-muted)]">
                  This account is not currently assigned to a team.
                </p>
              </div>
            )}
          </div>
        </Panel>

        <Panel title="Business Profile">
          <div className="p-4">
            {user.role.code !== "SALES_EXECUTIVE" ? (
              <div className="flex gap-3 rounded-[var(--radius-sm)] border border-dashed border-[var(--color-line-strong)] bg-[var(--color-surface-2)] px-4 py-5">
                <span
                  className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-surface)] text-[var(--color-ink-muted)] ring-1 ring-[var(--color-line)]"
                  aria-hidden
                >
                  <svg
                    viewBox="0 0 20 20"
                    fill="none"
                    className="h-4 w-4"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  >
                    <path d="M10 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
                    <path d="M3.5 16.5c1.6-2.4 4-3.5 6.5-3.5s4.9 1.1 6.5 3.5" />
                  </svg>
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--color-ink)]">
                    No Sales Executive Profile
                  </p>
                  <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
                    This account is currently a {roleLabel(user.role.code)}{" "}
                    account and therefore does not have a Sales Executive
                    profile.
                  </p>
                </div>
              </div>
            ) : user.profile ? (
              <dl className="space-y-3">
                <InfoRow label="Profile">
                  <span className="font-medium">{user.profile.displayName}</span>
                </InfoRow>
                <InfoRow label="Team">{user.profile.team.name}</InfoRow>
                <InfoRow label="Current Commando">
                  {user.profile.currentAssignment
                    ? `${user.profile.currentAssignment.commando.firstName} ${user.profile.currentAssignment.commando.lastName}`
                    : "None"}
                </InfoRow>
                <InfoRow label="Assignment">
                  {user.profile.currentAssignment ? (
                    <StatusBadge
                      status={user.profile.currentAssignment.status}
                    />
                  ) : (
                    "—"
                  )}
                </InfoRow>
                <div className="pt-1">
                  <Link
                    href={`/profiles/${user.profile.id}`}
                    className="text-sm font-medium text-[var(--color-brand)] hover:underline"
                  >
                    Open Sales Executive profile
                  </Link>
                </div>
              </dl>
            ) : (
              <div className="space-y-3">
                <Callout tone="warning" title="Sales Executive profile missing">
                  This Sales Executive account does not have a business profile
                  yet.
                </Callout>
                {hasPermission("PROFILE_MANAGE") ? (
                  <Button
                    onClick={() => router.push("/profiles")}
                  >
                    Create profile
                  </Button>
                ) : null}
              </div>
            )}
          </div>
        </Panel>

        {canUpdate ? (
          <Panel title="Sign-in password">
            <div className="space-y-4 p-4">
              <div className="flex gap-3 rounded-[var(--radius-sm)] border border-[var(--color-line)] bg-[var(--color-surface-2)] px-4 py-4">
                <span
                  className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-surface)] text-[var(--color-ink-muted)] ring-1 ring-[var(--color-line)]"
                  aria-hidden
                >
                  <svg
                    viewBox="0 0 20 20"
                    fill="none"
                    className="h-4 w-4"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  >
                    <rect x="4.5" y="8.5" width="11" height="8" rx="1.5" />
                    <path d="M7 8.5V6.5a3 3 0 0 1 6 0v2" />
                  </svg>
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--color-ink)]">
                    Reset access for {user.firstName}
                  </p>
                  <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
                    Set a temporary password when someone is locked out or
                    starting fresh. They can sign in immediately with the new
                    password. Existing sessions are signed out for safety.
                  </p>
                </div>
              </div>

              {!user.isActive ? (
                <Callout tone="warning" title="Account deactivated">
                  Activate this account first, then set a new password.
                </Callout>
              ) : (
                <Callout tone="info" title="Share securely">
                  Copy the temporary password and send it through a private
                  channel. Do not put it in email subject lines or chat that
                  others can see.
                </Callout>
              )}

              <Button
                onClick={openPasswordDrawer}
                disabled={!user.isActive || busy}
              >
                Set new password
              </Button>
            </div>
          </Panel>
        ) : null}

        {canRole && !isSelf ? (
          <Panel title="Change Role">
            <div className="space-y-4 p-4">
              <InfoRow label="Current role">
                <StatusBadge
                  status={user.role.code}
                  label={roleLabel(user.role.code)}
                />
              </InfoRow>

              <SelectField
                label="New role"
                value={roleCode}
                onChange={(e) => {
                  setRoleCode(e.target.value);
                  setRoleBlockReason(null);
                }}
                disabled={busy}
              >
                {ROLE_OPTIONS.map((code) => (
                  <option key={code} value={code}>
                    {roleLabel(code)}
                  </option>
                ))}
              </SelectField>

              <p className="text-sm text-[var(--color-ink-muted)]">
                Choose the system role this user should have. Permissions and
                available workspaces update immediately after a successful
                change.
              </p>

              {roleChangeBlocked ? (
                <Callout tone="warning" title="Role change blocked">
                  {roleBlockMessage}
                </Callout>
              ) : (
                <Callout tone="info" title="Safety check">
                  Role changes are blocked when active assignments or an SE
                  profile still depend on the current role. Switching between
                  Sales Executive and Sales Support keeps all existing data.
                  The server enforces these rules even if the UI allows
                  submission.
                </Callout>
              )}

              <Button
                disabled={!canSubmitRoleChange}
                onClick={() => setRoleConfirm(true)}
              >
                Change Role
              </Button>
            </div>
          </Panel>
        ) : null}
      </div>

      {canStatus && !isSelf ? (
        <Panel title="Danger zone" tone="history">
          <div className="space-y-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 max-w-xl">
                <p className="text-sm font-medium text-[var(--color-ink)]">
                  {user.isActive ? "Deactivate account" : "Activate account"}
                </p>
                <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
                  {user.isActive
                    ? "Deactivated users cannot sign in. Historical records and audit history are preserved."
                    : "Re-enable sign-in for this account. Existing role and team membership stay as configured."}
                </p>
              </div>
              <Button
                variant={user.isActive ? "danger" : "secondary"}
                onClick={() => setStatusConfirm(true)}
                disabled={busy}
              >
                {user.isActive ? "Deactivate" : "Activate"}
              </Button>
            </div>
          </div>
        </Panel>
      ) : null}

      <ConfirmDialog
        open={statusConfirm}
        title={user.isActive ? "Deactivate user?" : "Activate user?"}
        message={
          user.isActive
            ? `${fullName} will be unable to sign in. Historical records remain.`
            : `${fullName} will be able to sign in again.`
        }
        confirmLabel={user.isActive ? "Deactivate" : "Activate"}
        danger={user.isActive}
        busy={busy}
        onConfirm={() => void onToggleStatus()}
        onCancel={() => setStatusConfirm(false)}
      />

      <ConfirmDialog
        open={roleConfirm}
        title="Change role?"
        message={roleConfirmMessage}
        confirmLabel="Change Role"
        busy={busy}
        onConfirm={() => void onChangeRole()}
        onCancel={() => setRoleConfirm(false)}
      />

      <Drawer
        open={passwordOpen}
        onClose={() => closePasswordDrawer()}
        title="Set new password"
        description={`Temporary sign-in password for ${fullName}.`}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => closePasswordDrawer()}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="reset-password-form"
              disabled={busy || !passwordReady}
            >
              {busy ? "Saving…" : "Save password"}
            </Button>
          </div>
        }
      >
        <form
          id="reset-password-form"
          onSubmit={(e) => void onSavePassword(e)}
          className="space-y-4"
        >
          <div className="rounded-[var(--radius-sm)] border border-[var(--color-line)] bg-[var(--color-surface-2)] px-3 py-3 text-sm text-[var(--color-ink-muted)]">
            <p>
              <span className="font-medium text-[var(--color-ink)]">
                {user.email}
              </span>{" "}
              will use this password on the next sign-in.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="soft"
              size="sm"
              onClick={applyGeneratedPassword}
              disabled={busy}
            >
              Generate temporary password
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void copyPassword()}
              disabled={busy || !passwordForm.password}
            >
              {passwordCopied ? "Copied" : "Copy"}
            </Button>
          </div>

          <PasswordInput
            label="New password"
            required
            autoComplete="new-password"
            value={passwordForm.password}
            onChange={(e) => {
              setPasswordCopied(false);
              setPasswordForm((prev) => ({
                ...prev,
                password: e.target.value,
              }));
              setPasswordErrors((prev) => {
                const next = { ...prev };
                delete next.password;
                return next;
              });
            }}
            error={passwordErrors.password}
            hint="At least 8 characters, including a letter and a number."
          />

          <ul className="space-y-1.5 text-sm" aria-label="Password requirements">
            {(
              [
                ["length", "At least 8 characters"],
                ["letter", "Includes a letter"],
                ["number", "Includes a number"],
              ] as const
            ).map(([key, label]) => {
              const ok = passwordCheck[key];
              const started = passwordForm.password.length > 0;
              return (
                <li
                  key={key}
                  className={`flex items-center gap-2 ${
                    !started
                      ? "text-[var(--color-ink-subtle)]"
                      : ok
                        ? "text-[var(--status-success)]"
                        : "text-[var(--color-ink-muted)]"
                  }`}
                >
                  <span aria-hidden>{ok && started ? "✓" : "○"}</span>
                  {label}
                </li>
              );
            })}
          </ul>

          <PasswordInput
            label="Confirm password"
            required
            autoComplete="new-password"
            value={passwordForm.confirmPassword}
            onChange={(e) => {
              setPasswordForm((prev) => ({
                ...prev,
                confirmPassword: e.target.value,
              }));
              setPasswordErrors((prev) => {
                const next = { ...prev };
                delete next.confirmPassword;
                return next;
              });
            }}
            error={passwordErrors.confirmPassword}
          />

          {passwordForm.confirmPassword &&
          passwordForm.password !== passwordForm.confirmPassword ? (
            <p className="text-sm text-[var(--status-danger)]" role="alert">
              Passwords do not match yet.
            </p>
          ) : null}
        </form>
      </Drawer>
    </div>
  );
}
