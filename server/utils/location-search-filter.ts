import {
  isLocationHazardFilter,
  locationHazards,
} from "../../shared/utils/location-hazards";
import type { LocationFilters } from "../../shared/types/locations";

type Clause = Record<string, unknown>;
const attributeLegacy: Record<string, string> = {
  offLeash: "off-leash area",
  fenced: "fenced",
  swimming: "swimming water",
  wheelchairAccessible: "wheelchair accessible",
};
const characteristicAttributes: Record<string, string> = Object.fromEntries(
  Object.entries(attributeLegacy).map(([key, value]) => [value, key]),
);

/** Matches the same explicit-first semantics as normalizeAreaAttributes. */
export function attributeClause(key: string, value: string): Clause {
  const legacy = attributeLegacy[key];
  const states =
    key === "offLeash"
      ? ["everywhere", "partial", "not-allowed", "unknown"]
      : ["yes", "no", "unknown"];
  const legacyPositive = key === "offLeash" ? "partial" : "yes";
  const fallback: Clause[] = [{ [`attributes.${key}`]: { $nin: states } }];
  if (value === legacyPositive) fallback.push({ characteristics: legacy });
  else if (value === "unknown")
    fallback.push({ characteristics: { $ne: legacy } });
  else return { [`attributes.${key}`]: value };
  return { $or: [{ [`attributes.${key}`]: value }, { $and: fallback }] };
}

const avoidanceTags: Record<string, string[]> = {
  horses: ["horse trails", "horses nearby", "horses"],
  "bike-trails": [
    "mountain bike trails",
    "bmx",
    "bmx trails",
    "bmx track",
    "bmx tracks",
  ],
};

function avoidRecordedActivity(key: string): Clause {
  const values = avoidanceTags[key];
  return {
    $nor: [{ characteristics: { $in: values } }, { warnings: { $in: values } }],
  };
}

function hazardStateClause(key: string, value: string): Clause | null {
  const condition = locationHazards.find((hazard) => hazard.key === key);
  if (!condition || !isLocationHazardFilter(value)) return null;
  const field = `attributes.hazards.${condition.key}`;
  const evidence = [
    { characteristics: { $in: condition.tags } },
    { warnings: { $in: condition.tags } },
    ...("pointKind" in condition
      ? [{ "coordinatePoints.kind": condition.pointKind }]
      : []),
  ];
  // An explicit absence is not confirmed while evidence of presence remains.
  if (value === "no") return { [field]: "no", $nor: evidence };
  return {
    $or: [
      { [field]: value },
      {
        $and: [
          { [field]: { $nin: ["yes", "no", "unknown"] } },
          { $or: evidence },
        ],
      },
    ],
  };
}

function anyOffLeash(): Clause {
  return {
    $or: [
      attributeClause("offLeash", "everywhere"),
      attributeClause("offLeash", "partial"),
    ],
  };
}

export function buildLocationSearchFilter(filters: LocationFilters): Clause {
  const clauses: Clause[] = [];
  if (filters.offLeash?.length) {
    clauses.push({
      $or: filters.offLeash.map((value) => attributeClause("offLeash", value)),
    });
  }
  for (const key of ["fenced", "swimming", "wheelchairAccessible"] as const) {
    const value = filters[key];
    if (value) clauses.push(attributeClause(key, value));
  }
  if (filters.type?.length) clauses.push({ type: { $in: filters.type } });
  if (filters.excludeType?.length)
    clauses.push({
      type: { $exists: true, $ne: [], $nin: filters.excludeType },
    });
  for (const value of filters.characteristic ?? []) {
    const attribute = characteristicAttributes[value];
    clauses.push(
      attribute
        ? attribute === "offLeash"
          ? anyOffLeash()
          : attributeClause(attribute, "yes")
        : {
            $or: [
              { characteristics: value },
              ...(value === "food and drink"
                ? [{ "coordinatePoints.kind": "cafe" }]
                : []),
            ],
          },
    );
  }
  for (const key of filters.avoid ?? []) {
    if (Object.hasOwn(avoidanceTags, key))
      clauses.push(avoidRecordedActivity(key));
  }
  for (const value of filters.excludeCharacteristic ?? []) {
    if (value === "horse trails" || value === "mountain bike trails") {
      clauses.push(
        avoidRecordedActivity(
          value === "horse trails" ? "horses" : "bike-trails",
        ),
      );
      continue;
    }
    const attribute = characteristicAttributes[value];
    // Legacy arrays and missing point collections cannot establish a negative.
    clauses.push(
      attribute
        ? attributeClause(
            attribute,
            attribute === "offLeash" ? "not-allowed" : "no",
          )
        : { $expr: { $eq: [1, 0] } },
    );
  }
  if (filters.parking) clauses.push({ "coordinatePoints.kind": "parking" });
  for (const facility of filters.facility ?? [])
    clauses.push({
      $or: [
        { "coordinatePoints.kind": facility },
        ...(facility === "cafe" ? [{ characteristics: "food and drink" }] : []),
      ],
    });
  for (const hazard of filters.hazard ?? [])
    clauses.push({
      $or: [
        { "coordinatePoints.kind": hazard },
        { warnings: hazard },
        { characteristics: hazard },
      ],
    });
  for (const filter of filters.hazardState ?? []) {
    const [key, state] = filter.split(":");
    const clause = hazardStateClause(key ?? "", state ?? "");
    if (clause) clauses.push(clause);
  }
  if (filters.q) {
    const pattern = new RegExp(
      filters.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "i",
    );
    clauses.push({
      $or: ["name", "city", "province", "country", "description"].map(
        (field) => ({ [field]: pattern }),
      ),
    });
  }
  return { status: "published", ...(clauses.length ? { $and: clauses } : {}) };
}
