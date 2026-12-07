<script setup lang="ts">
import { getAdministrationLinks } from "~/navigation/items";
import AppAuthForm from "~/components/auth/AppAuthForm.vue";
import AppProfileForm from "~/components/auth/AppProfileForm.vue";
import AppPageHeader from "~/components/common/AppPageHeader.vue";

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
  <div class="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 py-6 sm:px-6">
    <AppPageHeader
      eyebrow="Account"
      :title="isSignedIn ? 'Profile' : 'Sign in to PawPaths'"
      :description="user?.email"
    />
    <template v-if="isSignedIn">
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
    <AppAuthForm v-else />
  </div>
</template>
