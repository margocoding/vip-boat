import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const project = fileURLToPath(new URL("../", import.meta.url));
const checksum = "0332350328ce3798402fa8030ed1559380c4fdf742ed27f019059c43c4917b77";
const work = await mkdtemp(join(tmpdir(), "rentmarine-media-"));
try {
  const archive = join(work, "site-media-v1.tar");
  const token = process.env.GH_TOKEN || execFileSync("git", ["credential", "fill"], {
    cwd: project, input: "protocol=https\nhost=github.com\n\n", encoding: "utf8",
  }).match(/^password=(.+)$/m)?.[1];
  if (!token) throw Error("Sign in to GitHub or set GH_TOKEN to read release assets.");
  const response = await fetch("https://api.github.com/repos/margocoding/vip-boat/releases/assets/951486964", {
    headers: { Authorization: "Bearer " + token, Accept: "application/octet-stream" },
  });
  if (!response.ok || !response.body) throw Error("Media download failed: " + response.status);
  await pipeline(response.body, createWriteStream(archive));
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(archive)) hash.update(chunk);
  if (hash.digest("hex") !== checksum) throw Error("Media checksum mismatch");
  execFileSync("tar", ["-xf", archive, "-C", work], { stdio: "inherit" });
  await cp(join(work, "public/media"), join(project, "public/media"), { recursive: true, force: false });
} finally {
  await rm(work, { recursive: true, force: true });
}

