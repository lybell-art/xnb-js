import { existsSync } from "@std/fs/exists";
import * as path from "@std/path";
import type { UnpackDirOptions, FileData } from "./types.ts";
import { compilePatterns, collectXnbFiles } from "./utils.ts";
import { unpackFileSync } from "./unpack_file.ts";
import { Logger } from "@lijspoop/xnb-utils";

interface WorkerTask {
  filePath: string;
  data: Uint8Array<ArrayBuffer>;
  readTime: number;
  options: Record<string, unknown>;
}

function createWorkerPool(workerCount: number, workerScript: string, plugins?: any) {
  const workers: Worker[] = [];
  const busyMap = new WeakMap<Worker, boolean>();
  const taskQueue: WorkerTask[] = [];

  for (let i = 0; i < workerCount; i++) {
    const worker = new Worker(workerScript, { type: "module" });
    busyMap.set(worker, false);
    worker.postMessage({
      type: 'init',
      plugins,
    });
    workers.push(worker);
  }

  const dispatchTask = (task: WorkerTask) => {
    const idleWorker = workers.find((w) => !busyMap.get(w));
    if (idleWorker) {
      busyMap.set(idleWorker, true);
      idleWorker.postMessage(task, [task.data.buffer as ArrayBuffer]);
    } else {
      taskQueue.push(task);
    }
  };

  return { workers, busyMap, taskQueue, dispatchTask };
}

function waitForWorkersIdle(
  workers: Worker[],
  busyMap: WeakMap<Worker, boolean>,
  taskQueue: unknown[],
): Promise<void> {
  return new Promise<void>((resolve) => {
    const check = () => {
      if (taskQueue.length === 0 && workers.every((w) => !busyMap.get(w))) {
        resolve();
      } else {
        setTimeout(check, 10);
      }
    };
    check();
  });
}

export async function unpackDir(
  folderPath: string,
  options?: UnpackDirOptions,
): Promise<(FileData<unknown>)[]> {

  const tTotalStart = performance.now();
  const log = new Logger(options?.logLevel ?? "silent");

  const callerDir = path.dirname(path.fromFileUrl(Deno.mainModule));
  folderPath = path.resolve(callerDir, folderPath);

  if (!existsSync(folderPath)) {
    throw new Error(`Папка не существует: ${folderPath}`);
  }

  const tCollectStart = performance.now();
  const xnbFiles = collectXnbFiles(folderPath);
  const tCollect = performance.now() - tCollectStart;
  const total = xnbFiles.length;

  log.info(`🔍 Найдено ${total} .xnb файлов за ${tCollect.toFixed(1)}ms`);

  const baseOutput = path.resolve(callerDir, options?.output ?? "./unpacked");
  const rootDir = (options?.preserveRoot ?? true)
    ? path.join(baseOutput, path.basename(folderPath))
    : baseOutput;

  const compiledInclude = compilePatterns(options?.include);
  const compiledExclude = compilePatterns(options?.exclude);

  const successful: FileData<unknown>[] = [];
  const allTimings: Record<string, number[]> = {
    read: [],
    parse: [],
    convert: [],
    total: [],
  };

  const workerScript = new URL("./unpack_worker.ts", import.meta.url).href;
  const workerCount = Math.min(
    options?.pool ?? navigator.hardwareConcurrency ?? 4,
    total,
  );

  const { workers, busyMap, taskQueue, dispatchTask } = createWorkerPool(workerCount, workerScript, options?.plugins);

  // Базовые опции без output (output будет добавлен для каждого файла)
  const baseOptions: Record<string, unknown> = {
    types: options?.types,
    pako: options?.pako,
    outputRelative: options?.outputRelative,
    overwrite: options?.overwrite,
    outputMode: options?.outputMode ?? "disk",
    logLevel: options?.logLevel,
    plugins: options?.plugins,
  };

  let processedFiles = 0;

  const handleMessage = (ev: MessageEvent) => {
    if (ev.data?.type === 'init-done') return;
    const { filePath, result, error, skipped } = ev.data;
    
    const worker = ev.target as Worker;

    if (error) {
      log.error(`Ошибка в ${filePath}:`, error);
    } else if (result) {
      successful.push(result);
      if (result.timings) {
        allTimings.read.push(result.timings.read ?? 0);
        allTimings.parse.push(result.timings.parse ?? 0);
        allTimings.convert.push(result.timings.convert ?? 0);
        allTimings.total.push(result.timings.total ?? 0);
      }
    }

    processedFiles++;
    options?.onProgress?.(
      result
        ? {
            path: result.path,
            type: result.type,
            content: result.content,
            rawContent: result.rawContent,
          }
        : undefined,
      filePath,
      processedFiles,
      total,
    );

    busyMap.set(worker, false);
    if (taskQueue.length > 0) {
      const nextTask = taskQueue.shift()!;
      dispatchTask(nextTask);
    }
  };

  const handleError = (err: ErrorEvent) => {
    log.error("Ошибка в воркере:", err.message);
    const worker = err.target as Worker;
    busyMap.set(worker, false);
    if (taskQueue.length > 0) {
      const nextTask = taskQueue.shift()!;
      dispatchTask(nextTask);
    }
  };

  workers.forEach((w) => {
    w.onmessage = handleMessage;
    w.onerror = handleError;
  });

  const readAndDispatch = async () => {
    let readIndex = 0;
    const readConcurrency = Math.max(8, navigator.hardwareConcurrency ?? 8);
    const readPromises = Array.from(
      { length: Math.min(readConcurrency, total) },
      async () => {
        while (readIndex < total) {
          if (options?.signal?.aborted) break;
          const idx = readIndex++;
          const fp = xnbFiles[idx];
          const relative = path.relative(folderPath, fp);

          if (compiledInclude.hasPatterns && !compiledInclude.regexps.some((r) => r.test(relative))) {
            processedFiles++;
            options?.onProgress?.(undefined, fp, processedFiles, total);
            continue;
          }
          if (compiledExclude.hasPatterns && compiledExclude.regexps.some((r) => r.test(relative))) {
            processedFiles++;
            options?.onProgress?.(undefined, fp, processedFiles, total);
            continue;
          }

          const tRead = performance.now();
          try {
            const data = await Deno.readFile(fp);
            const readTime = performance.now() - tRead;
            const subDir = path.dirname(relative);
            const outDir = path.join(rootDir, subDir === "." ? "" : subDir);

            // Создаём полную копию опций с output для конкретного файла
            const fileOptions: Record<string, unknown> = { ...baseOptions,  };

            if (!options?.outputRelative) {
              fileOptions.output = outDir;
            }

            dispatchTask({
              filePath: fp,
              data,
              readTime,
              options: fileOptions,
            });
          } catch (err) {
            log.error(`Ошибка чтения ${fp}:`, err);
            processedFiles++;
            options?.onProgress?.(undefined, fp, processedFiles, total);
          }
        }
      },
    );
    await Promise.all(readPromises);
  };

  const initPromises = workers.map(worker =>
    new Promise<void>((resolve) => {
      const handler = (ev: MessageEvent) => {
        if (ev.data?.type === 'init-done') {
          worker.removeEventListener('message', handler);
          resolve();
        }
      };
      worker.addEventListener('message', handler);
    })
  );
await Promise.all(initPromises);

  await readAndDispatch();
  await waitForWorkersIdle(workers, busyMap, taskQueue);

  workers.forEach((w) => w.terminate());

  const tTotal = performance.now() - tTotalStart;
  const excluded = total - successful.length;
  log.info(`✅ Успешно обработано ${successful.length} из ${total - excluded} файлов${excluded > 0 ? ` (исключено ${excluded})` : ''}.`);
  log.info(`⏱️ Общее время unpackDir: ${tTotal.toFixed(1)}ms (сбор файлов: ${tCollect.toFixed(1)}ms)`);

  if (allTimings.read.length > 0) {
    const avg = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / arr.length;
    const min = (arr: number[]) => Math.min(...arr);
    const max = (arr: number[]) => Math.max(...arr);
    log.info(`⏱️ Статистика по этапам (ms) для ${allTimings.read.length} файлов:`);
    log.info(`   read    : min=${min(allTimings.read).toFixed(1)}, max=${max(allTimings.read).toFixed(1)}, avg=${avg(allTimings.read).toFixed(1)}`);
    log.info(`   parse   : min=${min(allTimings.parse).toFixed(1)}, max=${max(allTimings.parse).toFixed(1)}, avg=${avg(allTimings.parse).toFixed(1)}`);
    log.info(`   convert : min=${min(allTimings.convert).toFixed(1)}, max=${max(allTimings.convert).toFixed(1)}, avg=${avg(allTimings.convert).toFixed(1)}`);
    log.info(`   total   : min=${min(allTimings.total).toFixed(1)}, max=${max(allTimings.total).toFixed(1)}, avg=${avg(allTimings.total).toFixed(1)}`);
  }

  return successful;
}


/**
 * Синхронно распаковывает все .xnb файлы в указанной директории.
 */
export function unpackDirSync(
  folderPath: string,
  options?: UnpackDirOptions,
): (FileData<unknown>)[] {

  const tTotalStart = performance.now();
  const log = new Logger(options?.logLevel ?? "silent");

  const callerDir = path.dirname(path.fromFileUrl(Deno.mainModule));
  folderPath = path.resolve(callerDir, folderPath);

  if (!existsSync(folderPath)) {
    throw new Error(`Папка не существует: ${folderPath}`);
  }

  const tCollectStart = performance.now();
  const xnbFiles = collectXnbFiles(folderPath);
  const tCollect = performance.now() - tCollectStart;
  const total = xnbFiles.length;

  log.info(`🔍 Найдено ${total} .xnb файлов за ${tCollect.toFixed(1)}ms`);

  const baseOutput = path.resolve(callerDir, options?.output ?? "./unpacked");
  const rootDir = (options?.preserveRoot ?? true)
    ? path.join(baseOutput, path.basename(folderPath))
    : baseOutput;

  const compiledInclude = compilePatterns(options?.include);
  const compiledExclude = compilePatterns(options?.exclude);

  const successful: FileData<unknown>[] = [];
  const allTimings: Record<string, number[]> = {
    read: [],
    parse: [],
    convert: [],
    total: [],
  };

  for (let i = 0; i < total; i++) {
    if (options?.signal?.aborted) {
      log.info("⚠️ Обработка прервана сигналом AbortSignal");
      break;
    }

    const fp = xnbFiles[i];
    const relative = path.relative(folderPath, fp);

    if (compiledInclude.hasPatterns && !compiledInclude.regexps.some((r) => r.test(relative))) {
      options?.onProgress?.(undefined, fp, i + 1, total);
      continue;
    }
    if (compiledExclude.hasPatterns && compiledExclude.regexps.some((r) => r.test(relative))) {
      options?.onProgress?.(undefined, fp, i + 1, total);
      continue;
    }

    const subDir = path.dirname(relative);
    const outDir = path.join(rootDir, subDir === "." ? "" : subDir);

    const fileResult = unpackFileSync(fp, {
      ...options,
      output: options?.outputRelative ? undefined : outDir,
      outputRelative: options?.outputRelative,
      preserveRoot: false, // preserveRoot уже учтён в rootDir
    });

    if (fileResult) {
      successful.push(fileResult);
      allTimings.read.push(fileResult.timings.read);
      allTimings.parse.push(fileResult.timings.parse);
      allTimings.convert.push(fileResult.timings.convert);
      allTimings.total.push(fileResult.timings.total);
    }

    options?.onProgress?.(
      fileResult
        ? {
            path: fileResult.path,
            type: fileResult.type,
            content: fileResult.content,
            rawContent: fileResult.rawContent,
          }
        : undefined,
      fp,
      i + 1,
      total,
    );
  }

  const tTotal = performance.now() - tTotalStart;
  const excluded = total - successful.length;
  log.info(`✅ Успешно обработано ${successful.length} из ${total - excluded} файлов${excluded > 0 ? ` (исключено ${excluded})` : ''}.`);
  log.info(`⏱️ Общее время unpackDirSync: ${tTotal.toFixed(1)}ms (сбор файлов: ${tCollect.toFixed(1)}ms)`);

  if (allTimings.read.length > 0) {
    const avg = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / arr.length;
    const min = (arr: number[]) => Math.min(...arr);
    const max = (arr: number[]) => Math.max(...arr);
    log.info(`⏱️ Статистика по этапам (ms) для ${allTimings.read.length} файлов:`);
    log.info(`   read    : min=${min(allTimings.read).toFixed(1)}, max=${max(allTimings.read).toFixed(1)}, avg=${avg(allTimings.read).toFixed(1)}`);
    log.info(`   parse   : min=${min(allTimings.parse).toFixed(1)}, max=${max(allTimings.parse).toFixed(1)}, avg=${avg(allTimings.parse).toFixed(1)}`);
    log.info(`   convert : min=${min(allTimings.convert).toFixed(1)}, max=${max(allTimings.convert).toFixed(1)}, avg=${avg(allTimings.convert).toFixed(1)}`);
    log.info(`   total   : min=${min(allTimings.total).toFixed(1)}, max=${max(allTimings.total).toFixed(1)}, avg=${avg(allTimings.total).toFixed(1)}`);
  }

  return successful;
}