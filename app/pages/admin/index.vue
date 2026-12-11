<script lang="ts" setup>
const { isAdmin, isMaintainer, isSignedIn } = useAuth();

await navigateTo(
  !isSignedIn.value
    ? "/profile"
    : isAdmin.value
      ? "/admin/users"
      : isMaintainer.value
        ? "/admin/submissions"
        : "/profile",
  { replace: true },
);
</script>

<template>
  <div />
</template>
