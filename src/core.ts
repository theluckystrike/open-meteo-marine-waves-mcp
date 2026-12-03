import type { FetchText } from './types.js';

export const REPO = 'open-meteo-marine-waves-mcp';
export const BASE_URL = 'https://marine-api.open-meteo.com/v1/marine';
export const BUNDLE_URL = `https://mcp.zovo.one/buy/bundle?src=worker.${REPO}`;
export const CHECK_URL = 'https://www.mcpstamp.com/check/';
export const SERVICES_URL = 'https://www.mcpstamp.com/services/#audit';
export const FREE_SERVERS_URL = 'https://www.mcpstamp.com/free-servers/';

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputError';
  }
}

function validateCoords(latitude: number, longitude: number): void {
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new InputError('latitude must be between -90 and 90');
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new InputError('longitude must be between -180 and 180');
  }
}

function clampInt(val: number | undefined, def: number, min: number, max: number): number {
  const n = val ?? def;
  if (!Number.isFinite(n)) return def;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function stats(values: Array<number | null | undefined>) {
  const nums = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (nums.length === 0) return { count: 0, min: null, max: null, mean: null };
  const sum = nums.reduce((a, b) => a + b, 0);
  return {
    count: nums.length,
    min: Number(Math.min(...nums).toFixed(2)),
    max: Number(Math.max(...nums).toFixed(2)),
    mean: Number((sum / nums.length).toFixed(2)),
  };
}

async function fetchMarine(fetchText: FetchText, params: Record<string, string>, cacheTtl = 600): Promise<any> {
  const qs = new URLSearchParams(params);
  const url = `${BASE_URL}?${qs.toString()}`;
  const raw = await fetchText(url, { cacheTtl });
  const data = JSON.parse(raw);
  if (data?.error) {
    throw new Error(data.reason || 'Open-Meteo Marine API returned an error');
  }
  return data;
}

export async function getMarineWaveForecast(
  fetchText: FetchText,
  args: { latitude: number; longitude: number; forecast_days?: number; limit_hours?: number }
) {
  validateCoords(args.latitude, args.longitude);
  const days = clampInt(args.forecast_days, 3, 1, 7);
  const limit = clampInt(args.limit_hours, 24, 1, 168);
  const data = await fetchMarine(fetchText, {
    latitude: String(args.latitude),
    longitude: String(args.longitude),
    hourly: 'wave_height,wave_direction,wave_period',
    daily: 'wave_height_max,wave_direction_dominant,wave_period_max',
    forecast_days: String(days),
  });

  const times: string[] = data.hourly?.time ?? [];
  const heights: Array<number | null> = data.hourly?.wave_height ?? [];
  const dirs: Array<number | null> = data.hourly?.wave_direction ?? [];
  const periods: Array<number | null> = data.hourly?.wave_period ?? [];

  const hourly = times.slice(0, limit).map((time, i) => ({
    time,
    wave_height_m: heights[i] ?? null,
    wave_direction_deg: dirs[i] ?? null,
    wave_period_s: periods[i] ?? null,
  }));

  const dailyTimes: string[] = data.daily?.time ?? [];
  const daily = dailyTimes.map((date, i) => ({
    date,
    wave_height_max_m: data.daily?.wave_height_max?.[i] ?? null,
    wave_direction_dominant_deg: data.daily?.wave_direction_dominant?.[i] ?? null,
    wave_period_max_s: data.daily?.wave_period_max?.[i] ?? null,
  }));

  const hStats = stats(heights);
  return {
    summary: `Marine wave forecast for (${data.latitude}, ${data.longitude}) over ${days} days: wave height min ${hStats.min ?? 'n/a'} m, mean ${hStats.mean ?? 'n/a'} m, max ${hStats.max ?? 'n/a'} m.`,
    latitude: data.latitude,
    longitude: data.longitude,
    timezone: data.timezone ?? 'GMT',
    forecast_days: days,
    wave_height_stats_m: hStats,
    daily,
    hourly,
  };
}

export async function getSwellConditions(
  fetchText: FetchText,
  args: { latitude: number; longitude: number; forecast_days?: number; limit_hours?: number }
) {
  validateCoords(args.latitude, args.longitude);
  const days = clampInt(args.forecast_days, 3, 1, 7);
  const limit = clampInt(args.limit_hours, 24, 1, 168);
  const data = await fetchMarine(fetchText, {
    latitude: String(args.latitude),
    longitude: String(args.longitude),
    hourly: 'swell_wave_height,swell_wave_direction,swell_wave_period,wind_wave_height,wind_wave_period',
    forecast_days: String(days),
  });

  const times: string[] = data.hourly?.time ?? [];
  const sh: Array<number | null> = data.hourly?.swell_wave_height ?? [];
  const sd: Array<number | null> = data.hourly?.swell_wave_direction ?? [];
  const sp: Array<number | null> = data.hourly?.swell_wave_period ?? [];
  const wh: Array<number | null> = data.hourly?.wind_wave_height ?? [];
  const wp: Array<number | null> = data.hourly?.wind_wave_period ?? [];

  const hourly = times.slice(0, limit).map((time, i) => ({
    time,
    swell_wave_height_m: sh[i] ?? null,
    swell_wave_direction_deg: sd[i] ?? null,
    swell_wave_period_s: sp[i] ?? null,
    wind_wave_height_m: wh[i] ?? null,
    wind_wave_period_s: wp[i] ?? null,
  }));

  const swellStats = stats(sh);
  const periodStats = stats(sp);
  return {
    summary: `Swell conditions at (${data.latitude}, ${data.longitude}): primary swell max ${swellStats.max ?? 'n/a'} m (mean ${swellStats.mean ?? 'n/a'} m), max period ${periodStats.max ?? 'n/a'} s.`,
    latitude: data.latitude,
    longitude: data.longitude,
    timezone: data.timezone ?? 'GMT',
    swell_height_stats_m: swellStats,
    swell_period_stats_s: periodStats,
    hourly,
  };
}

export async function getSeaSurfaceTemperature(
  fetchText: FetchText,
  args: { latitude: number; longitude: number; forecast_days?: number; limit_hours?: number }
) {
  validateCoords(args.latitude, args.longitude);
  const days = clampInt(args.forecast_days, 3, 1, 7);
  const limit = clampInt(args.limit_hours, 24, 1, 168);
  const data = await fetchMarine(fetchText, {
    latitude: String(args.latitude),
    longitude: String(args.longitude),
    hourly: 'sea_surface_temperature',
    forecast_days: String(days),
  });

  const times: string[] = data.hourly?.time ?? [];
  const temps: Array<number | null> = data.hourly?.sea_surface_temperature ?? [];
  const hourly = times.slice(0, limit).map((time, i) => ({
    time,
    sea_surface_temperature_c: temps[i] ?? null,
  }));
  const tStats = stats(temps);
  return {
    summary: `Sea surface temperature at (${data.latitude}, ${data.longitude}) over ${days} days: min ${tStats.min ?? 'n/a'} C, mean ${tStats.mean ?? 'n/a'} C, max ${tStats.max ?? 'n/a'} C.`,
    latitude: data.latitude,
    longitude: data.longitude,
    timezone: data.timezone ?? 'GMT',
    temperature_stats_c: tStats,
    hourly,
  };
}

export async function getOceanCurrents(
  fetchText: FetchText,
  args: { latitude: number; longitude: number; forecast_days?: number; limit_hours?: number }
) {
  validateCoords(args.latitude, args.longitude);
  const days = clampInt(args.forecast_days, 3, 1, 7);
  const limit = clampInt(args.limit_hours, 24, 1, 168);
  const data = await fetchMarine(fetchText, {
    latitude: String(args.latitude),
    longitude: String(args.longitude),
    hourly: 'ocean_current_velocity,ocean_current_direction',
    forecast_days: String(days),
  });

  const times: string[] = data.hourly?.time ?? [];
  const vel: Array<number | null> = data.hourly?.ocean_current_velocity ?? [];
  const dir: Array<number | null> = data.hourly?.ocean_current_direction ?? [];

  const hourly = times.slice(0, limit).map((time, i) => ({
    time,
    velocity_kmh: vel[i] ?? null,
    velocity_knots: typeof vel[i] === 'number' ? Number(((vel[i] as number) / 1.852).toFixed(2)) : null,
    direction_deg: dir[i] ?? null,
  }));
  const vStats = stats(vel);
  return {
    summary: `Ocean currents at (${data.latitude}, ${data.longitude}): mean velocity ${vStats.mean ?? 'n/a'} km/h, peak ${vStats.max ?? 'n/a'} km/h.`,
    latitude: data.latitude,
    longitude: data.longitude,
    timezone: data.timezone ?? 'GMT',
    velocity_stats_kmh: vStats,
    hourly,
  };
}

export async function assessOffshoreWaveRisk(
  fetchText: FetchText,
  args: { latitude: number; longitude: number; forecast_days?: number; safe_wave_height_m?: number }
) {
  validateCoords(args.latitude, args.longitude);
  const days = clampInt(args.forecast_days, 5, 1, 7);
  const threshold = typeof args.safe_wave_height_m === 'number' && args.safe_wave_height_m > 0 ? args.safe_wave_height_m : 2.0;

  const data = await fetchMarine(fetchText, {
    latitude: String(args.latitude),
    longitude: String(args.longitude),
    hourly: 'wave_height,wave_period,swell_wave_height',
    forecast_days: String(days),
  });

  const times: string[] = data.hourly?.time ?? [];
  const heights: Array<number | null> = data.hourly?.wave_height ?? [];
  const periods: Array<number | null> = data.hourly?.wave_period ?? [];
  const hStats = stats(heights);
  const pStats = stats(periods);

  const validCount = heights.filter((v) => typeof v === 'number' && Number.isFinite(v)).length;
  const safeHours = heights.filter((v) => typeof v === 'number' && v <= threshold).length;
  const exceedanceHours = validCount - safeHours;

  const maxH = hStats.max ?? 0;
  let riskLevel: 'LOW' | 'MODERATE' | 'HIGH' | 'SEVERE' = 'LOW';
  let douglasState = 'Smooth to Slight (Douglas 2-3)';
  if (maxH >= 4.0) {
    riskLevel = 'SEVERE';
    douglasState = 'Very Rough to High (Douglas 6+)';
  } else if (maxH >= 2.5) {
    riskLevel = 'HIGH';
    douglasState = 'Rough (Douglas 5)';
  } else if (maxH >= 1.25) {
    riskLevel = 'MODERATE';
    douglasState = 'Moderate (Douglas 4)';
  }

  let peakTime: string | null = null;
  if (hStats.max !== null) {
    const idx = heights.findIndex((v) => v !== null && Number(v.toFixed(2)) === hStats.max);
    if (idx >= 0) peakTime = times[idx] ?? null;
  }

  return {
    summary: `Offshore wave risk at (${data.latitude}, ${data.longitude}) over ${days} days is ${riskLevel} (max ${hStats.max ?? 'n/a'} m, ${safeHours}/${validCount} hours within ${threshold} m operating limit).`,
    latitude: data.latitude,
    longitude: data.longitude,
    forecast_days: days,
    safe_wave_height_threshold_m: threshold,
    risk_level: riskLevel,
    douglas_sea_state: douglasState,
    peak_wave_time: peakTime,
    wave_height_stats_m: hStats,
    wave_period_stats_s: pStats,
    safe_operating_hours: safeHours,
    exceedance_hours: exceedanceHours,
    safe_window_pct: validCount > 0 ? Number(((safeHours / validCount) * 100).toFixed(1)) : null,
  };
}
