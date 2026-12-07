<script setup lang="ts">
import type { LocationReview } from "#shared/types/locations";
import AppEmptyState from "~/components/common/AppEmptyState.vue";

defineProps<{
  reviews?: LocationReview[];
  isSignedIn: boolean;
  isSubmittingReview: boolean;
  reviewMessage: string;
  reviewError: string;
}>();
defineEmits<{ submit: [] }>();
const reviewForm = defineModel<{ rating: number; text: string }>({
  required: true,
});

function getReviewName(review: LocationReview) {
  return review.reviewer ?? review.reviewerName ?? "PawPaths user";
}

function getReviewDate(review: LocationReview) {
  if (review.dateText) return review.dateText;
  if (typeof review.date === "string") return review.date.slice(0, 10);

  return "";
}
</script>

<template>
  <div class="flex flex-col gap-5 pt-4">
    <form
      v-if="isSignedIn"
      class="flex flex-col gap-3 rounded-md border border-slate-200 bg-white p-4"
      @submit.prevent="$emit('submit')"
    >
      <div class="grid gap-3 sm:grid-cols-[8rem_1fr]">
        <UFormField label="Rating">
          <UInput
            v-model.number="reviewForm.rating"
            max="5"
            min="1"
            type="number"
          />
        </UFormField>
        <UFormField label="Review">
          <UTextarea
            v-model="reviewForm.text"
            autoresize
            class="w-full"
            required
          />
        </UFormField>
      </div>
      <UAlert
        v-if="reviewError"
        :title="reviewError"
        color="error"
        icon="i-lucide-circle-alert"
        variant="soft"
      />
      <UAlert
        v-if="reviewMessage"
        :title="reviewMessage"
        color="success"
        icon="i-lucide-circle-check"
        variant="soft"
      />
      <div>
        <UButton
          :loading="isSubmittingReview"
          icon="i-lucide-star"
          label="Add review"
          type="submit"
        />
      </div>
    </form>

    <UAlert
      v-else
      color="warning"
      icon="i-lucide-lock"
      title="Sign in to add a review."
      variant="soft"
    />

    <AppEmptyState v-if="!reviews?.length" title="No reviews yet" />
    <div class="flex flex-col gap-3">
      <article
        v-for="(review, index) in reviews"
        :key="`${getReviewName(review)}-${index}`"
        class="rounded-md border border-slate-200 bg-white p-4"
      >
        <div class="flex flex-wrap items-center gap-2">
          <p class="font-semibold text-slate-950">
            {{ getReviewName(review) }}
          </p>
          <UBadge v-if="review.rating" color="neutral" variant="soft">
            {{ review.rating }}/5
          </UBadge>
          <span class="text-xs text-slate-500">
            {{ getReviewDate(review) }}
          </span>
        </div>
        <p class="mt-2 text-sm leading-6 whitespace-pre-line text-slate-700">
          {{ review.text }}
        </p>
      </article>
    </div>
  </div>
</template>
