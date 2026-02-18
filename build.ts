/**
 * Frontend build script using Bun.build()
 * Usage: bun run build.ts [--watch]
 */

import { watch } from "node:fs";
import { join } from "node:path";

const ROOT = import.meta.dir;
const isDev = process.argv.includes("--watch");

async function build(): Promise<boolean> {
  const result = await Bun.build({
    entrypoints: [join(ROOT, "src/client/index.tsx")],
    outdir: join(ROOT, "public"),
    target: "browser",
    format: "esm",
    naming: {
      entry: "app.[ext]",
      asset: "assets/[name]-[hash].[ext]",
    },
    minify: !isDev,
    sourcemap: isDev ? "inline" : "none",
    define: {
      "process.env.NODE_ENV": JSON.stringify(isDev ? "development" : "production"),
    },
  });

  if (!result.success) {
    console.error("Build failed:");
    for (const log of result.logs) {
      console.error(log);
    }
    return false;
  }

  const sizes = result.outputs.map(
    (o) => `  ${o.path.replace(ROOT + "/", "")} (${(o.size / 1024).toFixed(1)} KB)`,
  );
  console.log(`[build] Done:\n${sizes.join("\n")}`);
  return true;
}

const ok = await build();
if (!ok && !isDev) process.exit(1);

if (isDev) {
  console.log("[watch] Watching src/client/ for changes...");
  let timer: ReturnType<typeof setTimeout> | null = null;

  const watcher = watch(join(ROOT, "src/client"), { recursive: true }, () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      console.log("[watch] Rebuilding...");
      build();
    }, 100);
  });

  process.on("SIGINT", () => {
    watcher.close();
    process.exit(0);
  });
}
