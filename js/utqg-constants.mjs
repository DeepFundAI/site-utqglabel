// 49 CFR §575.104 (UTQG) & §574.5 (DOT TIN) Constants & Verbatim Statutory Copy for UTQGLabel Local v1.0.1
// STRICT: Verbatim Figure 2 Part I & Part II language; ZERO copyright/disclaimer copy inside exported artwork
export const APP_VERSION = '1.0.1';
export const PT_PER_IN = 72;
export const BLEED_IN = 0.125;
export const BLEED_PT = 9;
export const BLEED_16TH_PT = 4.5;
export const BLEED_16TH_IN = 0.0625;
export const MIN_SIDEWALL_CHAR_MM = 3.97; // 5/32 in. minimum under 49 CFR §575.104(d)(1)(i)(A)
export const MAX_SIDEWALL_CHAR_MM = 12.0;

export const LABEL_MODES = [
  'tread_combined_4x6',
  'tread_compact_4x3',
  'tread_split_part1',
  'tread_split_part2',
  'sidewall_fig1_mold'
];

export const TREAD_MODES = [
  'tread_combined_4x6',
  'tread_compact_4x3',
  'tread_split_part1',
  'tread_split_part2'
];

export const TIRE_CLASSES = [
  'passenger_car',
  'winter_snow',
  'temp_spare',
  'lt_truck',
  'limited_production'
];

export const COLOR_MODES = ['mono_thermal', 'cmyk_red_accent'];
export const TRACTION_GRADES = ['AA', 'A', 'B', 'C'];
export const TEMPERATURE_GRADES = ['A', 'B', 'C'];
export const TIN_FORMATS = ['modern_13', 'legacy_2char'];
export const BARCODE_TYPES = ['none', 'code128', 'ean13'];
export const SIDEWALL_LAYOUTS = ['single_line', 'stacked_3'];
export const SIDEWALL_CHAR_PRESETS = ['4.0', '5.0', '6.5'];

export const CMYK_PALETTE = {
  black: { cmyk: '0 0 0 1', hex: '#000000' },
  white: { cmyk: '0 0 0 0', hex: '#ffffff' },
  safetyRed: { cmyk: '0 0.92 0.88 0', hex: '#d91c1c' },
  midGray: { cmyk: '0 0 0 0.45', hex: '#737373' }
};

export const MODE_SPECS = {
  tread_combined_4x6: {
    id: 'tread_combined_4x6',
    label: 'Combined Tread Label (4.00" x 6.00")',
    cfr: '49 CFR §575.104 Fig. 2 (Part I + Part II) & §574.5',
    trimKey: 'tread_4x6',
    wIn: 4.0, hIn: 6.0, trimW: 288, trimH: 432,
    multiUpCols: 2, multiUpRows: 1, multiUpLabel: 'US Letter 2-Up (1/16" bleed)',
    sheetBleedIn: BLEED_16TH_IN, sheetBleedPt: BLEED_16TH_PT,
    requiresGrades: true, requiresTireMeta: true, supportsBarcode: true
  },
  tread_compact_4x3: {
    id: 'tread_compact_4x3',
    label: 'Compact Dual-Column Tread Label (4.00" x 3.00")',
    cfr: '49 CFR §575.104 Fig. 2 (Compact Part I + Part II) & §574.5',
    trimKey: 'tread_4x3',
    wIn: 4.0, hIn: 3.0, trimW: 288, trimH: 216,
    multiUpCols: 2, multiUpRows: 3, multiUpLabel: 'US Letter 6-Up (1/16" bleed)',
    sheetBleedIn: BLEED_16TH_IN, sheetBleedPt: BLEED_16TH_PT,
    requiresGrades: true, requiresTireMeta: true, supportsBarcode: true
  },
  tread_split_part1: {
    id: 'tread_split_part1',
    label: 'Split Tread Part I — Grades (4.00" x 2.50")',
    cfr: '49 CFR §575.104(d)(1)(i)(B) Fig. 2 Part I & §574.5',
    trimKey: 'tread_4x2_5',
    wIn: 4.0, hIn: 2.5, trimW: 288, trimH: 180,
    multiUpCols: 2, multiUpRows: 3, multiUpLabel: 'US Letter 6-Up (1/16" bleed)',
    sheetBleedIn: BLEED_16TH_IN, sheetBleedPt: BLEED_16TH_PT,
    requiresGrades: true, requiresTireMeta: true, supportsBarcode: true
  },
  tread_split_part2: {
    id: 'tread_split_part2',
    label: 'Split Tread Part II — Explanation (4.00" x 2.50")',
    cfr: '49 CFR §575.104(d)(1)(i)(B) Fig. 2 Part II',
    trimKey: 'tread_4x2_5',
    wIn: 4.0, hIn: 2.5, trimW: 288, trimH: 180,
    multiUpCols: 2, multiUpRows: 3, multiUpLabel: 'US Letter 6-Up (1/16" bleed)',
    sheetBleedIn: BLEED_16TH_IN, sheetBleedPt: BLEED_16TH_PT,
    requiresGrades: false, requiresTireMeta: false, supportsBarcode: false
  },
  sidewall_fig1_mold: {
    id: 'sidewall_fig1_mold',
    label: 'Sidewall Mold Engraving (Fig. 1 · 6.00" x 2.50")',
    cfr: '49 CFR §575.104(d)(1)(i)(A) Fig. 1 Sidewall Molding',
    trimKey: 'sidewall_6x2_5',
    wIn: 6.0, hIn: 2.5, trimW: 432, trimH: 180,
    multiUpCols: 1, multiUpRows: 3, multiUpLabel: 'US Letter 3-Up (1/8" bleed)',
    sheetBleedIn: BLEED_IN, sheetBleedPt: BLEED_PT,
    requiresGrades: true, requiresTireMeta: false, supportsBarcode: false
  }
};

export const FIELD_LIMITS = {
  rowId: 32,
  brandName: 36,
  modelLine: 36,
  tireSize: 22,
  serviceDesc: 16,
  skuCode: 24,
  dotTin: 28,
  barcodeCode128: 24,
  maxCopies: 24,
  minTreadwear: 20,
  maxTreadwear: 1000,
  minSectionMm: 125,
  maxSectionMm: 405
};

// Verbatim 49 CFR §575.104 Figure 2 Part I & Part II statutory wording — DO NOT ALTER
export const UTQG_STATUTORY_TEXT = {
  part1Title: 'DOT QUALITY GRADES',
  part1SeeRef: 'See EXPLANATION OF DOT QUALITY GRADES',
  part2Title: 'EXPLANATION OF DOT QUALITY GRADES',
  part2Header: 'All Passenger Car Tires Must Conform to Federal Safety Requirements in Addition to These Grades',
  treadwearHeading: 'Treadwear',
  treadwearBody: 'The treadwear grade is a comparative rating based on the wear rate of the tire when tested under controlled conditions on a specified government test course. For example, a tire graded 150 would wear one and one-half (1 1/2) times as well on the government course as a tire graded 100. The relative performance of tires depends upon the actual conditions of their use, however, and may depart significantly from the norm due to variations in driving habits, service practices and differences in road characteristics and climate.',
  tractionHeading: 'Traction',
  tractionBody: 'The traction grades, from highest to lowest, are AA, A, B, and C. Those grades represent the tire\'s ability to stop on wet pavement as measured under controlled conditions on specified government test surfaces of asphalt and concrete. A tire marked C may have poor traction performance. Warning: The traction grade assigned to this tire is based on straight-ahead braking traction tests, and does not include acceleration, cornering, hydroplaning, or peak traction characteristics.',
  temperatureHeading: 'Temperature',
  temperatureBody: 'The temperature grades are A (the highest), B, and C, representing the tire\'s resistance to the generation of heat and its ability to dissipate heat when tested under controlled conditions on a specified indoor laboratory test wheel. Sustained high temperature can cause the material of the tire to degenerate and reduce tire life, and excessive temperature can lead to sudden tire failure. The grade C corresponds to a level of performance which all passenger car tires must meet under the Federal Motor Vehicle Safety Standard No. 109. Grades B and A represent higher levels of performance on the laboratory test wheel than the minimum required by law. Warning: The temperature grade for this tire is established for a tire that is properly inflated and not overloaded. Excessive speed, underinflation, or excessive loading, either separately or in combination, can cause heat buildup and possible tire failure.'
};

export const PREPRESS_NOTICE = 'Vector prepress artwork only — print on permanent tread adhesive label stock affixed perpendicular to tire tread circumference per 49 CFR §575.104.';
