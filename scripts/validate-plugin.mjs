#!/usr/bin/env node
// Lightweight structural check for the Cursor / Grok Build plugin packaging
// in this single-plugin repository (no marketplace.json).

import { promises as fs } from "node:fs";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const errors = [];
const warnings = [];
const pluginNamePattern = /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/;

function err(message) {
  errors.push(message);
}
function warn(message) {
  warnings.push(message);
}

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function readJson(p, label) {
  let raw;
  try {
    raw = await fs.readFile(p, "utf8");
  } catch {
    err(`${label} missing: ${p}`);
    return null;
  }
  try {
    return JSON.parse(raw);
  } catch (e) {
    err(`${label} invalid JSON (${p}): ${e.message}`);
    return null;
  }
}

function parseFrontmatter(content) {
  const normalized = content.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) return null;
  const end = normalized.indexOf("\n---\n", 4);
  if (end === -1) return null;
  const fields = {};
  for (const line of normalized.slice(4, end).split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const i = line.indexOf(":");
    if (i === -1) continue;
    fields[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return fields;
}

const manifest = await readJson(
  path.join(root, ".cursor-plugin", "plugin.json"),
  "plugin manifest"
);
if (manifest) {
  if (typeof manifest.name !== "string" || !pluginNamePattern.test(manifest.name)) {
    err('plugin.json "name" must be lowercase kebab-case');
  }
  for (const field of ["version", "description", "license", "repository", "logo"]) {
    if (!manifest[field]) err(`plugin.json missing "${field}"`);
  }
  if (!manifest.author?.name) err('plugin.json missing "author.name"');
  if (!Array.isArray(manifest.keywords) || manifest.keywords.length === 0) {
    err('plugin.json missing "keywords"');
  }
  // The manifest version is what the marketplace lists, and nothing
  // re-syncs it at publish time, so it must track package.json exactly.
  const pkg = await readJson(path.join(root, "package.json"), "package.json");
  if (pkg?.version && manifest.version && manifest.version !== pkg.version) {
    err(`plugin.json version ${manifest.version} != package.json version ${pkg.version}`);
  }
  if (manifest.logo && !(await exists(path.join(root, manifest.logo)))) {
    err(`logo path missing: ${manifest.logo}`);
  }
  if (manifest.mcpServers) {
    const mcpPath =
      typeof manifest.mcpServers === "string"
        ? path.join(root, manifest.mcpServers)
        : null;
    if (mcpPath && !(await exists(mcpPath))) {
      err(`mcpServers path missing: ${manifest.mcpServers}`);
    }
  }
}

const mcp = await readJson(path.join(root, "mcp.json"), "mcp.json");
if (mcp) {
  const servers = mcp.mcpServers;
  if (!servers || typeof servers !== "object" || Array.isArray(servers)) {
    err("mcp.json must contain an mcpServers object");
  } else {
    for (const [name, cfg] of Object.entries(servers)) {
      if (!cfg || typeof cfg !== "object") {
        err(`mcpServers.${name} must be an object`);
        continue;
      }
      if (cfg.url) {
        if (typeof cfg.url !== "string" || !cfg.url.startsWith("https://")) {
          err(`mcpServers.${name}.url must be https://`);
        }
      } else if (!cfg.command) {
        err(`mcpServers.${name} needs url or command`);
      }
    }
  }
}

const skillPath = path.join(root, "skills", "tc39-spec", "SKILL.md");
if (!(await exists(skillPath))) {
  err("skills/tc39-spec/SKILL.md missing");
} else {
  const content = await fs.readFile(skillPath, "utf8");
  const fm = parseFrontmatter(content);
  if (!fm) err("skill missing YAML frontmatter");
  else {
    if (!fm.name) err('skill frontmatter missing "name"');
    if (!fm.description) err('skill frontmatter missing "description"');
  }
}

const developerMcp = path.join(root, ".mcp.json");
if (!(await exists(developerMcp))) {
  warn(".mcp.json missing — contributors expect local stdio wiring");
}

if (warnings.length) {
  console.log("Warnings:");
  for (const w of warnings) console.log(`- ${w}`);
  console.log("");
}

if (errors.length) {
  console.error("Plugin validation failed:");
  for (const e of errors) console.error(`- ${e}`);
  process.exit(1);
}

console.log("Plugin validation passed.");
