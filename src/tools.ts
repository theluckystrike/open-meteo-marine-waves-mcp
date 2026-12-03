import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  assessOffshoreWaveRisk,
  getMarineWaveForecast,
  getOceanCurrents,
  getSeaSurfaceTemperature,
  getSwellConditions,
  InputError,
  REPO,
} from './core.js';
import type { FetchText } from './types.js';

export const VERSION = '1.0.0';

export const META = {
  alias: 'open-meteo-marine-waves',
  metaDescription:
    'Live Open-Meteo Marine Weather API MCP server for wave height forecasts, swell conditions, sea surface temperature, ocean currents, and offshore wave risk.',
  intro:
    'Live marine wave forecasts, primary swell metrics, sea surface temperature, ocean current velocity, and offshore operating risk read directly from the Open-Meteo Marine API.',
};

export const TOOL_INFO = [
  {
    name: 'get_marine_wave_forecast',
    blurb: 'Fetch hourly and daily significant wave height, wave direction, and wave period for any ocean coordinate.',
  },
  {
    name: 'get_swell_conditions',
    blurb: 'Retrieve hourly primary swell wave height, direction, period, and wind-wave breakdown.',
  },
  {
    name: 'get_sea_surface_temperature',
    blurb: 'Query hourly sea surface temperature forecasts in degrees Celsius with min, mean, and max summary.',
  },
  {
    name: 'get_ocean_currents',
    blurb: 'Inspect hourly ocean current velocity in km/h and knots alongside current flow direction.',
  },
  {
    name: 'assess_offshore_wave_risk',
    blurb: 'Evaluate offshore marine operations risk, Douglas sea state, and safe operating window percentage.',
  },
];

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

function ok(data: Record<string, unknown> & { summary: string }) {
  return {
    content: [{ type: 'text' as const, text: `${data.summary}\n\n${JSON.stringify(data, null, 2)}` }],
    structuredContent: data,
  };
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return {
    isError: true,
    content: [{ type: 'text' as const, text: `${e instanceof InputError ? 'Error' : 'Upstream Open-Meteo Marine API error'}: ${msg}` }],
  };
}

const wrap = <A>(fn: (a: A) => Promise<Record<string, unknown> & { summary: string }>) => async (a: A) => {
  try {
    return ok(await fn(a));
  } catch (e) {
    return fail(e);
  }
};

export function createServer(fetchText: FetchText): McpServer {
  const server = new McpServer({ name: REPO, version: VERSION });

  server.registerTool(
    'get_marine_wave_forecast',
    {
      title: 'Get marine wave forecast',
      description: 'Fetch hourly and daily significant wave height, wave direction, and wave period from Open-Meteo Marine API.',
      inputSchema: {
        latitude: z.number().min(-90).max(90).describe('WGS84 latitude of the marine location (e.g. 54.32).'),
        longitude: z.number().min(-180).max(180).describe('WGS84 longitude of the marine location (e.g. 10.13).'),
        forecast_days: z.number().int().min(1).max(7).optional().describe('Number of forecast days (1 to 7). Default 3.'),
        limit_hours: z.number().int().min(1).max(168).optional().describe('Max hourly entries to return (1 to 168). Default 24.'),
      },
      annotations: { title: 'Get marine wave forecast', ...RO },
    },
    wrap((a: any) => getMarineWaveForecast(fetchText, a))
  );

  server.registerTool(
    'get_swell_conditions',
    {
      title: 'Get swell conditions',
      description: 'Retrieve hourly primary swell wave height, direction, period, and wind wave height and period.',
      inputSchema: {
        latitude: z.number().min(-90).max(90).describe('WGS84 latitude of the marine location.'),
        longitude: z.number().min(-180).max(180).describe('WGS84 longitude of the marine location.'),
        forecast_days: z.number().int().min(1).max(7).optional().describe('Number of forecast days (1 to 7). Default 3.'),
        limit_hours: z.number().int().min(1).max(168).optional().describe('Max hourly entries to return (1 to 168). Default 24.'),
      },
      annotations: { title: 'Get swell conditions', ...RO },
    },
    wrap((a: any) => getSwellConditions(fetchText, a))
  );

  server.registerTool(
    'get_sea_surface_temperature',
    {
      title: 'Get sea surface temperature',
      description: 'Retrieve hourly sea surface temperature (SST) in degrees Celsius with min, mean, and max summary.',
      inputSchema: {
        latitude: z.number().min(-90).max(90).describe('WGS84 latitude of the marine location.'),
        longitude: z.number().min(-180).max(180).describe('WGS84 longitude of the marine location.'),
        forecast_days: z.number().int().min(1).max(7).optional().describe('Number of forecast days (1 to 7). Default 3.'),
        limit_hours: z.number().int().min(1).max(168).optional().describe('Max hourly entries to return (1 to 168). Default 24.'),
      },
      annotations: { title: 'Get sea surface temperature', ...RO },
    },
    wrap((a: any) => getSeaSurfaceTemperature(fetchText, a))
  );

  server.registerTool(
    'get_ocean_currents',
    {
      title: 'Get ocean currents',
      description: 'Retrieve hourly ocean surface current velocity (km/h and knots) and direction in degrees.',
      inputSchema: {
        latitude: z.number().min(-90).max(90).describe('WGS84 latitude of the marine location.'),
        longitude: z.number().min(-180).max(180).describe('WGS84 longitude of the marine location.'),
        forecast_days: z.number().int().min(1).max(7).optional().describe('Number of forecast days (1 to 7). Default 3.'),
        limit_hours: z.number().int().min(1).max(168).optional().describe('Max hourly entries to return (1 to 168). Default 24.'),
      },
      annotations: { title: 'Get ocean currents', ...RO },
    },
    wrap((a: any) => getOceanCurrents(fetchText, a))
  );

  server.registerTool(
    'assess_offshore_wave_risk',
    {
      title: 'Assess offshore wave risk',
      description: 'Score offshore operational wave risk (LOW, MODERATE, HIGH, SEVERE), Douglas sea state, and safe operating hours against a wave height threshold.',
      inputSchema: {
        latitude: z.number().min(-90).max(90).describe('WGS84 latitude of the offshore site.'),
        longitude: z.number().min(-180).max(180).describe('WGS84 longitude of the offshore site.'),
        forecast_days: z.number().int().min(1).max(7).optional().describe('Number of forecast days to evaluate (1 to 7). Default 5.'),
        safe_wave_height_m: z.number().positive().optional().describe('Maximum safe significant wave height in meters. Default 2.0.'),
      },
      annotations: { title: 'Assess offshore wave risk', ...RO },
    },
    wrap((a: any) => assessOffshoreWaveRisk(fetchText, a))
  );

  return server;
}
