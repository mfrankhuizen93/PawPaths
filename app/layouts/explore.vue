<script lang="ts" setup>
import AppAuthDrawer from "~/components/auth/AppAuthDrawer.vue";
const authDrawer = useAuthDrawer();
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
  { label: "My places", to: "/my-places", icon: "i-lucide-bookmark" },
]);
</script>

<template>
  <UApp
    class="h-dvh overflow-hidden"
    :toaster="{ position: 'top-center', expand: false }"
  >
    <div class="flex h-dvh flex-col">
      <UMain class="min-h-0 flex-1 overflow-y-auto">
        <slot />
      </UMain>
      <nav
        aria-label="Primary"
        class="border-default bg-default shrink-0 border-t px-2 pb-[env(safe-area-inset-bottom)]"
      >
        <div class="mx-auto grid max-w-lg grid-cols-4 py-1">
          <NuxtLink
            v-for="item in destinations"
            :key="item.to"
            :to="item.to"
            exact-active-class="text-primary bg-accented"
            class="flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg text-xs font-semibold"
          >
            <UIcon :name="item.icon" class="size-5" />{{ item.label }}
          </NuxtLink>
          <button
            type="button"
            class="flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg text-xs font-semibold"
            @click="authDrawer.show('profile')"
          >
            <UIcon name="i-lucide-user" class="size-5" />Profile
          </button>
        </div>
      </nav>
    </div>
    <AppAuthDrawer />
  </UApp>
</template>
