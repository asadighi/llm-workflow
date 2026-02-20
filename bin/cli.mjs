#!/usr/bin/env node

import { promises as fs } from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BLUEPRINT_DIR = path.resolve(__dirname, "..", "blueprint");

// ── colors ──────────────────────────────────────────────────
const c = {
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  cyan: (s) => `\x1b[36m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
};

// ── helpers ─────────────────────────────────────────────────
function banner() {
  console.log();
  console.log(c.cyan(c.bold("  ┌──────────────────────────────────────────┐")));
  console.log(c.cyan(c.bold("  │        llm-workflow · init                │")));
  console.log(c.cyan(c.bold("  │   LLM-driven project bootstrapper       │")));
  console.log(c.cyan(c.bold("  └──────────────────────────────────────────┘")));
  console.log();
}

function ok(msg) {
  console.log(`  ${c.green("✔")} ${msg}`);
}
function info(msg) {
  console.log(`    ${c.dim(msg)}`);
}
function warn(msg) {
  console.log(`  ${c.yellow("⚠")} ${msg}`);
}
function err(msg) {
  console.log(`  ${c.red("✖")} ${msg}`);
}

function ask(rl, question, fallback) {
  return new Promise((resolve) => {
    rl.question(`  ${question}`, (answer) => {
      resolve(answer.trim() || fallback || "");
    });
  });
}

// ── copy directory recursively ──────────────────────────────
async function copyDir(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === ".DS_Store") continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyDir(srcPath, destPath);
    } else {
      await fs.copyFile(srcPath, destPath);
    }
  }
}

// ── count blueprint files ───────────────────────────────────
async function countFiles(dir) {
  let count = 0;
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === ".DS_Store") continue;
    if (entry.isDirectory()) {
      count += await countFiles(path.join(dir, entry.name));
    } else {
      count++;
    }
  }
  return count;
}

// ── parse args ──────────────────────────────────────────────
function parseArgs(args) {
  const parsed = { command: "init", dir: null, yes: false, blueprintOnly: false };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "init") {
      parsed.command = "init";
    } else if (arg === "--yes" || arg === "-y") {
      parsed.yes = true;
    } else if (arg === "--blueprint-only") {
      parsed.blueprintOnly = true;
    } else if (arg === "--dir" || arg === "-d") {
      parsed.dir = args[++i];
    } else if (arg === "--help" || arg === "-h") {
      parsed.command = "help";
    } else if (arg === "--version" || arg === "-v") {
      parsed.command = "version";
    } else if (!arg.startsWith("-") && parsed.command === "init" && !parsed.dir) {
      parsed.dir = arg;
    }
  }

  return parsed;
}

function printHelp() {
  console.log(`
  ${c.bold("Usage:")} npx llm-workflow [command] [options]

  ${c.bold("Commands:")}
    init [dir]           Set up llm-workflow in a project (default command)

  ${c.bold("Options:")}
    -d, --dir <path>     Target directory (default: current directory)
    -y, --yes            Skip prompts, use defaults
    --blueprint-only     Copy only the blueprint/ prompt library
    -h, --help           Show this help
    -v, --version        Show version

  ${c.bold("Examples:")}
    ${c.dim("npx llm-workflow")}                       ${c.dim("# interactive setup in current dir")}
    ${c.dim("npx llm-workflow init ./my-project")}     ${c.dim("# setup in specific directory")}
    ${c.dim("npx llm-workflow init -y")}               ${c.dim("# non-interactive, full scaffold")}
    ${c.dim("npx llm-workflow --blueprint-only")}      ${c.dim("# just copy the prompt library")}
`);
}

// ── main ────────────────────────────────────────────────────
async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.command === "help") {
    printHelp();
    process.exit(0);
  }

  if (args.command === "version") {
    const pkg = JSON.parse(
      await fs.readFile(path.resolve(__dirname, "..", "package.json"), "utf-8")
    );
    console.log(pkg.version);
    process.exit(0);
  }

  // Verify blueprint directory exists
  try {
    await fs.access(BLUEPRINT_DIR);
  } catch {
    err("blueprint/ folder not found. Make sure the package is installed correctly.");
    process.exit(1);
  }

  banner();

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  try {
    // ── target directory ──
    let targetDir;
    if (args.dir) {
      targetDir = path.resolve(args.dir);
    } else if (args.yes) {
      targetDir = process.cwd();
    } else {
      const input = await ask(rl, `Target directory ${c.dim("(default: .)")}: `, ".");
      targetDir = path.resolve(input);
    }

    // ── scaffold choice ──
    let scaffoldChoice;
    if (args.blueprintOnly) {
      scaffoldChoice = "2";
    } else if (args.yes) {
      scaffoldChoice = "1";
    } else {
      console.log();
      console.log(`  ${c.bold("What would you like to set up?")}`);
      console.log();
      console.log(`  ${c.green("1)")} Full scaffold — blueprint/ + initial folder structure`);
      info("(spec/, tasks/, workflow/, architecture/, docs/)");
      console.log();
      console.log(`  ${c.green("2)")} Blueprint only — just the prompt library`);
      console.log();
      scaffoldChoice = await ask(rl, `Choose ${c.dim("(1/2, default: 1)")}: `, "1");
    }

    console.log();

    // ── check for existing blueprint ──
    const blueprintDest = path.join(targetDir, "blueprint");
    try {
      await fs.access(blueprintDest);
      if (!args.yes) {
        const overwrite = await ask(rl, `${c.yellow("⚠")} blueprint/ already exists. Overwrite? ${c.dim("(y/N)")}: `, "N");
        if (!/^[Yy]$/.test(overwrite)) {
          console.log("  Aborted.");
          process.exit(0);
        }
      }
      await fs.rm(blueprintDest, { recursive: true });
    } catch {
      // doesn't exist, that's fine
    }

    // ── create target ──
    await fs.mkdir(targetDir, { recursive: true });

    // ── copy blueprint ──
    await copyDir(BLUEPRINT_DIR, blueprintDest);
    const fileCount = await countFiles(blueprintDest);
    ok(`Copied blueprint/ (${fileCount} files)`);

    // ── create folder structure ──
    if (scaffoldChoice === "1") {
      console.log();
      console.log(`  ${c.bold("Creating initial folder structure")}`);

      const folders = [
        ["spec", "project specification (generated by LLM)"],
        ["tasks", "milestone & task tracking (generated by LLM)"],
        ["workflow", "execution workflow prompts (generated by LLM)"],
        ["architecture", "system architecture docs (generated by LLM)"],
        ["docs", "logging, fixtures, evals standards (generated by LLM)"],
      ];

      for (const [folder, desc] of folders) {
        const folderPath = path.join(targetDir, folder);
        await fs.mkdir(folderPath, { recursive: true });
        await fs.writeFile(path.join(folderPath, ".gitkeep"), "");
        info(`${folder}/ — ${desc}`);
      }

      // manual-fixtures with README
      const fixturesPath = path.join(targetDir, "manual-fixtures");
      await fs.mkdir(fixturesPath, { recursive: true });
      await fs.writeFile(
        path.join(fixturesPath, "README.md"),
        `# manual fixtures

This folder contains curated JSON fixtures for testing LLM outputs.

## naming convention

- \`{domain}_{function}_{scenario}_input.json\`
- \`{domain}_{function}_{scenario}_expected.json\`

## rules

- Fixtures must be minimal (only fields that matter)
- Fixtures must be schema-validated in tests
- Avoid real PII (use synthetic values)
- Include at minimum: happy path, ambiguity, invalid input, edge case

See \`blueprint/07-FIXTURES_AND_EVAL_STANDARD.md\` for the full standard.
`
      );
      info("manual-fixtures/ — test fixtures for LLM outputs");
    }

    // ── next steps ──
    console.log();
    console.log(c.cyan(c.bold("  ┌──────────────────────────────────────────┐")));
    console.log(c.cyan(c.bold("  │            Setup complete!               │")));
    console.log(c.cyan(c.bold("  └──────────────────────────────────────────┘")));
    console.log();
    console.log(`  ${c.bold("Next steps:")}`);
    console.log();
    console.log(`  ${c.green("1.")} Open your project in an LLM-enabled editor (Cursor, etc.)`);

    const relPath = path.relative(process.cwd(), targetDir) || ".";
    if (relPath !== ".") {
      info(`cd ${relPath}`);
    }

    console.log();
    console.log(`  ${c.green("2.")} Start a new LLM session and paste the bootstrap interview:`);
    info("Copy the contents of blueprint/00-BOOTSTRAP_INTERVIEW_PROMPT.md");
    console.log();
    console.log(`  ${c.green("3.")} Answer the interview questions (domain, stack, constraints)`);
    info("The LLM will adapt to your existing setup — monorepo, single project, or existing codebase");
    console.log();
    console.log(`  ${c.green("4.")} Say ${c.bold('"generate the scaffold now"')} to generate your project system`);
    console.log();
    console.log(`  ${c.green("5.")} Use ${c.bold("blueprint/09-ITERATION_WORKFLOWS.md")} for daily prompts`);
    console.log();
    info("Full guide: blueprint/README.md");
    console.log();
  } finally {
    rl.close();
  }
}

main().catch((e) => {
  err(e.message);
  process.exit(1);
});

