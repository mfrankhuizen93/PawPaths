import type { LocationHazardStates } from "../utils/location-hazards";
export type LocationResult = {
  locations: LocationListItem[];
  total: number;
};

export type LocationPhoto = {
  id?: string | null;
  url: string;
  alt?: string | null;
  width?: number | null;
  height?: number | null;
  capturedAt?: string | null;
  uploadedAt?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  sourceName?: string | null;
};

export const locationCoordinateKindOptions = [
  { label: "General location", value: "general" },
  { label: "Entrance", value: "entrance" },
  { label: "Parking", value: "parking" },
  { label: "POI", value: "poi" },
  { label: "Water", value: "water" },
  { label: "Swimming", value: "swimming" },
  { label: "Dog Playground", value: "dog-playground" },
  { label: "Off-Leash Area", value: "off-leash-area" },
  { label: "Bench", value: "bench" },
  { label: "Toilet", value: "toilet" },
  { label: "Café", value: "cafe" },
  { label: "Viewpoint", value: "viewpoint" },
  { label: "Shade", value: "shade" },
  { label: "Waste Bin", value: "waste-bin" },
  { label: "Rest Area", value: "rest-area" },
  { label: "Hazard", value: "hazard" },
  { label: "Livestock", value: "livestock" },
  { label: "Photo Spot", value: "photo-spot" },
  { label: "Other", value: "other" },
] as const;

export type LocationCoordinateKind =
  (typeof locationCoordinateKindOptions)[number]["value"];

export type LocationCoordinatePoint = {
  /** Required and stable within the parent area; migrate legacy records first. */
  id: string;
  kind: LocationCoordinateKind;
  label: string;
  latitude: number;
  longitude: number;
  sourcePhotoId?: string | null;
};

export type LocationAttributeState = "yes" | "no" | "unknown";
export type LocationOffLeashState =
  | "everywhere"
  | "partial"
  | "not-allowed"
  | "unknown";
export type LocationAreaAttributes = {
  offLeash: LocationOffLeashState;
  fenced: LocationAttributeState;
  swimming: LocationAttributeState;
  wheelchairAccessible: LocationAttributeState;
  hazards?: LocationHazardStates;
};

/** An external walking route, not a destination point or an area boundary. */
export type LocationRoute = {
  id: string;
  name: string;
  url: string;
};

export type LocationListItem = {
  id: string;
  slug: string;
  sourceUrl?: string | null;
  name: string;
  city?: string | null;
  province?: string | null;
  country?: string | null;
  /** General discovery position; navigation fallback when no valid entrance or parking point exists. */
  latitude?: number | null;
  longitude?: number | null;
  type: string[];
  characteristics: string[];
  coordinatePoints?: LocationCoordinatePoint[];
  attributes?: LocationAreaAttributes;
  routes?: LocationRoute[];
  warnings: string[];
  reviewCount: number;
  ratingCount: number;
  averageRating?: number | null;
  description?: string | null;
  relatedUrls?: LocationRelatedUrl[];
  reviews?: LocationReview[];
  photos: LocationPhoto[];
  distanceMeters?: number;
};

export type LocationRelatedUrl = {
  label: string;
  url: string;
};

export type LocationReview = {
  reviewer?: string | null;
  reviewerName?: string | null;
  date?: string | null;
  dateText?: string | null;
  rating?: number | null;
  text?: string | null;
};

export type LocationDetail = LocationListItem & {
  province?: string | null;
  description?: string | null;
  relatedUrls?: LocationRelatedUrl[];
  reviews?: LocationReview[];
  sourceUrl?: string | null;
};

export type LocationsResponse = {
  items: LocationListItem[];
  total: number;
  limit: number;
  nextCursor?: string | null;
  metadata: {
    pageNumber: number;
    pageSize: number;
    totalFound: number;
    resultCount: number;
    truncated?: boolean;
  };
};

export type LocationFilters = {
  q?: string;
  offLeash?: LocationOffLeashState[];
  fenced?: LocationAttributeState;
  swimming?: LocationAttributeState;
  wheelchairAccessible?: LocationAttributeState;
  parking?: "yes";
  facility?: string[];
  hazard?: string[];
  hazardState?: string[];
  avoid?: string[];
  lat?: number;
  lng?: number;
  radiusKm?: number;
  minRating?: number;
  type?: string[];
  excludeType?: string[];
  characteristic?: string[];
  excludeCharacteristic?: string[];
};

export type EditableLocationFields = {
  name: string;
  city?: string | null;
  province?: string | null;
  country?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  type: string[];
  characteristics: string[];
  description?: string;
  relatedUrls?: LocationRelatedUrl[];
  photos?: LocationPhoto[];
  coordinatePoints?: LocationCoordinatePoint[];
  attributes?: LocationAreaAttributes;
  routes?: LocationRoute[];
};

export type LocationContributionKind = "new-location" | "location-change";
export type LocationContributionStatus = "pending" | "approved" | "rejected";

export type LocationContribution = {
  id?: string;
  kind: LocationContributionKind;
  status: LocationContributionStatus;
  locationId?: string | null;
  locationSlug?: string | null;
  locationName?: string | null;
  payload: EditableLocationFields;
  /** Original proposal, retained when moderators edit the working payload. */
  submittedPayload?: EditableLocationFields;
  /** Published editable values at submission; absent for legacy contributions. */
  basePayload?: EditableLocationFields | null;
  submitter: {
    id: string;
    name: string;
    email: string;
  };
  reviewer?: {
    id: string;
    name: string;
    email: string;
  } | null;
  reviewNote?: string | null;
  createdAt: string;
  updatedAt: string;
  reviewedAt?: string | null;
};
