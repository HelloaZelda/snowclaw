#!/usr/bin/env node

import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import module from "node:module";
import path from "node:path";
import { createRequire } from "node:module";

const proxyUrl =
  process.env.OPENCLAW_HTTP_PROXY ??
  process.env.HTTPS_PROXY ??
  process.env.HTTP_PROXY ??
  process.env.ALL_PROXY;

if (proxyUrl) {
  try {
    const undici = await import("undici");
    const dispatcher = new undici.ProxyAgent(proxyUrl);
    undici.setGlobalDispatcher(dispatcher);
  } catch (error) {
    process.stderr.write(
      `[openclaw] Failed to configure HTTP proxy: ${error?.message ?? "unknown error"}\n`,
    );
  }
  try {
    const proxyAgentModulePath = findProxyAgentModule();
    if (!proxyAgentModulePath) {
      process.stderr.write(
        "[openclaw] Proxy agent module not found; socket proxy may be unavailable.\n",
      );
    } else {
      const require = createRequire(import.meta.url);
      const { ProxyAgent } = require(proxyAgentModulePath);
      const agent = new ProxyAgent(proxyUrl);
      http.globalAgent = agent;
      https.globalAgent = agent;
    }
  } catch (error) {
    process.stderr.write(
      `[openclaw] Failed to configure socket proxy: ${error?.message ?? "unknown error"}\n`,
    );
  }
}

// https://nodejs.org/api/module.html#module-compile-cache
if (module.enableCompileCache && !process.env.NODE_DISABLE_COMPILE_CACHE) {
  try {
    module.enableCompileCache();
  } catch {
    // Ignore errors
  }
}

await import("./dist/entry.js");

function findProxyAgentModule() {
  try {
    const pnpmRoot = path.join(process.cwd(), "node_modules", ".pnpm");
    const entries = fs.readdirSync(pnpmRoot, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (!entry.name.startsWith("proxy-agent@")) continue;
      const candidate = path.join(
        pnpmRoot,
        entry.name,
        "node_modules",
        "proxy-agent",
      );
      if (fs.existsSync(candidate)) return candidate;
    }
  } catch {
    // best effort
  }
  return null;
}
