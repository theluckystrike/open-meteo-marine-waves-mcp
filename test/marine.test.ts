import { describe, expect, it } from 'vitest';
import {
  assessOffshoreWaveRisk,
  getMarineWaveForecast,
  getOceanCurrents,
  getSeaSurfaceTemperature,
  getSwellConditions,
  InputError,
} from '../src/core.js';
import worker, { normalizeProtocolVersion } from '../src/worker.js';
import type { FetchText } from '../src/types.js';

const mockMarineResponse = JSON.stringify({
  latitude: 54.45,
  longitude: 10.21,
  timezone: 'GMT',
  hourly: {
    time: ['2026-12-03T00:00', '2026-12-03T01:00', '2026-12-03T02:00'],
    wave_height: [1.2, 2.8, 1.5],
    wave_direction: [210, 215, 220],
    wave_period: [6.4, 7.2, 6.8],
    swell_wave_height: [0.9, 1.8, 1.1],
    swell_wave_direction: [230, 232, 235],
    swell_wave_period: [9.5, 10.2, 9.8],
    wind_wave_height: [0.7, 1.4, 0.8],
    wind_wave_period: [4.2, 5.1, 4.5],
    sea_surface_temperature: [8.4, 8.5, 8.3],
    ocean_current_velocity: [1.852, 3.704, 2.778],
    ocean_current_direction: [140, 145, 150],
  },
  daily: {
    time: ['2026-12-03'],
    wave_height_max: [2.8],
    wave_direction_dominant: [215],
    wave_period_max: [7.2],
  },
});

const mockFetch: FetchText = async () => mockMarineResponse;

describe('open-meteo-marine-waves-mcp core and worker', () => {
  it('returns marine wave forecast with stats and daily summary', async () => {
    const res = await getMarineWaveForecast(mockFetch, { latitude: 54.32, longitude: 10.13, forecast_days: 2 });
    expect(res.wave_height_stats_m.max).toBe(2.8);
    expect(res.hourly).toHaveLength(3);
    expect(res.daily[0].wave_height_max_m).toBe(2.8);
  });

  it('returns swell conditions with primary swell and wind waves', async () => {
    const res = await getSwellConditions(mockFetch, { latitude: 54.32, longitude: 10.13 });
    expect(res.swell_height_stats_m.max).toBe(1.8);
    expect(res.hourly[1].wind_wave_height_m).toBe(1.4);
  });

  it('returns sea surface temperature stats', async () => {
    const res = await getSeaSurfaceTemperature(mockFetch, { latitude: 54.32, longitude: 10.13 });
    expect(res.temperature_stats_c.min).toBe(8.3);
    expect(res.temperature_stats_c.max).toBe(8.5);
  });

  it('converts ocean current velocity from km/h to knots', async () => {
    const res = await getOceanCurrents(mockFetch, { latitude: 54.32, longitude: 10.13 });
    expect(res.hourly[0].velocity_knots).toBe(1);
    expect(res.hourly[1].velocity_knots).toBe(2);
  });

  it('assesses HIGH offshore wave risk and safe operating window', async () => {
    const res = await assessOffshoreWaveRisk(mockFetch, { latitude: 54.32, longitude: 10.13, safe_wave_height_m: 2.0 });
    expect(res.risk_level).toBe('HIGH');
    expect(res.safe_operating_hours).toBe(2);
    expect(res.exceedance_hours).toBe(1);
    expect(res.peak_wave_time).toBe('2026-12-03T01:00');
  });

  it('rejects out-of-range coordinates with InputError', async () => {
    await expect(getMarineWaveForecast(mockFetch, { latitude: 95, longitude: 10 })).rejects.toBeInstanceOf(InputError);
    await expect(getSwellConditions(mockFetch, { latitude: 10, longitude: 190 })).rejects.toBeInstanceOf(InputError);
  });

  it('surfaces Open-Meteo error payloads cleanly', async () => {
    const errFetch: FetchText = async () => JSON.stringify({ error: true, reason: 'Invalid coordinate' });
    await expect(getOceanCurrents(errFetch, { latitude: 0, longitude: 0 })).rejects.toThrow('Invalid coordinate');
  });

  it('normalizes future MCP protocol version 2026-07-28 down to SDK latest', () => {
    const req = new Request('https://example.com/mcp', {
      method: 'POST',
      headers: { 'mcp-protocol-version': '2026-07-28' },
    });
    const norm = normalizeProtocolVersion(req);
    expect(norm.headers.get('mcp-protocol-version')).not.toBe('2026-07-28');
  });

  it('serves /health with ok:true and version', async () => {
    const res = await worker.fetch(new Request('https://example.com/health'));
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.ok).toBe(true);
    expect(body.name).toBe('open-meteo-marine-waves-mcp');
  });

  it('returns 405 on GET /mcp and 204 on OPTIONS /mcp', async () => {
    const getRes = await worker.fetch(new Request('https://example.com/mcp', { method: 'GET' }));
    expect(getRes.status).toBe(405);
    const optRes = await worker.fetch(new Request('https://example.com/mcp', { method: 'OPTIONS' }));
    expect(optRes.status).toBe(204);
  });

  it('handles MCP initialize and tools/list over Streamable HTTP', async () => {
    const initRes = await worker.fetch(
      new Request('https://example.com/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: { protocolVersion: '2026-07-28', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } },
        }),
      })
    );
    expect(initRes.status).toBe(200);
    const listRes = await worker.fetch(
      new Request('https://example.com/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
      })
    );
    expect(listRes.status).toBe(200);
    const json = (await listRes.json()) as any;
    expect(json.result.tools).toHaveLength(5);
    expect(json.result.tools.every((t: any) => t.annotations?.readOnlyHint === true)).toBe(true);
  });
});
