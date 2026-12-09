import {
  bufferToContent,
  bufferToXnb,
  fileMapper,
  packJsonToBinary,
  unpackToXnbData,
  XnbData,
} from "../packages/xnb/src/mod.ts";
import {
  extractFileName,
  makeHeader,
} from "../packages/xnb/src/files/index.ts";

// ---------- мини-раннер ----------

type TestFn = () => void | Promise<void>;
const tests: Array<{ name: string; fn: TestFn }> = [];
const test = (name: string, fn: TestFn) => tests.push({ name, fn });

function assert(cond: unknown, msg = "assertion failed"): asserts cond {
  if (!cond) throw new Error(msg);
}

function assertEquals(actual: unknown, expected: unknown, msg?: string) {
  if (actual !== expected) {
    throw new Error(
      msg ??
        `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}

async function assertThrows(fn: () => unknown, msgIncludes?: string) {
  try {
    await fn();
  } catch (e) {
    if (
      msgIncludes && !(e instanceof Error && e.message.includes(msgIncludes))
    ) {
      throw new Error(`expected error containing "${msgIncludes}", got: ${e}`);
    }
    return;
  }
  throw new Error(
    `expected throw${
      msgIncludes ? ` ("${msgIncludes}")` : ""
    }, but nothing was thrown`,
  );
}

// ---------- fileMapper ----------

test("fileMapper: группирует файлы по базовому имени", () => {
  const result = fileMapper([
    { name: "a.png", data: new Uint8Array([1, 2]) },
    { name: "a.json", data: "{}" },
  ]);
  assert("a" in result);
  assert("png" in result.a);
  assert("json" in result.a);
});

test("fileMapper: добавляет автогенерированный json-заголовок для файлов без json/yaml", () => {
  const result = fileMapper([{ name: "tex.png", data: new Uint8Array([0]) }]);
  assert(
    typeof result.tex.json === "string",
    "ожидался сгенерированный header",
  );
  const header = JSON.parse(result.tex.json);
  assertEquals(header.header.target, "w");
  assertEquals(header.content.export, "tex.png");
});

test("fileMapper: не добавляет header, если json уже есть", () => {
  const custom = JSON.stringify({ header: {}, readers: [], content: {} });
  const result = fileMapper([
    { name: "b.png", data: new Uint8Array([0]) },
    { name: "b.json", data: custom },
  ]);
  assertEquals(result.b.json, custom);
});

test("fileMapper: пропускает файлы без расширения", () => {
  const result = fileMapper([{ name: "noext", data: 1 }]);
  assertEquals(Object.keys(result).length, 0);
});

// ---------- makeHeader / extractFileName ----------

test("makeHeader: png → Texture2DReader и format=0", () => {
  const h = JSON.parse(makeHeader("img.png"));
  assert(h.readers[0].type.includes("Texture2DReader"));
  assertEquals(h.content.format, 0);
});

test("extractFileName: разделяет имя и расширение", () => {
  assertEquals(extractFileName("dir/file.xnb")[0], "dir/file");
  assertEquals(extractFileName("dir/file.xnb")[1], "xnb");
});

// ---------- bufferToXnb: негативные кейсы ----------

test("bufferToXnb: бросает на неверной сигнатуре", async () => {
  const bad = new TextEncoder().encode("NOPE....").buffer as ArrayBuffer;
  await assertThrows(() => bufferToXnb(bad), "XNB");
});

test("bufferToXnb: бросает на пустом буфере", async () => {
  await assertThrows(() => bufferToXnb(new ArrayBuffer(0)));
});

test("bufferToXnb: бросает на обрезанном валидном буфере", async () => {
  // валидная сигнатура, но файл обрезан → fileSize не сойдётся
  const buf =
    new Uint8Array([0x58, 0x4e, 0x42, 0x77, 0x05, 0x00, 0xff, 0xff]).buffer;
  await assertThrows(() => bufferToXnb(buf));
});

// ---------- round-trip ----------

// Минимальный JSON для XnbConverter.convert.
// ВНИМАНИЕ: имя ридера должно совпадать с регистрацией в PluginRegistry.
// Если тест падает с "Unknown reader type" — подставить точное имя оттуда.
const STRING_READER = "Microsoft.Xna.Framework.Content.StringReader";

const sampleJson = {
  header: { target: "w", formatVersion: 5, hidef: false, compressed: 0 },
  readers: [{ type: STRING_READER, version: 0 }],
  content: "hello xnb",
};

test("round-trip: packJsonToBinary → bufferToXnb", () => {
  const buffer = packJsonToBinary(sampleJson);
  assert(buffer.byteLength > 10, "буфер подозрительно мал");

  // сигнатура
  assertEquals(new TextDecoder().decode(new Uint8Array(buffer, 0, 3)), "XNB");

  const xnb = bufferToXnb(buffer);
  assert(xnb instanceof XnbData);
  assertEquals(xnb.header.target, "w");
  assertEquals(xnb.header.formatVersion, 5);
  assertEquals(xnb.readers.length, 1);
  assertEquals(xnb.readers[0].type, STRING_READER);
});

test("round-trip: bufferToContent возвращает XnbContent", () => {
  const buffer = packJsonToBinary(sampleJson);
  const xnbContent = bufferToContent(buffer);

  assert(xnbContent.content !== undefined);
});

test("round-trip: unpackToXnbData принимает Uint8Array", async () => {
  const buffer = packJsonToBinary(sampleJson);
  const result = await unpackToXnbData(new Uint8Array(buffer));
  assert(
    !(result instanceof Error),
    `unpackToXnbData вернул ошибку: ${result}`,
  );
  assertEquals(result.header.formatVersion, 5);
});

// ---------- запуск ----------

let passed = 0;
let failed = 0;

for (const { name, fn } of tests) {
  try {
    await fn();
    passed++;
    console.log(`  ok    ${name}`);
  } catch (e) {
    failed++;
    console.error(
      `  FAIL  ${name}\n        ${e instanceof Error ? e.message : e}`,
    );
  }
}

console.log(`\n${passed} passed, ${failed} failed, ${tests.length} total`);
if (failed > 0) Deno.exit(1);
