// prisma/seed.ts
import { PrismaClient, Prisma, UserTypeEnum } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const dec = (v: number | string) => new Prisma.Decimal(v);

async function main() {
  /* ---------------------------------------------------------
   * 0) Lookups
   * --------------------------------------------------------- */
  // PayrollStatus
  for (const s of [
    { slug: "pending", label: "Pending", sortOrder: 0 },
    { slug: "processing", label: "Processing", sortOrder: 1 },
    { slug: "paid", label: "Paid", sortOrder: 2 },
  ]) {
    await prisma.payrollStatus.upsert({
      where: { slug: s.slug },
      update: { label: s.label, sortOrder: s.sortOrder },
      create: s,
    });
  }

  // ── Compatibility: convert any legacy UPPERCASE payroll slugs to lowercase
  for (const old of ["PENDING", "PROCESSING", "PAID"]) {
    const lower = old.toLowerCase();
    await prisma.payrollStatus
      .update({ where: { slug: old }, data: { slug: lower } })
      .catch(() => {});
  }

  // ResponseType (lowercase slugs expected by API)
  for (const r of [
    { slug: "text", label: "Text" },
    { slug: "option", label: "Option" },
    { slug: "multi_color", label: "Multi Color" },
  ]) {
    await prisma.responseType.upsert({
      where: { slug: r.slug },
      update: { label: r.label },
      create: r,
    });
  }
  // ── Compatibility: convert legacy uppercase to lowercase
  for (const old of ["TEXT", "OPTION", "MULTI_COLOR"]) {
    const map: Record<string, string> = {
      TEXT: "text",
      OPTION: "option",
      MULTI_COLOR: "multi_color",
    };
    await prisma.responseType
      .update({ where: { slug: old }, data: { slug: map[old] } })
      .catch(() => {});
  }

  // OptionType (lowercase slugs expected by API)
  for (const o of [
    { slug: "text", label: "Text" },
    { slug: "url", label: "URL" },
  ]) {
    await prisma.optionType.upsert({
      where: { slug: o.slug },
      update: { label: o.label },
      create: o,
    });
  }
  // ── Compatibility: convert legacy uppercase to lowercase
  for (const old of ["TEXT", "URL"]) {
    const map: Record<string, string> = { TEXT: "text", URL: "url" };
    await prisma.optionType
      .update({ where: { slug: old }, data: { slug: map[old] } })
      .catch(() => {});
  }

  // Proficiencies
  for (const p of [
    { name: "Beginner", level: 1 },
    { name: "Intermediate", level: 2 },
    { name: "Proficient", level: 3 },
    { name: "Advanced", level: 4 },
    { name: "Expert", level: 5 },
  ]) {
    await prisma.proficiency.upsert({
      where: { name: p.name },
      update: { level: p.level },
      create: p,
    });
  }

  /* ---------------------------------------------------------
   * 1) Global RBAC
   * --------------------------------------------------------- */
  const adminRole = await prisma.role.upsert({
    where: { name: "ADMIN" },
    update: {},
    create: { name: "ADMIN" },
  });
  await prisma.role.upsert({
    where: { name: "EMPLOYEE" },
    update: {},
    create: { name: "EMPLOYEE" },
  });

  // Base catalog (singular "form" keys preferred)
  const BASE_PERMS: { resource: string; action: string }[] = [
    { resource: "roles", action: "view" },
    { resource: "roles", action: "create" },
    { resource: "roles", action: "update" },
    { resource: "roles", action: "delete" },
    { resource: "permissions", action: "view" },

    { resource: "users", action: "view" },
    { resource: "users", action: "create" },
    { resource: "users", action: "update" },
    { resource: "users", action: "delete" },

    { resource: "employees", action: "view" },
    { resource: "employees", action: "create" },
    { resource: "employees", action: "update" },
    { resource: "employees", action: "delete" },

    { resource: "clients", action: "view" },
    { resource: "clients", action: "create" },
    { resource: "clients", action: "update" },
    { resource: "clients", action: "delete" },

    { resource: "organizations", action: "view" },
    { resource: "organizations", action: "create" },
    { resource: "organizations", action: "update" },
    { resource: "organizations", action: "delete" },
    { resource: "organizations", action: "suspend" },

   
    { resource: "forms", action: "view" },
    { resource: "forms", action: "create" },
    { resource: "forms", action: "update" },
    { resource: "forms", action: "delete" },

    { resource: "form_responses", action: "view" },
    { resource: "form_responses", action: "create" },
    { resource: "form_responses", action: "update" },
    { resource: "form_responses", action: "delete" },

    { resource: "packages", action: "view" },
    { resource: "packages", action: "create" },
    { resource: "packages", action: "update" },
    { resource: "packages", action: "delete" },

    { resource: "package_statuses", action: "view" },
    { resource: "package_statuses", action: "create" },
    { resource: "package_statuses", action: "update" },
    { resource: "package_statuses", action: "delete" },

    { resource: "categories", action: "view" },
    { resource: "categories", action: "create" },
    { resource: "categories", action: "update" },
    { resource: "categories", action: "delete" },

    { resource: "addons", action: "view" },
    { resource: "addons", action: "create" },
    { resource: "addons", action: "update" },
    { resource: "addons", action: "delete" },

    { resource: "tasks", action: "view" },
    { resource: "tasks", action: "create" },
    { resource: "tasks", action: "update" },
    { resource: "tasks", action: "delete" },

    { resource: "teams", action: "view" },
    { resource: "teams", action: "create" },
    { resource: "teams", action: "update" },
    { resource: "teams", action: "delete" },
    { resource: "team_members", action: "assign" },
    { resource: "team_members", action: "request" },
    { resource: "teamlead", action: "assign" },

    { resource: "user_salary", action: "view" },
    { resource: "user_salary", action: "edit" },
    { resource: "user_info", action: "view" },
    { resource: "user_info", action: "edit" },

    { resource: "ranks", action: "view" },
    { resource: "ranks", action: "create" },
    { resource: "ranks", action: "update" },
    { resource: "ranks", action: "delete" },

    { resource: "skills", action: "view" },
    { resource: "skills", action: "create" },
    { resource: "skills", action: "update" },
    { resource: "skills", action: "delete" },

    { resource: "proficiencies", action: "view" },
    { resource: "proficiencies", action: "create" },
    { resource: "proficiencies", action: "update" },
    { resource: "proficiencies", action: "delete" },
  ];

  // Also add plural "forms" to support older tokens/guards
  const EXTRA_FORM_PERMS = ["view", "create", "update", "delete"].map((a) => ({
    resource: "forms",
    action: a,
  }));

  const PERMISSION_CATALOG = [...BASE_PERMS, ...EXTRA_FORM_PERMS];

  async function ensureRolePerm(roleId: number, resource: string, action: string) {
    await prisma.permission.upsert({
      where: { roleId_resource_action: { roleId, resource, action } },
      update: {},
      create: { roleId, resource, action },
    });
  }
  for (const p of PERMISSION_CATALOG) {
    await ensureRolePerm(adminRole.id, p.resource, p.action);
  }

  /* ---------------------------------------------------------
   * 2) Admin user (+ Employee record)
   * --------------------------------------------------------- */
  const adminEmail = "admin@gmail.com";
  const password = "admin123";
  const hashed = await bcrypt.hash(password, 10);

  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail.toLowerCase() },
    update: {
      name: "Raham",
      phone: "03360123456",
      type: UserTypeEnum.ADMIN,
      password: hashed,
      isActive: true,
    },
    create: {
      name: "Raham",
      email: adminEmail.toLowerCase(),
      phone: "03360123456",
      password: hashed,
      type: UserTypeEnum.ADMIN,
      isActive: true,
    },
  });

  const existingEmployee = await prisma.employee.findUnique({
    where: { userId: adminUser.id },
  });
  if (!existingEmployee) {
    await prisma.employee.create({
      data: { userId: adminUser.id, roleId: adminRole.id },
    });
  } else if (existingEmployee.roleId !== adminRole.id) {
    await prisma.employee.update({
      where: { userId: adminUser.id },
      data: { roleId: adminRole.id },
    });
  }

  /* ---------------------------------------------------------
   * 3) Payroll Types
   * --------------------------------------------------------- */
  for (const pt of [
    { type: "Monthly", description: "Base monthly salary" },
    { type: "Bonus", description: "Performance or annual bonus" },
    { type: "Overtime", description: "Overtime payment" },
  ]) {
    await prisma.payrollType.upsert({
      where: { type: pt.type },
      update: { description: pt.description ?? undefined },
      create: pt,
    });
  }

  /* ---------------------------------------------------------
   * 4) Skills & Ranks
   * --------------------------------------------------------- */
  for (const s of ["React", "Next.js", "Node.js", "UI/UX Design", "SEO"]) {
    await prisma.skill.upsert({
      where: { name: s },
      update: {},
      create: { name: s },
    });
  }
  for (let level = 39; level <= 100; level++) {
    const name = `Rank ${level}`;
    await prisma.rank.upsert({
      where: { name },
      update: { level },
      create: { name, level },
    });
  }

  /* ---------------------------------------------------------
   * 5) Package Statuses / Categories / Packages / Add-ons
   * --------------------------------------------------------- */
  // Lowercase slugs to match API normalization
  for (const s of [
    { slug: "not_started", label: "Not Started", sortOrder: 0, isActive: true },
    { slug: "in_progress", label: "In Progress", sortOrder: 1, isActive: true },
    { slug: "in_review", label: "In Review", sortOrder: 2, isActive: true },
    { slug: "completed", label: "Completed", sortOrder: 3, isActive: true },
    { slug: "refunded", label: "Refunded", sortOrder: 99, isActive: true },
  ]) {
    await prisma.packageStatus.upsert({
      where: { slug: s.slug },
      update: { label: s.label, sortOrder: s.sortOrder, isActive: s.isActive },
      create: s,
    });
  }
  // ── Compatibility: convert legacy uppercase to lowercase
  for (const old of ["NOT_STARTED", "IN_PROGRESS", "IN_REVIEW", "COMPLETED", "REFUNDED"]) {
    const lower = old.toLowerCase();
    await prisma.packageStatus
      .update({ where: { slug: old }, data: { slug: lower } })
      .catch(() => {});
  }

  const packagesToSeed = [
    {
      name: "Landing Pages",
      packages: [
        { name: "Sales Page", expectedAmount: dec(250) },
        { name: "Portfolio Page", expectedAmount: dec(500) },
      ],
    },
    {
      name: "Business Websites",
      packages: [
        { name: "Simple Business Website", expectedAmount: dec(800) },
        { name: "Premium Website", expectedAmount: dec(1500) },
      ],
    },
    {
      name: "E-Commerce Packages",
      packages: [
        { name: "Starter Store", expectedAmount: dec(400) },
        { name: "Promo Funnel Page", expectedAmount: dec(650) },
        { name: "Full E-Commerce Store", expectedAmount: dec(1200) },
      ],
    },
    {
      name: "Hosting Services Plans",
      packages: [
        { name: "Simple Website Hosting", expectedAmount: dec(120) },
        { name: "Web App Hosting", expectedAmount: dec(500) },
      ],
    },
    {
      name: "Management Plans",
      packages: [
        { name: "Basic Plan", expectedAmount: dec(250) },
        { name: "Business Starter", expectedAmount: dec(500) },
        { name: "Pro Growth Plan", expectedAmount: dec(1000) },
      ],
    },
  ];

  for (const category of packagesToSeed) {
    const cat = await prisma.packageCategory.upsert({
      where: { name: category.name },
      update: {},
      create: { name: category.name },
    });

    for (const pkg of category.packages) {
      const found = await prisma.package.findFirst({
        where: { name: pkg.name, categoryId: cat.id },
      });
      if (found) {
        await prisma.package.update({
          where: { id: found.id },
          data: { expectedAmount: pkg.expectedAmount },
        });
      } else {
        await prisma.package.create({
          data: {
            name: pkg.name,
            expectedAmount: pkg.expectedAmount,
            categoryId: cat.id,
          },
        });
      }
    }
  }

  for (const addon of [
    { name: "Marketing Funnel Setup", price: dec(300) },
    { name: "SEO Optimization Package", price: dec(200) },
    { name: "Email Automation", price: dec(150) },
    { name: "Google Tracking Setup", price: dec(100) },
  ]) {
    await prisma.addOn.upsert({
      where: { name: addon.name },
      update: { price: addon.price },
      create: addon,
    });
  }

  /* =========================================================
   * 6) ORGANIZATION RBAC (templates + per-org materialization)
   * ========================================================= */
  const ORG_PERMISSION_CATALOG: { resource: string; action: string }[] = [
    { resource: "org.members", action: "view" },
    { resource: "org.members", action: "invite" },
    { resource: "org.members", action: "remove" },
    { resource: "org.members", action: "update" },

    { resource: "org.roles", action: "view" },
    { resource: "org.roles", action: "create" },
    { resource: "org.roles", action: "update" },
    { resource: "org.roles", action: "delete" },
    { resource: "org.permissions", action: "view" },

    { resource: "org.packages", action: "view" },
    { resource: "org.packages", action: "assign" },
    { resource: "org.packages", action: "update" },
    { resource: "org.addons", action: "view" },
    { resource: "org.addons", action: "assign" },
    { resource: "org.addons", action: "update" },

    { resource: "org.forms", action: "view" },
    { resource: "org.forms", action: "assign" },
    { resource: "org.forms", action: "update" },
    { resource: "org.answers", action: "view" },
    { resource: "org.answers", action: "create" },
    { resource: "org.answers", action: "update" },
    { resource: "org.answers", action: "delete" },

    { resource: "org.settings", action: "view" },
    { resource: "org.settings", action: "update" },
  ];

  const ORG_ROLE_TEMPLATES = [
    {
      slug: "owner",
      label: "Owner",
      description: "Full access to all organization features and settings",
      isSystemRole: true,
      allow: ORG_PERMISSION_CATALOG,
    },
    {
      slug: "admin",
      label: "Admin",
      description: "Administrative access with limited role management",
      isSystemRole: true,
      allow: ORG_PERMISSION_CATALOG.filter(
        (p) => !(p.resource === "org.roles" && (p.action === "create" || p.action === "delete"))
      ),
    },
    {
      slug: "manager",
      label: "Manager",
      description: "Can manage packages, forms, and members",
      isSystemRole: true,
      allow: ORG_PERMISSION_CATALOG.filter(
        (p) =>
          !p.resource.startsWith("org.roles") &&
          !(p.resource === "org.settings" && p.action === "update")
      ),
    },
    {
      slug: "member",
      label: "Member",
      description: "Can view and create content within the organization",
      isSystemRole: false,
      allow: ORG_PERMISSION_CATALOG.filter(
        (p) =>
          (p.resource === "org.packages" && p.action === "view") ||
          (p.resource === "org.addons" && p.action === "view") ||
          (p.resource === "org.forms" && p.action === "view") ||
          (p.resource === "org.answers" && (p.action === "view" || p.action === "create"))
      ),
    },
    {
      slug: "viewer",
      label: "Viewer",
      description: "Read-only access to organization content",
      isSystemRole: false,
      allow: ORG_PERMISSION_CATALOG.filter(
        (p) =>
          ["org.packages", "org.addons", "org.forms", "org.answers", "org.members"].includes(
            p.resource
          ) && p.action === "view"
      ),
    },
  ];

  async function ensureOrgRoleTemplate(
    slug: string,
    label: string,
    description: string,
    isSystemRole: boolean
  ) {
    let role = await prisma.organizationRole.findFirst({
      where: { organizationId: null, slug },
    });
    if (!role) {
      role = await prisma.organizationRole.create({
        data: { organizationId: null, slug, label, isSystemRole },
      });
    } else if (role.label !== label || role.isSystemRole !== isSystemRole) {
      role = await prisma.organizationRole.update({
        where: { id: role.id },
        data: { label, isSystemRole },
      });
    }
    return role;
  }

  async function ensureOrgPerm(roleId: number, resource: string, action: string) {
    await prisma.organizationRolePermission.upsert({
      where: { roleId_resource_action: { roleId, resource, action } },
      update: {},
      create: { roleId, resource, action },
    });
  }

  for (const tpl of ORG_ROLE_TEMPLATES) {
    const role = await ensureOrgRoleTemplate(tpl.slug, tpl.label, tpl.description, tpl.isSystemRole);
    for (const perm of tpl.allow) {
      await ensureOrgPerm(role.id, perm.resource, perm.action);
    }
  }

  /* ---------------------------------------------------------
   * 7) Sample Client + Organization
   * --------------------------------------------------------- */
  const clientEmail = "client@example.com";
  const clientPassword = "client123";
  const clientHashed = await bcrypt.hash(clientPassword, 10);

  const clientUser = await prisma.user.upsert({
    where: { email: clientEmail.toLowerCase() },
    update: {
      name: "John Doe",
      phone: "03001234567",
      type: UserTypeEnum.CLIENT,
      password: clientHashed,
      isActive: true,
    },
    create: {
      name: "John Doe",
      email: clientEmail.toLowerCase(),
      phone: "03001234567",
      password: clientHashed,
      type: UserTypeEnum.CLIENT,
      isActive: true,
    },
  });

  const clientRecord = await prisma.client.upsert({
    where: { userId: clientUser.id },
    update: {},
    create: {
      userId: clientUser.id,
    },
  });

  const clientOrg = await prisma.organization.upsert({
    where: { slug: "johns-company" },
    update: {
      name: "John's Company",
      welcomeMsg: true,
      clientId: clientRecord.id,
      isActive: true,
    },
    create: {
      slug: "johns-company",
      name: "John's Company",
      welcomeMsg: true,
      clientId: clientRecord.id,
      isActive: true,
    },
  });

  async function materializeOrgRoleFromTemplate(
    orgId: number,
    slug: string,
    label: string,
    description: string,
    isSystemRole: boolean
  ) {
    const orgRole = await prisma.organizationRole.upsert({
      where: { organizationId_slug: { organizationId: orgId, slug } },
      update: { label, isSystemRole },
      create: { organizationId: orgId, slug, label, isSystemRole },
    });

    const tpl = await prisma.organizationRole.findFirst({
      where: { organizationId: null, slug },
      include: { permissions: true },
    });

    if (tpl) {
      for (const perm of tpl.permissions) {
        await ensureOrgPerm(orgRole.id, perm.resource, perm.action);
      }
    }
    return orgRole;
  }

  const clientOwnerRole = await materializeOrgRoleFromTemplate(
    clientOrg.id,
    "owner",
    "Owner",
    "Full access to all organization features and settings",
    true
  );
  await materializeOrgRoleFromTemplate(
    clientOrg.id,
    "admin",
    "Admin",
    "Administrative access with limited role management",
    true
  );
  await materializeOrgRoleFromTemplate(
    clientOrg.id,
    "manager",
    "Manager",
    "Can manage packages, forms, and members",
    true
  );
  await materializeOrgRoleFromTemplate(
    clientOrg.id,
    "member",
    "Member",
    "Can view and create content within the organization",
    false
  );
  await materializeOrgRoleFromTemplate(
    clientOrg.id,
    "viewer",
    "Viewer",
    "Read-only access to organization content",
    false
  );

  await prisma.organizationMember.upsert({
    where: {
      organizationId_userId: { organizationId: clientOrg.id, userId: clientUser.id },
    },
    update: { roleId: clientOwnerRole.id, isOwner: true, acceptedAt: new Date(), invitedBy: adminUser.id },
    create: {
      organizationId: clientOrg.id,
      userId: clientUser.id,
      roleId: clientOwnerRole.id,
      isOwner: true,
      invitedAt: new Date(),
      acceptedAt: new Date(),
      invitedBy: adminUser.id,
    },
  });

  /* ---------------------------------------------------------
   * 8) Admin's Organization (legacy "acme")
   * --------------------------------------------------------- */
  const adminClient = await prisma.client.upsert({
    where: { userId: adminUser.id },
    update: {},
    create: {
      userId: adminUser.id,
    },
  });

  const adminOrg = await prisma.organization.upsert({
    where: { slug: "acme" },
    update: {
      name: "Acme Co.",
      welcomeMsg: true,
      clientId: adminClient.id,
      isActive: true,
    },
    create: {
      slug: "acme",
      name: "Acme Co.",
      welcomeMsg: true,
      clientId: adminClient.id,
      isActive: true,
    },
  });

  const adminOwnerRole = await materializeOrgRoleFromTemplate(
    adminOrg.id,
    "owner",
    "Owner",
    "Full access to all organization features and settings",
    true
  );
  await materializeOrgRoleFromTemplate(
    adminOrg.id,
    "admin",
    "Admin",
    "Administrative access with limited role management",
    true
  );
  await materializeOrgRoleFromTemplate(
    adminOrg.id,
    "manager",
    "Manager",
    "Can manage packages, forms, and members",
    true
  );
  await materializeOrgRoleFromTemplate(
    adminOrg.id,
    "member",
    "Member",
    "Can view and create content within the organization",
    false
  );
  await materializeOrgRoleFromTemplate(
    adminOrg.id,
    "viewer",
    "Viewer",
    "Read-only access to organization content",
    false
  );

  await prisma.organizationMember.upsert({
    where: { organizationId_userId: { organizationId: adminOrg.id, userId: adminUser.id } },
    update: { roleId: adminOwnerRole.id, isOwner: true, acceptedAt: new Date() },
    create: {
      organizationId: adminOrg.id,
      userId: adminUser.id,
      roleId: adminOwnerRole.id,
      isOwner: true,
      invitedAt: new Date(),
      acceptedAt: new Date(),
    },
  });

  console.log("Seed complete!");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Admin Login:", adminEmail, "/", password);
  console.log("Admin Organization:", adminOrg.slug);
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Client Login:", clientEmail, "/", clientPassword);
  console.log("Client Organization:", clientOrg.slug);
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });