import {
  FileSpreadsheet,
  Building2,
  Camera,
  Contact,
  FileCheck2,
  FolderKanban,
  History,
  Home,
  Presentation,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { AppRole } from "@/lib/roles";

/** Shell-wide constants. Rename the tool here — nowhere else. */
export const SHELL_CONFIG = {
  toolName: "Construction Newsletters",
} as const;

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /**
   * Who sees it in the menu (everyone when absent). The server still enforces
   * the role on the page and in its actions — this only trims the menu.
   */
  roles?: readonly AppRole[];
};

// Adding a page = one entry here + one route folder under src/app/(app)/.
// Desktop sidebar and mobile bottom bar both render from this single list.
export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Home", icon: Home, roles: ["admin", "client_relations", "member"] },
  {
    href: "/units",
    label: "Units",
    icon: Building2,
    roles: ["admin", "client_relations", "member"],
  },
  { href: "/photos", label: "Photos", icon: Camera, roles: ["admin", "client_relations"] },
  {
    href: "/converted",
    label: "Converted",
    icon: FileCheck2,
    roles: ["admin", "client_relations"],
  },
  {
    href: "/clients",
    label: "Clients",
    icon: Contact,
    roles: ["admin", "client_relations", "member"],
  },
  {
    href: "/cycles",
    label: "Past cycles",
    icon: History,
    roles: ["admin", "client_relations", "member"],
  },
  { href: "/templates", label: "Templates", icon: Presentation },
  { href: "/projects", label: "Projects", icon: FolderKanban, roles: ["admin"] },
  { href: "/import", label: "Import", icon: FileSpreadsheet, roles: ["admin"] },
  { href: "/admin/users", label: "Users", icon: Users, roles: ["admin"] },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function navItemsFor(role: AppRole): NavItem[] {
  return NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(role));
}
