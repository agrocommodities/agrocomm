import { eq, like } from "drizzle-orm";
import { db } from "@/db";
import { permissions, rolePermissions, roles } from "@/db/schema";

export interface SelfAssignableRole {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  icon: string;
}

/**
 * Roles with privileges granted by slug in code rather than by permission:
 * classifieds and job listings from these are published without moderation.
 */
const PRIVILEGED_SLUGS = new Set(["admin", "super-admin", "corretor"]);

async function getAdminRoleIds(): Promise<Set<number>> {
  const [systemRoles, rolesWithAdminPerms] = await Promise.all([
    db.select({ id: roles.id }).from(roles).where(eq(roles.isSystem, 1)),
    db
      .selectDistinct({ id: rolePermissions.roleId })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(like(permissions.key, "admin.%")),
  ]);
  return new Set([...systemRoles, ...rolesWithAdminPerms].map((r) => r.id));
}

/** Roles a user may pick for themselves in /ajustes. */
export async function getSelfAssignableRoles(): Promise<SelfAssignableRole[]> {
  const [allRoles, adminRoleIds] = await Promise.all([
    db
      .select({
        id: roles.id,
        name: roles.name,
        slug: roles.slug,
        description: roles.description,
        icon: roles.icon,
      })
      .from(roles)
      .orderBy(roles.name),
    getAdminRoleIds(),
  ]);
  return allRoles.filter(
    (r) => !adminRoleIds.has(r.id) && !PRIVILEGED_SLUGS.has(r.slug),
  );
}

/** Name of the user's role when only an admin may change it, else null. */
export async function getLockedRoleName(
  roleId: number | null,
): Promise<string | null> {
  if (roleId === null) return null;
  const [role] = await db
    .select({ name: roles.name })
    .from(roles)
    .where(eq(roles.id, roleId))
    .limit(1);
  if (!role) return null;
  const assignable = await getSelfAssignableRoles();
  return assignable.some((r) => r.id === roleId) ? null : role.name;
}
