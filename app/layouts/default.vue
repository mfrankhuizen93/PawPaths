<script lang="ts" setup>
const { isSignedIn } = useAuth();
const route = useRoute();
const lastSearch = useState("last-search-path", () => "/search");
watch(
  () => route.fullPath,
  () => {
    if (route.path === "/search") lastSearch.value = route.fullPath;
  },
  { immediate: true },
);
const destinations = computed(() => [
  { label: "Discover", to: "/", icon: "i-lucide-compass" },
  { label: "Search", to: lastSearch.value, icon: "i-lucide-search" },
  ...(isSignedIn.value
    ? [{ label: "My places", to: "/my-places", icon: "i-lucide-bookmark" }]
    : []),
  {
    label: isSignedIn.value ? "Profile" : "Sign in",
    to: "/profile",
    icon: "i-lucide-user",
  },
]);
</script>

<template>
  <UApp
    class="h-dvh overflow-hidden"
    :toaster="{ position: 'top-center', expand: false }"
  >
    <div class="flex h-dvh flex-col">
      <AppLocationSearchBar />
      <UMain class="min-h-0 flex-1 overflow-y-auto">
        <slot />
      </UMain>
      <nav
        aria-label="Primary"
        class="border-default bg-default shrink-0 border-t px-2 pb-[env(safe-area-inset-bottom)]"
      >
        <div class="mx-auto grid max-w-lg auto-cols-fr grid-flow-col py-1">
          <NuxtLink
            v-for="item in destinations"
            :key="item.to"
            :to="item.to"
            exact-active-class="text-primary bg-accented"
            class="flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg text-xs font-semibold"
          >
            <UIcon :name="item.icon" class="size-5" />{{ item.label }}
          </NuxtLink>
        </div>
      </nav>
    </div>
  </UApp>
</template>
