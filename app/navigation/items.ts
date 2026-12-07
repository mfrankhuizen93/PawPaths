import type { NavigationMenuItem } from "@nuxt/ui/components/NavigationMenu.vue";

export function getAdministrationLinks(
  isMaintainer: boolean,
  isAdmin: boolean,
  pending: number | null,
) {
  if (!isMaintainer) return [];
  return [
    {
      label: "Submissions",
      to: "/admin/submissions",
      icon: "i-lucide-inbox",
      chip: pending || undefined,
    },
    ...(isAdmin
      ? [{ label: "Users", to: "/admin/users", icon: "i-lucide-users" }]
      : []),
  ] satisfies NavigationMenuItem[];
}
