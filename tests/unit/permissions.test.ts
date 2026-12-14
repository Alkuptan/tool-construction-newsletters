// The role matrix (docs/SPEC.md "Users & roles"), one yes and one no per
// cell that matters. The same helpers decide what the screens show and what
// the server actions allow; RLS mirrors them (tests/rls/role-matrix.test.ts).
import { describe, expect, it } from "vitest";
import { canManageProjects } from "@/features/projects/permissions";
import { canWriteTemplates } from "@/features/templates/permissions";
import { canManageCycles, canSeeCycleData, canSeeStorage } from "@/features/cycles/permissions";
import { canManageToolSettings } from "@/features/settings/permissions";
import { navItemsFor } from "@/components/shell/nav-config";
import type { AppRole } from "@/lib/roles";

const as = (role: AppRole, is_active = true) => ({ role, is_active });
const admin = as("admin");
const designer = as("designer");
const relations = as("client_relations");
const viewer = as("member");

describe("templates: admin and designer upload; others only look", () => {
  it("designer CAN upload a template version", () =>
    expect(canWriteTemplates(designer)).toBe(true));
  it("admin CAN", () => expect(canWriteTemplates(admin)).toBe(true));
  it("client relations CANNOT", () => expect(canWriteTemplates(relations)).toBe(false));
  it("viewer CANNOT", () => expect(canWriteTemplates(viewer)).toBe(false));
  it("a deactivated designer CANNOT", () =>
    expect(canWriteTemplates(as("designer", false))).toBe(false));
});

describe("import and cycles: admin only", () => {
  it("admin CAN import the Excel", () => expect(canManageCycles(admin)).toBe(true));
  it("designer CANNOT", () => expect(canManageCycles(designer)).toBe(false));
  it("client relations CANNOT", () => expect(canManageCycles(relations)).toBe(false));
  it("viewer CANNOT", () => expect(canManageCycles(viewer)).toBe(false));
});

describe("unit data: everyone except the designer sees it", () => {
  it("admin, client relations and viewer CAN see units", () => {
    expect(canSeeCycleData(admin)).toBe(true);
    expect(canSeeCycleData(relations)).toBe(true);
    expect(canSeeCycleData(viewer)).toBe(true);
  });
  it("designer CANNOT see units", () => expect(canSeeCycleData(designer)).toBe(false));
});

describe("projects and settings: admin only", () => {
  it("admin CAN edit projects and settings", () => {
    expect(canManageProjects(admin)).toBe(true);
    expect(canManageToolSettings(admin)).toBe(true);
    expect(canSeeStorage(admin)).toBe(true);
  });
  it.each([designer, relations, viewer])("%o CANNOT", (user) => {
    expect(canManageProjects(user)).toBe(false);
    expect(canManageToolSettings(user)).toBe(false);
    expect(canSeeStorage(user)).toBe(false);
  });
});

describe("menu", () => {
  const labels = (role: AppRole) => navItemsFor(role).map((i) => i.label);
  it("admin sees every screen", () =>
    expect(labels("admin")).toEqual([
      "Home",
      "Templates",
      "Projects",
      "Import",
      "Users",
      "Settings",
    ]));
  it("designer sees Templates, not Home or Import", () =>
    expect(labels("designer")).toEqual(["Templates", "Settings"]));
  it("client relations and viewer see Home and Templates, no admin screens", () => {
    expect(labels("client_relations")).toEqual(["Home", "Templates", "Settings"]);
    expect(labels("member")).toEqual(["Home", "Templates", "Settings"]);
  });
});
