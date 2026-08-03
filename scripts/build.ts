import * as path from "@std/path";

const ROOT_DIR = path.dirname(path.dirname(path.fromFileUrl(import.meta.url)));
const PACKAGES_DIR = path.join(ROOT_DIR, "packages");
const OUTPUT_DIR = path.join(ROOT_DIR, "demo");

const OUTFILE = path.join(OUTPUT_DIR, "xnb.module.js");
const ENTRYPOINT = path.join(PACKAGES_DIR, "xnb", "src", "mod.ts");

await Deno.bundle({
 entrypoints: [ ENTRYPOINT ],
 minify: true,
 outputPath: OUTFILE,
 platform: 'browser',
 external: [ '@eemeli/yaml', 'pako' ]
});

console.log(OUTFILE)