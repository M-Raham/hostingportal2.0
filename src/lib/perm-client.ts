// lib/perm-client.ts

const norm = (x: string) => (x || "").trim().toLowerCase();
const snake = (x: string) =>
  norm(x).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/_{2,}/g, "_");
const canonResource = (r: string) => snake(r);
const key = (resource: string, action: string) =>
  `${canonResource(resource)}_${norm(action)}`;

/** True if user has ANY of view/create/update/delete for a resource */
export function canSeeTabAny(perms: string[], resource: string): boolean {
  const R = canonResource(resource);
  return ["view", "create", "update", "delete"].some((a) => perms.includes(key(R, a)));
}

/** Fine-grained checks */
export function can(perms: string[], resource: string, action: string): boolean {
  return perms.includes(key(resource, action));
}
export function canView(perms: string[], resource: string) {
  return perms.includes(key(resource, "view"));
}
export function canCreate(perms: string[], resource: string) {
  return perms.includes(key(resource, "create"));
}
export function canUpdate(perms: string[], resource: string) {
  return perms.includes(key(resource, "update"));
}
export function canDelete(perms: string[], resource: string) {
  return perms.includes(key(resource, "delete"));
}

/** Optional: any of specific actions */
export function canAnyOf(
  perms: string[],
  resource: string,
  actions: Array<"view" | "create" | "update" | "delete" | string>
): boolean {
  const R = canonResource(resource);
  return actions.some((a) => perms.includes(key(R, a)));
}
