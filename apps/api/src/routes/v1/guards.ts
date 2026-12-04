import {
  eq,
  getDb,
  projects,
  type CloudEntitlementCode,
  type ConsumeQuotaResult,
  type SpendCapResult,
} from "@parrotrank/db";
import {
  assertWorkspaceMember,
  type AuthUserContext,
} from "../../middleware/auth.js";

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string | undefined | null): boolean {
  return typeof value === "string" && UUID_REGEX.test(value);
}

export function isWorkspaceAdminRole(role: string | undefined | null): boolean {
  return role === "owner" || role === "admin";
}

export function isTokenScopedOutsideWorkspace(
  authUser: AuthUserContext,
  workspaceId: string
): boolean {
  return Boolean(authUser.workspaceId && authUser.workspaceId !== workspaceId);
}

export function redactProjectForRole<
  T extends { edgeIngestToken?: string | null },
>(project: T, role: string): Omit<T, "edgeIngestToken"> & { edgeIngestToken: string | null } {
  return {
    ...project,
    edgeIngestToken: isWorkspaceAdminRole(role)
      ? (project.edgeIngestToken ?? null)
      : null,
  };
}

export function billingErrorStatus(
  code:
    | CloudEntitlementCode
    | SpendCapResult["code"]
    | ConsumeQuotaResult["code"]
): 402 | 429 {
  if (
    code === "GLOBAL_SPEND_CAP_EXCEEDED" ||
    code === "WORKSPACE_SPEND_CAP_EXCEEDED"
  ) {
    return 429;
  }
  return 402;
}

export type WorkspaceAccessResult =
  | { ok: true; membership: { role: string } }
  | { ok: false; status: 400 | 403; error: string };

export async function authorizeWorkspaceAccess(
  authUser: AuthUserContext,
  workspaceId: string,
  options: { requireAdmin?: boolean } = {}
): Promise<WorkspaceAccessResult> {
  if (!isValidUuid(workspaceId)) {
    return { ok: false, status: 400, error: "Invalid workspaceId format" };
  }

  if (isTokenScopedOutsideWorkspace(authUser, workspaceId)) {
    return {
      ok: false,
      status: 403,
      error: "Token is scoped to a different workspace",
    };
  }

  const membership = await assertWorkspaceMember(authUser.id, workspaceId);
  if (!membership) {
    return { ok: false, status: 403, error: "Forbidden" };
  }

  if (options.requireAdmin && !isWorkspaceAdminRole(membership.role)) {
    return {
      ok: false,
      status: 403,
      error: "Workspace owner or admin role required",
    };
  }

  return { ok: true, membership };
}

export type ProjectAccessResult =
  | {
      ok: true;
      project: typeof projects.$inferSelect;
      membership: { role: string };
    }
  | { ok: false; status: 400 | 403 | 404; error: string };

export async function authorizeProjectAccess(
  authUser: AuthUserContext,
  projectId: string,
  options: { requireAdmin?: boolean } = {}
): Promise<ProjectAccessResult> {
  if (!isValidUuid(projectId)) {
    return { ok: false, status: 400, error: "Invalid projectId format" };
  }

  const db = getDb();
  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!project) {
    return { ok: false, status: 404, error: "Project not found" };
  }

  if (isTokenScopedOutsideWorkspace(authUser, project.workspaceId)) {
    return {
      ok: false,
      status: 403,
      error: "Token is scoped to a different workspace",
    };
  }

  const membership = await assertWorkspaceMember(
    authUser.id,
    project.workspaceId
  );
  if (!membership) {
    return { ok: false, status: 403, error: "Forbidden" };
  }

  if (options.requireAdmin && !isWorkspaceAdminRole(membership.role)) {
    return {
      ok: false,
      status: 403,
      error: "Workspace owner or admin role required",
    };
  }

  return { ok: true, project, membership };
}
