# Open-Meteo marine waves MCP

Live marine wave forecasts, primary swell metrics, sea surface temperature, ocean currents, and offshore wave risk from `marine-api.open-meteo.com` over Model Context Protocol (MCP). Maritime logistics planners, offshore wind operators, and coastal analysts can query 7-day ocean forecasts with zero API keys and zero sign-up. It works right away.

## Hosted endpoint

Point any Streamable HTTP MCP client at the free hosted Cloudflare Worker endpoint.

```text
https://open-meteo-marine-waves-mcp.lipmichal.workers.dev/mcp
```

## Available tools

| Tool | Purpose |
| --- | --- |
| `get_marine_wave_forecast` | Fetch hourly and daily significant wave height, direction, and period |
| `get_swell_conditions` | Retrieve hourly primary swell height, direction, period, and wind waves |
| `get_sea_surface_temperature` | Query hourly sea surface temperature in degrees Celsius with min, mean, and max |
| `get_ocean_currents` | Inspect hourly ocean current velocity in km/h and knots with flow direction |
| `assess_offshore_wave_risk` | Score offshore operational wave risk, Douglas sea state, and safe operating hours |

## Client configuration

Add the remote URL to Claude Desktop, Cursor, or VS Code MCP settings.

```json
{
  "mcpServers": {
    "open-meteo-marine-waves": {
      "url": "https://open-meteo-marine-waves-mcp.lipmichal.workers.dev/mcp"
    }
  }
}
```

## Run locally over stdio

You can also run this server locally on Node 20 or newer over stdio.

```bash
npm install
npm run build
npm start
```

## Compliance and reliability

Every upstream call to `marine-api.open-meteo.com` uses a clear `User-Agent` header (`mcpstamp-openmeteomarine/1.0 (hello@mcpstamp.com)`). Cloudflare edge caching applies strictly to HTTP 2xx answers, so transient upstream errors don't get stuck in cache. All five tools declare read-only, non-destructive, idempotent, open-world annotations, and the Worker negotiates protocol version `2026-07-28` cleanly down to `2025-11-25`.

## More MCP Servers and Readiness Check

This server belongs to the public MCP directory maintained by MCPStamp and Zovo.

- [Free live-data MCP directory](https://www.mcpstamp.com/free-servers/) with hosted keyless endpoints and client setup guides.
- [Free MCP readiness checker](https://www.mcpstamp.com/check/) to score any MCP server for Claude, ChatGPT, and registry submission.
- [MCP Readiness Audit ($490)](https://www.mcpstamp.com/services/#audit) for teams shipping a production server who want a hands-on security, schema, and store review.
- [Zovo Pro MCP Bundle ($39 one-time)](https://mcp.zovo.one/buy/bundle?src=gh.open-meteo-marine-waves-mcp) with hosted commercial servers and priority endpoints.
