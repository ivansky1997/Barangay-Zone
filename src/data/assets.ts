import { BlurRegion, DemoSample, IncidentCategory } from '../types';

export const IMAGE_ASSETS = {
  parkingBefore: '/src/assets/images/parking_before_1797611812468.jpg',
  parkingAfter: '/src/assets/images/parking_after_1797611812588.jpg',
  sidewalkBefore: '/src/assets/images/sidewalk_before_1797611812662.jpg',
  sidewalkAfter: '/src/assets/images/sidewalk_after_1797611814637.jpg',
  wasteBefore: '/src/assets/images/waste_before_1797611810581.jpg',
  wasteAfter: '/src/assets/images/waste_after_1797611812207.jpg',
} as const;

export const BLUR_REGIONS: Record<keyof typeof IMAGE_ASSETS, BlurRegion[]> = {
  parkingBefore: [
    { x: 31, y: 56, w: 9.5, h: 6.5, label: 'Plate' },
    { x: 54, y: 65.5, w: 6.5, h: 5.5, label: 'Plate' },
    { x: 70.5, y: 63.5, w: 7, h: 5.5, label: 'Plate' },
    { x: 80.5, y: 40.5, w: 6, h: 8, label: 'Face' },
    { x: 87.5, y: 39.5, w: 6, h: 8.5, label: 'Face' },
    { x: 20.5, y: 44.5, w: 7, h: 8.5, label: 'Face' },
  ],
  parkingAfter: [
    { x: 28, y: 46.5, w: 7, h: 8.5, label: 'Face' },
    { x: 51, y: 43.5, w: 6, h: 8, label: 'Face' },
  ],
  sidewalkBefore: [
    { x: 61, y: 39.5, w: 5.5, h: 8, label: 'Face' },
    { x: 67.5, y: 37.5, w: 6.5, h: 8.5, label: 'Face' },
    { x: 87.5, y: 40.5, w: 5.5, h: 7.5, label: 'Face' },
  ],
  sidewalkAfter: [
    { x: 59, y: 47.5, w: 6, h: 8.5, label: 'Face' },
    { x: 66, y: 45.5, w: 6, h: 8.5, label: 'Face' },
  ],
  wasteBefore: [
    { x: 78.5, y: 26.5, w: 5.5, h: 9, label: 'Face' },
    { x: 89, y: 28.5, w: 6, h: 9, label: 'Face' },
    { x: 30, y: 28.5, w: 6, h: 8, label: 'Face' },
  ],
  wasteAfter: [
    { x: 6.5, y: 27.5, w: 5.5, h: 7.5, label: 'Face' },
    { x: 11.5, y: 28.5, w: 5, h: 7.5, label: 'Face' },
  ],
};

export const DEMO_SAMPLES: DemoSample[] = [
  {
    id: 'sample-parking',
    category: 'Illegal Parking',
    label: 'Illegal Parking',
    shortDesc: 'Sedan & motorcycles blocking yellow curb near public market',
    imageUrl: IMAGE_ASSETS.parkingBefore,
    blurRegions: BLUR_REGIONS.parkingBefore,
    afterImageUrl: IMAGE_ASSETS.parkingAfter,
    afterBlurRegions: BLUR_REGIONS.parkingAfter,
    defaultUrgency: 88,
    defaultConfidence: 96,
    suggestedUnit: 'Tanod Traffic Support Unit B',
    defaultZone: 'Zone 2',
    suggestedLandmark: 'Public Market West Corridor, Rizal Ave',
    sampleCoords: { lat: 6.7498, lng: 125.3575 },
  },
  {
    id: 'sample-sidewalk',
    category: 'Sidewalk Obstruction',
    label: 'Sidewalk Obstruction',
    shortDesc: 'Crates, wooden pallets, and tarp poles blocking walkway',
    imageUrl: IMAGE_ASSETS.sidewalkBefore,
    blurRegions: BLUR_REGIONS.sidewalkBefore,
    afterImageUrl: IMAGE_ASSETS.sidewalkAfter,
    afterBlurRegions: BLUR_REGIONS.sidewalkAfter,
    defaultUrgency: 76,
    defaultConfidence: 93,
    suggestedUnit: 'Ordinance Compliance Team A',
    defaultZone: 'Zone 1',
    suggestedLandmark: 'Rizal Ave corner Estrada St storefronts',
    sampleCoords: { lat: 6.7514, lng: 125.3554 },
  },
  {
    id: 'sample-waste',
    category: 'Waste Hotspot',
    label: 'Waste Hotspot',
    shortDesc: 'Uncollected garbage bags piled beside drainage curb',
    imageUrl: IMAGE_ASSETS.wasteBefore,
    blurRegions: BLUR_REGIONS.wasteBefore,
    afterImageUrl: IMAGE_ASSETS.wasteAfter,
    afterBlurRegions: BLUR_REGIONS.wasteAfter,
    defaultUrgency: 84,
    defaultConfidence: 95,
    suggestedUnit: 'Barangay Sanitation & Clearing Crew',
    defaultZone: 'Zone 3',
    suggestedLandmark: 'Palengke Corner Drainage Curb, Quezon Ave',
    sampleCoords: { lat: 6.7469, lng: 125.3602 },
  },
];

export const CATEGORY_DEFAULT_UNIT: Record<IncidentCategory, string> = {
  'Illegal Parking': 'Tanod Traffic Support Unit B',
  'Sidewalk Obstruction': 'Ordinance Compliance Team A',
  'Waste Hotspot': 'Barangay Sanitation & Clearing Crew',
};

export const AFTER_SAMPLE_OPTIONS = [
  {
    id: 'after-parking',
    label: 'Cleared Curb & Sidewalk (Parking)',
    category: 'Illegal Parking' as IncidentCategory,
    imageUrl: IMAGE_ASSETS.parkingAfter,
    blurRegions: BLUR_REGIONS.parkingAfter,
    outcome: 'Resolved' as const,
    confidence: 94,
    summary: 'Pedestrian lane and yellow curb are clear of parked vehicles and motorcycles.',
  },
  {
    id: 'after-sidewalk',
    label: 'Swept Storefront Walkway (Obstruction)',
    category: 'Sidewalk Obstruction' as IncidentCategory,
    imageUrl: IMAGE_ASSETS.sidewalkAfter,
    blurRegions: BLUR_REGIONS.sidewalkAfter,
    outcome: 'Resolved' as const,
    confidence: 92,
    summary: 'Crates, pallets, and temporary awnings removed; full walkway width restored.',
  },
  {
    id: 'after-waste',
    label: 'Cleared Drainage Corner (Waste)',
    category: 'Waste Hotspot' as IncidentCategory,
    imageUrl: IMAGE_ASSETS.wasteAfter,
    blurRegions: BLUR_REGIONS.wasteAfter,
    outcome: 'Resolved' as const,
    confidence: 96,
    summary: 'Accumulated waste bags hauled and drainage curb flushed clean.',
  },
  {
    id: 'after-partial',
    label: 'Demo: Partial Clearing (Needs Follow-up)',
    category: 'Sidewalk Obstruction' as IncidentCategory,
    imageUrl: IMAGE_ASSETS.sidewalkBefore,
    blurRegions: BLUR_REGIONS.sidewalkBefore,
    outcome: 'Needs Re-check' as const,
    confidence: 42,
    summary: 'Residual crates and obstruction remain in the pedestrian path. Re-inspection advised.',
  },
];
