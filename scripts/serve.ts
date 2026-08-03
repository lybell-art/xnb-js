/**
 * Статический сервер с диагностикой импортов
 */

const PORT = 8000;

const rootUrl = new URL("../demo", import.meta.url);
let ROOT = rootUrl.pathname;
if (Deno.build.os === "windows" && ROOT.startsWith("/")) {
  ROOT = ROOT.slice(1);
}
try { ROOT = decodeURIComponent(ROOT); } catch { /* ignore */ }

console.log(`📂 Serving: ${ROOT}`);

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
  ".map": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};

async function handleRequest(req: Request): Promise<Response> {
  const url = new URL(req.url);
  let filepath = decodeURIComponent(url.pathname);
  
  console.log(`📥 ${req.method} ${filepath}`);
  
  if (filepath.includes("..")) {
    return new Response("Forbidden", { status: 403 });
  }
  
  if (filepath === "/" || filepath === "") {
    filepath = "/index.html";
  }
  
  const fullPath = ROOT + filepath.replace(/\//g, Deno.build.os === "windows" ? "\\" : "/");
  
  try {
    const stat = await Deno.stat(fullPath);
    
    if (stat.isDirectory) {
      const indexPath = fullPath + (Deno.build.os === "windows" ? "\\" : "/") + "index.html";
      try {
        const indexStat = await Deno.stat(indexPath);
        if (indexStat.isFile) {
          return serveFile(indexPath, indexStat);
        }
      } catch { /* no index */ }
      return new Response("Directory listing not allowed", { status: 403 });
    }
    
    // ДИАГНОСТИКА: для .js файлов показываем первые импорты
    if (filepath.endsWith(".js") || filepath.endsWith(".mjs")) {
      const content = await Deno.readTextFile(fullPath);
      const imports = content.match(/import\s+.*\s+from\s+["'][^"']+["']/g) || [];
      const bareImports = imports.filter(i => {
        const specifier = i.match(/from\s+["']([^"']+)["']/)?.[1] || "";
        return !specifier.startsWith("./") && !specifier.startsWith("../") && !specifier.startsWith("http");
      });
      
      if (bareImports.length > 0) {
        console.log(`\n⚠️  BAR IMPORTS in ${filepath}:`);
        bareImports.forEach(i => console.log(`   ${i.trim()}`));
        
        // Показываем первые 500 символов файла для контекста
        console.log(`\n📄 First 500 chars of ${filepath}:`);
        console.log(content.substring(0, 500));
        console.log("---\n");
      }
    }
    
    return serveFile(fullPath, stat);
    
  } catch (err) {
    if (err instanceof Deno.errors.NotFound) {
      console.log(`❌ Not Found: ${filepath}`);
      return new Response("Not Found", { status: 404 });
    }
    console.error(`❌ Error: ${err instanceof Error ? err.message : String(err)}`);
    return new Response("Internal Server Error", { status: 500 });
  }
}

function serveFile(filePath: string, stat: Deno.FileInfo): Response {
  const ext = filePath.match(/\.[^.]+$/)?.[0] || "";
  const contentType = MIME_TYPES[ext] || "application/octet-stream";
  
  const file = Deno.openSync(filePath, { read: true });
  
  return new Response(file.readable, {
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(stat.size),
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-cache",
    },
  });
}

console.log(`\n🚀 http://localhost:${PORT}/\n`);

Deno.serve({ port: PORT }, async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Access-Control-Allow-Headers": "*",
      },
    });
  }
  return handleRequest(req);
});