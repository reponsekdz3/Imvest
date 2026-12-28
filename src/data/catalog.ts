import type { AssetCategory, CatalogAsset, PriceHistoryPoint } from '../types';

export const CATEGORY_LABELS: Record<AssetCategory, string> = {
  electronics: 'Electronics & Compute',
  drilling: 'Machinery & Drilling',
  vehicles: 'Luxury & Fleet Cars',
  energy: 'Energy & Grid',
  industrial: 'Industrial',
};

export const HERO_IMAGE_URL = '/src/assets/images/hero_tangible_assets_1798458417070.jpg';

function buildHistory(
  currentDollars: number,
  change30dPct: number,
  targetYieldPct: number
): PriceHistoryPoint[] {
  const labels = ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'Now'];
  const startFactor = 1 / (1 + change30dPct / 100);
  const weights = [0.0, 0.14, 0.22, 0.41, 0.56, 0.72, 0.88, 1.0];
  const wave = [0, -0.008, 0.011, -0.004, 0.009, -0.003, 0.005, 0];

  return labels.map((label, idx) => {
    const progress = startFactor + (1 - startFactor) * weights[idx] + wave[idx];
    return {
      label,
      priceDollars: Math.round(currentDollars * progress),
      yieldPct: Number((targetYieldPct - (1 - weights[idx]) * 0.6).toFixed(2)),
    };
  });
}

export const CATALOG_ASSETS: CatalogAsset[] = [
  {
    id: 'vanguard-hydraulic-rig',
    title: 'Vanguard Hydraulic Core Rig',
    code: 'DRL-420',
    category: 'drilling',
    unitPriceCents: 1_250_000, // $12,500
    priceChange30dPct: 4.8,
    minReturnBps: 1580,
    returnRateBps: 1820, // 18.2%
    termDays: 120,
    expressSeconds: 60,
    offeringWindowHours: 18,
    availableUnits: 14,
    totalUnits: 24,
    operatorRegion: 'Alberta, Canada',
    utilizationPct: 94,
    riskTier: 'Growth',
    payoutSchedule: 'Principal + profit at maturity',
    imageUrl: '/src/assets/images/asset_drilling_rig_1798458416394.jpg',
    summary:
      'Crawler-mounted hydraulic core drilling unit deployed under fixed-term geotechnical sampling contracts.',
    highlights: [
      '420m diamond coring depth rating',
      'Telemetry-tracked active runtime hours',
      'Scheduled preventive overhaul reserve',
    ],
    specs: [
      { label: 'Max depth', value: '420 m' },
      { label: 'Powertrain', value: '148 kW diesel-hydraulic' },
      { label: 'Contract term', value: '120 days' },
      { label: 'Asset utilization', value: '94%' },
    ],
    priceHistory: buildHistory(12500, 4.8, 18.2),
    featured: true,
  },
  {
    id: 'atlas-h200-node',
    title: 'Atlas Liquid-Cooled Compute Node',
    code: 'ELC-908',
    category: 'electronics',
    unitPriceCents: 420_000, // $4,200
    priceChange30dPct: 6.2,
    minReturnBps: 1260,
    returnRateBps: 1450, // 14.5%
    termDays: 90,
    expressSeconds: 45,
    offeringWindowHours: 11,
    availableUnits: 28,
    totalUnits: 40,
    operatorRegion: 'Frankfurt, Germany',
    utilizationPct: 97,
    riskTier: 'Balanced',
    payoutSchedule: 'Principal + profit at maturity',
    imageUrl: '/src/assets/images/asset_gpu_server_1798458416255.jpg',
    summary:
      'Direct-to-chip copper liquid-cooled rackmount compute server leased to regional enterprise cloud operators.',
    highlights: [
      'Redundant Tier-III colocation facility',
      'Hardware warranty covered for full cycle',
      'Automated power and thermal monitoring',
    ],
    specs: [
      { label: 'Chassis format', value: '4U liquid-cooled rack' },
      { label: 'Cooling loop', value: 'Copper direct manifold' },
      { label: 'Contract term', value: '90 days' },
      { label: 'Asset utilization', value: '97%' },
    ],
    priceHistory: buildHistory(4200, 6.2, 14.5),
    featured: true,
  },
  {
    id: 'solstice-ev-suv',
    title: 'Solstice AWD Executive SUV',
    code: 'VEH-310',
    category: 'vehicles',
    unitPriceCents: 680_000, // $6,800
    priceChange30dPct: 2.1,
    minReturnBps: 1120,
    returnRateBps: 1280, // 12.8%
    termDays: 60,
    expressSeconds: 35,
    offeringWindowHours: 29,
    availableUnits: 19,
    totalUnits: 32,
    operatorRegion: 'Zurich, Switzerland',
    utilizationPct: 91,
    riskTier: 'Conservative',
    payoutSchedule: 'Principal + profit at maturity',
    imageUrl: '/src/assets/images/asset_ev_fleet_1798458415886.jpg',
    summary:
      'Electric executive fleet vehicle assigned to corporate airport transfers and multi-day executive rentals.',
    highlights: [
      'Comprehensive commercial fleet insurance',
      'GPS dispatch & maintenance tracking',
      'Strong residual resale liquidity',
    ],
    specs: [
      { label: 'Drivetrain', value: 'Dual-motor AWD EV' },
      { label: 'Range rating', value: '540 km WLTP' },
      { label: 'Contract term', value: '60 days' },
      { label: 'Asset utilization', value: '91%' },
    ],
    priceHistory: buildHistory(6800, 2.1, 12.8),
    featured: true,
  },
  {
    id: 'chronos-v12-tourer',
    title: 'Chronos V12 Grand Tourer',
    code: 'LUX-912',
    category: 'vehicles',
    unitPriceCents: 2_400_000, // $24,000
    priceChange30dPct: 5.4,
    minReturnBps: 1410,
    returnRateBps: 1680, // 16.8%
    termDays: 90,
    expressSeconds: 50,
    offeringWindowHours: 7,
    availableUnits: 5,
    totalUnits: 12,
    operatorRegion: 'Monaco & Geneva',
    utilizationPct: 86,
    riskTier: 'Growth',
    payoutSchedule: 'Principal + profit at maturity',
    blueprintVariant: 'gt-car',
    summary:
      'Ultra-luxury grand touring coupe allocated to vetted private concierge fleets and seasonal collector storage leases.',
    highlights: [
      'Agreed-value exotic underwriting coverage',
      'Low annual mileage cap (<6,500 km)',
      'Climate-controlled storage between charters',
    ],
    specs: [
      { label: 'Powerplant', value: '6.0L twin-turbo V12' },
      { label: 'Fleet hub', value: 'Geneva & Monaco' },
      { label: 'Contract term', value: '90 days' },
      { label: 'Asset utilization', value: '86%' },
    ],
    priceHistory: buildHistory(24000, 5.4, 16.8),
  },
  {
    id: 'titan-38t-excavator',
    title: 'Titan 38-Ton Hydraulic Excavator',
    code: 'MCH-880',
    category: 'drilling',
    unitPriceCents: 1_820_000, // $18,200
    priceChange30dPct: 3.9,
    minReturnBps: 1520,
    returnRateBps: 1790, // 17.9%
    termDays: 120,
    expressSeconds: 60,
    offeringWindowHours: 22,
    availableUnits: 8,
    totalUnits: 18,
    operatorRegion: 'Texas, United States',
    utilizationPct: 96,
    riskTier: 'Growth',
    payoutSchedule: 'Principal + profit at maturity',
    blueprintVariant: 'excavator',
    summary:
      'Heavy earthmoving excavator contracted for municipal highway grading, port expansion, and foundation work.',
    highlights: [
      'GPS grade-control telemetry installed',
      'Bonded Tier-1 civil contractor lease',
      'Daily operator inspection logs',
    ],
    specs: [
      { label: 'Operating weight', value: '38.4 metric tons' },
      { label: 'Bucket capacity', value: '2.1 m³ heavy duty' },
      { label: 'Contract term', value: '120 days' },
      { label: 'Asset utilization', value: '96%' },
    ],
    priceHistory: buildHistory(18200, 3.9, 17.9),
  },
  {
    id: 'nordic-solar-microgrid',
    title: 'Nordic 120kWh Solar Microgrid',
    code: 'ENR-215',
    category: 'energy',
    unitPriceCents: 890_000, // $8,900
    priceChange30dPct: 3.3,
    minReturnBps: 1380,
    returnRateBps: 1560, // 15.6%
    termDays: 90,
    expressSeconds: 45,
    offeringWindowHours: 14,
    availableUnits: 11,
    totalUnits: 20,
    operatorRegion: 'Valencia, Spain',
    utilizationPct: 96,
    riskTier: 'Balanced',
    payoutSchedule: 'Principal + profit at maturity',
    imageUrl: '/src/assets/images/asset_solar_microgrid_1798458417197.jpg',
    summary:
      'Commercial battery storage enclosure paired with tilted monocrystalline solar arrays feeding industrial parks.',
    highlights: [
      'Fixed peak-shaving power purchase rate',
      'Weather-rated IP65 LFP battery cells',
      '20-year structural array lifespan',
    ],
    specs: [
      { label: 'Storage capacity', value: '120 kWh LFP' },
      { label: 'Inverter output', value: '60 kW three-phase' },
      { label: 'Contract term', value: '90 days' },
      { label: 'Asset utilization', value: '96%' },
    ],
    priceHistory: buildHistory(8900, 3.3, 15.6),
  },
  {
    id: 'helios-cinema-kit',
    title: 'Helios 8K Cinema Production Kit',
    code: 'ELC-512',
    category: 'electronics',
    unitPriceCents: 245_000, // $2,450
    priceChange30dPct: -0.9,
    minReturnBps: 980,
    returnRateBps: 1140, // 11.4%
    termDays: 45,
    expressSeconds: 25,
    offeringWindowHours: 36,
    availableUnits: 34,
    totalUnits: 50,
    operatorRegion: 'London, United Kingdom',
    utilizationPct: 88,
    riskTier: 'Conservative',
    payoutSchedule: 'Principal + profit at maturity',
    imageUrl: '/src/assets/images/asset_camera_electronics_1798458417173.jpg',
    summary:
      'Modular 8K cinema body, matte prime optics, and aluminum rig package leased to commercial film studios.',
    highlights: [
      'Short 45-day production cycle',
      'Low entry unit size for diversification',
      'Full rental house replacement coverage',
    ],
    specs: [
      { label: 'Sensor format', value: 'Full-frame 8K RAW' },
      { label: 'Optics included', value: '35mm / 50mm / 85mm primes' },
      { label: 'Contract term', value: '45 days' },
      { label: 'Asset utilization', value: '88%' },
    ],
    priceHistory: buildHistory(2450, -0.9, 11.4),
  },
  {
    id: 'apex-geothermal-drill',
    title: 'Apex Rotary Geothermal Drill Head',
    code: 'DRL-188',
    category: 'drilling',
    unitPriceCents: 360_000, // $3,600
    priceChange30dPct: 4.1,
    minReturnBps: 1390,
    returnRateBps: 1600, // 16.0%
    termDays: 75,
    expressSeconds: 40,
    offeringWindowHours: 16,
    availableUnits: 22,
    totalUnits: 30,
    operatorRegion: 'Reykjavik, Iceland',
    utilizationPct: 92,
    riskTier: 'Growth',
    payoutSchedule: 'Principal + profit at maturity',
    blueprintVariant: 'drill-head',
    summary:
      'Tungsten-carbide rotary drill bit assembly allocated to district geothermal borehole expansion crews.',
    highlights: [
      'High-torque hard-rock bearing seals',
      'Allocated per-meter drilling revenue share',
      'Replaced and rebuilt every two cycles',
    ],
    specs: [
      { label: 'Bit diameter', value: '311 mm tricone' },
      { label: 'Pressure rating', value: '420 bar downhole' },
      { label: 'Contract term', value: '75 days' },
      { label: 'Asset utilization', value: '92%' },
    ],
    priceHistory: buildHistory(3600, 4.1, 16.0),
  },
  {
    id: 'kestrel-cold-van',
    title: 'Kestrel Refrigerated Fleet Van',
    code: 'VEH-405',
    category: 'vehicles',
    unitPriceCents: 520_000, // $5,200
    priceChange30dPct: 1.7,
    minReturnBps: 1180,
    returnRateBps: 1320, // 13.2%
    termDays: 60,
    expressSeconds: 35,
    offeringWindowHours: 42,
    availableUnits: 17,
    totalUnits: 25,
    operatorRegion: 'Rotterdam, Netherlands',
    utilizationPct: 93,
    riskTier: 'Balanced',
    payoutSchedule: 'Principal + profit at maturity',
    blueprintVariant: 'fleet-van',
    summary:
      'Insulated electric cargo van with dual-zone cold storage serving pharmaceutical and fresh-food distributors.',
    highlights: [
      'Continuous temperature compliance log',
      'Fixed last-mile logistics contract',
      'Dual-zone -18°C to +4°C unit',
    ],
    specs: [
      { label: 'Payload volume', value: '11.4 m³ insulated' },
      { label: 'Cooling range', value: '-18°C to +4°C' },
      { label: 'Contract term', value: '60 days' },
      { label: 'Asset utilization', value: '93%' },
    ],
    priceHistory: buildHistory(5200, 1.7, 13.2),
  },
  {
    id: 'vertex-cnc-cell',
    title: 'Vertex 5-Axis CNC Mill Cell',
    code: 'IND-740',
    category: 'industrial',
    unitPriceCents: 940_000, // $9,400
    priceChange30dPct: 3.6,
    minReturnBps: 1520,
    returnRateBps: 1740, // 17.4%
    termDays: 120,
    expressSeconds: 60,
    offeringWindowHours: 19,
    availableUnits: 9,
    totalUnits: 16,
    operatorRegion: 'Stuttgart, Germany',
    utilizationPct: 95,
    riskTier: 'Growth',
    payoutSchedule: 'Principal + profit at maturity',
    blueprintVariant: 'cnc-cell',
    summary:
      'Automated simultaneous 5-axis machining center contracted to aerospace bracket and medical component suppliers.',
    highlights: [
      'Sub-5 micron repeatability tolerance',
      'Pallet changer for lights-out shifts',
      'Multi-year precision OEM backlog',
    ],
    specs: [
      { label: 'Spindle speed', value: '24,000 RPM direct' },
      { label: 'Axis travel', value: '650 × 520 × 475 mm' },
      { label: 'Contract term', value: '120 days' },
      { label: 'Asset utilization', value: '95%' },
    ],
    priceHistory: buildHistory(9400, 3.6, 17.4),
  },
  {
    id: 'aegis-robotic-arm',
    title: 'Aegis 6-Axis Assembly Robot',
    code: 'ELC-660',
    category: 'electronics',
    unitPriceCents: 710_000, // $7,100
    priceChange30dPct: 5.1,
    minReturnBps: 1310,
    returnRateBps: 1510, // 15.1%
    termDays: 75,
    expressSeconds: 40,
    offeringWindowHours: 24,
    availableUnits: 13,
    totalUnits: 22,
    operatorRegion: 'Seoul, South Korea',
    utilizationPct: 98,
    riskTier: 'Balanced',
    payoutSchedule: 'Principal + profit at maturity',
    blueprintVariant: 'robot-arm',
    summary:
      'High-speed precision articulated robotic arm leased for battery pack assembly and semiconductor cleanroom lines.',
    highlights: [
      '24/7 lights-out shift scheduling',
      '98% verified factory uptime SLA',
      'Remote torque & vibration telemetry',
    ],
    specs: [
      { label: 'Payload rating', value: '45 kg articulated' },
      { label: 'Reach radius', value: '2,050 mm' },
      { label: 'Contract term', value: '75 days' },
      { label: 'Asset utilization', value: '98%' },
    ],
    priceHistory: buildHistory(7100, 5.1, 15.1),
  },
  {
    id: 'polaris-fiber-laser',
    title: 'Polaris 6kW Fiber Laser Cutter',
    code: 'IND-309',
    category: 'industrial',
    unitPriceCents: 185_000, // $1,850
    priceChange30dPct: 1.2,
    minReturnBps: 940,
    returnRateBps: 1080, // 10.8%
    termDays: 30,
    expressSeconds: 20,
    offeringWindowHours: 9,
    availableUnits: 41,
    totalUnits: 60,
    operatorRegion: 'Osaka, Japan',
    utilizationPct: 89,
    riskTier: 'Conservative',
    payoutSchedule: 'Principal + profit at maturity',
    blueprintVariant: 'laser-cutter',
    summary:
      'High-speed sheet metal fiber laser cell positioned for short-duration industrial fabrication batches.',
    highlights: [
      'Lowest unit price and 30-day cycle',
      'Automated nozzle changer system',
      'High-demand sheet enclosure orders',
    ],
    specs: [
      { label: 'Laser source', value: '6 kW solid-state fiber' },
      { label: 'Bed envelope', value: '3000 × 1500 mm' },
      { label: 'Contract term', value: '30 days' },
      { label: 'Asset utilization', value: '89%' },
    ],
    priceHistory: buildHistory(1850, 1.2, 10.8),
  },
];

export function getAssetById(assetId: string): CatalogAsset | undefined {
  return CATALOG_ASSETS.find((asset) => asset.id === assetId);
}
