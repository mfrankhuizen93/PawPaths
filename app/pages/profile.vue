<script setup lang="ts">
import { getAdministrationLinks } from "~/navigation/items";
import AppAuthForm from "~/components/auth/AppAuthForm.vue";
import AppProfileForm from "~/components/auth/AppProfileForm.vue";

definePageMeta({ title: "Profile" });

const { isSignedIn, isMaintainer, isAdmin, user, logout } = useAuth();
const { count, refresh } = usePendingContributions();
const administration = computed(() =>
  getAdministrationLinks(isMaintainer.value, isAdmin.value, count.value),
);
watch(
  isMaintainer,
  (allowed) => {
    if (allowed && count.value === null && import.meta.client) void refresh();
  },
  { immediate: true },
);
</script>

<template>
  <div
    class="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 pt-2 pb-6 sm:px-6"
  >
    <template v-if="isSignedIn">
      <div>
        <h2 class="text-highlighted text-lg font-semibold">Account</h2>
        <p class="text-muted text-sm">{{ user?.email }}</p>
      </div>
      <nav
        v-if="administration.length"
        aria-label="Administration"
        class="flex flex-wrap gap-2"
      >
        <UButton
          v-for="item in administration"
          :key="item.to"
          :to="item.to"
          :icon="item.icon"
          variant="soft"
        >
          {{ item.label }}
          <UBadge
            v-if="'chip' in item && item.chip"
            :label="String(item.chip)"
          />
        </UButton>
      </nav>
      <AppProfileForm />
      <UButton
        class="self-start"
        color="neutral"
        icon="i-lucide-log-out"
        label="Sign out"
        variant="ghost"
        @click="logout()"
      />
    </template>
    <section v-else aria-labelledby="profile-sign-in" class="grid gap-3">
      <h2 id="profile-sign-in" class="text-highlighted text-lg font-semibold">
        Sign in to PawPaths
      </h2>
      <AppAuthForm />
    </section>
  </div>
</template>
