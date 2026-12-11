export default defineNuxtRouteMiddleware(() => {
  if (!useAuth().isSignedIn.value)
    return navigateTo("/profile", { replace: true });
});
