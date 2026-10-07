import { spawnSync } from "node:child_process";
export function npmCommand(args, options = {}) {
  const cli = process.env.npm_execpath;
  if (!cli) throw new Error("Run this check through its npm script so npm_execpath is available.");
  return spawnSync(process.execPath, [cli, ...args], {
    encoding: "utf8",
    ...options,
    shell: false,
  });
}
