<script setup lang="ts">
import AppAuthForm from "~/components/auth/AppAuthForm.vue";
import AppProfileForm from "~/components/auth/AppProfileForm.vue";
import AppPageHeader from "~/components/common/AppPageHeader.vue";

definePageMeta({ layout: "explore" });
const { isSignedIn, user, logout } = useAuth();
</script>

<template>
  <div class="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 py-6 sm:px-6">
    <AppPageHeader
      eyebrow="Account"
      :title="isSignedIn ? 'Profile' : 'Sign in to PawPaths'"
      :description="user?.email"
    />
    <template v-if="isSignedIn">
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
