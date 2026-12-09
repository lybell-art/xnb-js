import { Debug, XnbError } from '@lijspoop/xnb-utils';
import type { BufferReader, BufferWriter, ReaderResolver } from './index.ts';

import StdPlugin from '@lijspoop/xnb-plugin-std';

// ---------------------------------------------------------------------------
// Типы для функциональных ридеров и плагинов
// ---------------------------------------------------------------------------

/**
 * Интерфейс, который пользователи (и плагины) расширяют через `declare module`.
 * Ключи – упрощённые имена ридеров, значения – соответствующие ReaderDefinition.
 * Встроенные ридеры добавляются в отдельном файле `xnb-env.d.ts`.
 */
// deno-lint-ignore no-empty-interface -- наполняется через module augmentation из плагинов
export interface RegisteredReaders {}

// deno-lint-ignore no-empty-interface -- наполняется через module augmentation из плагинов
export interface RegisteredGenericReaders {}

/**
 * Базовая сигнатура ридера.
 */
export interface ReaderDefinitionBase<
	T = unknown,
	Async extends boolean = false,
> {
	/** Упрощённое имя типа */
	type: string;
	/** Является ли тип примитивом */
	isValueType?: boolean;
	/** Чтение значения */
	read(
		buffer: BufferReader,
		resolver: ReaderResolver,
	): Async extends false ? T : Promise<T>;
	/** Запись значения */
	write(buffer: BufferWriter, content: T, resolver: ReaderResolver): void;
	/** Список подтипов */
	parseTypeList?: () => string[];
	/** Полные имена ридеров (из заголовка XNB) */
	fullTypes?: string[];
	[key: string]: unknown;
}

export interface PluginDefinition {
	readers?: Record<string, ReaderDefinitionBase>;
	genericReaders?: Record<string, GenericReaderFactory>;
	schemes?: Record<string, Record<string, string | ReaderDefinitionBase>>;
	enums?: string[];
}

export interface ParsedGenericType {
	name: string;
	args: string[];
}

export function parseGenericTypeString(type: string): ParsedGenericType | null {
	const open = type.indexOf('<');
	if (open === -1) return null;
	const close = type.lastIndexOf('>');
	if (close !== type.length - 1) {
		throw new XnbError(`Invalid generic type string: ${type}`);
	}

	const name = type.slice(0, open);
	const argsStr = type.slice(open + 1, close);

	// Разделяем аргументы, учитывая вложенные '<', '>'
	const args: string[] = [];
	let depth = 0;
	let current = '';
	for (const ch of argsStr) {
		if (ch === ',' && depth === 0) {
			args.push(current.trim());
			current = '';
		} else {
			if (ch === '<') depth++;
			else if (ch === '>') depth--;
			current += ch;
		}
	}
	if (current.trim()) args.push(current.trim());
	if (depth !== 0) throw new XnbError(`Mismatched brackets in: ${type}`);
	return { name, args };
}

/**
 * Сигнатура для хранения generic-фабрик.
 * Конкретные аргументы и возвращаемые типы сохраняются
 * в исходных определениях фабрик.
 */
export type GenericReaderFactory = (
	...readers: never[]
) => unknown;

function isReaderDefinition(
	value: unknown,
): value is ReaderDefinitionBase {
	if (typeof value !== 'object' || value === null) return false;

	const record = value as Record<string, unknown>;

	return typeof record.type === 'string' &&
		typeof record.read === 'function' &&
		typeof record.write === 'function';
}

/**
 * Вызывает generic-фабрику после разрешения её аргументов.
 */
function invokeGenericFactory(
	factory: GenericReaderFactory,
	readers: ReaderDefinitionBase[],
): ReaderDefinitionBase {
	const invoke = factory as unknown as (
		...readers: ReaderDefinitionBase[]
	) => unknown;

	const result = invoke(...readers);

	if (!isReaderDefinition(result)) {
		throw new XnbError(
			'Generic reader factory returned an invalid reader definition',
		);
	}

	return result;
}

// ---------------------------------------------------------------------------
// Реестр плагинов
// ---------------------------------------------------------------------------

function parseClrGenericType(type: string): ParsedGenericType | null {
	const open = type.indexOf('[[');
	if (open === -1) return null;
	const close = type.lastIndexOf(']]');
	if (close !== type.length - 2) {
		throw new XnbError(`Invalid CLR generic type string: ${type}`);
	}

	const name = type.slice(0, open);
	const argsStr = type.slice(open + 2, close);

	const args: string[] = [];
	let depth = 0;
	let current = '';

	for (let i = 0; i < argsStr.length; i++) {
		const ch = argsStr[i];
		if (ch === ',' && depth === 0) {
			args.push(current.trim());
			current = '';
		} else {
			if (ch === '[') depth++;
			else if (ch === ']') {
				depth--;
				if (depth < 0) throw new XnbError(`Mismatched brackets in: ${type}`);
			}
			current += ch;
		}
	}
	if (current.trim()) args.push(current.trim());

	return { name, args };
}

export class PluginRegistry {
	private readers = new Map<string, ReaderDefinitionBase>();
	private genericReaders = new Map<string, GenericReaderFactory>();
	private schemes = new Map<string, Map<string, ReaderDefinitionBase>>();
	private enums = new Set<string>();
	private simpleIndex = new Map<string, ReaderDefinitionBase>();

	constructor() {
		this.registerBuiltInReaders();
	}

	// ---------------------------------------------------------------
	// Встроенные стандартные ридеры
	// ---------------------------------------------------------------

	private registerBuiltInReaders(): void {
		this.registerReaders(StdPlugin.readers);
		this.registerGenericReaders(StdPlugin.genericReaders);
	}

	// ---------------------------------------------------------------
	// Публичные методы регистрации
	// ---------------------------------------------------------------

	registerReaders(readers: Record<string, ReaderDefinitionBase>): void {
		for (const [key, def] of Object.entries(readers)) {
			const alreadyExists = this.readers.has(key);

			if (alreadyExists) {
				// // Для дубликатов можно дополнительно подсветить
				// console.warn(`[registerReaders] ⚠️ SKIPPED duplicate: "${key}"`);
				continue;
			}

			// Если не существует, регистрируем
			this.readers.set(key, def);

			if (def.fullTypes && Array.isArray(def.fullTypes)) {
				for (const fullType of def.fullTypes) {
					this.readers.set(fullType, def);
				}
			}

			if (def.type) {
				this.simpleIndex.set(def.type, def);
			}
		}
	}

	/** Зарегистрировать generic-фабрику по упрощённому имени */
	registerGenericReaders(generics: Record<string, GenericReaderFactory>): void {
		for (const [name, factory] of Object.entries(generics)) {
			this.genericReaders.set(name, factory);
		}
	}

	registerSchemes(
		schemes: Record<string, Record<string, string | ReaderDefinitionBase>>,
	): void {
		for (const [fullName, fields] of Object.entries(schemes)) {
			const map = new Map<string, ReaderDefinitionBase>();
			for (const [fieldName, typeRef] of Object.entries(fields)) {
				const resolved = typeof typeRef === 'string'
					? this.resolveSimple(typeRef)
					: typeRef;
				if (!resolved) {
					throw new XnbError(
						`Cannot resolve type "${typeRef}" for field "${fieldName}" in scheme "${fullName}"`,
					);
				}
				map.set(fieldName, resolved);
			}
			this.schemes.set(fullName, map);
		}
	}

	registerEnums(enums: string[]): void {
		for (const e of enums) this.enums.add(e);
	}

	// ---------------------------------------------------------------
	// Поиск
	// ---------------------------------------------------------------

	/**
	 * Разрешает тип (простой или generic) по полному имени.
	 * Используется везде, где нужно получить ReaderDefinitionBase.
	 */
	resolveType(fullType: string): ReaderDefinitionBase | undefined {
		// Сначала ищем как обычный ридер (прямое совпадение)
		const simple = this.resolveReader(fullType);
		if (simple) return simple;
		// Затем пробуем как generic-тип
		return this.resolveGenericReader(fullType);
	}

	/**
	 * Разрешает generic-ридер, принимая строку в одном из двух форматов:
	 * - упрощённый: Array\<String\>
	 * - полный CLR:  Microsoft.Xna.Framework.Content.ArrayReader[[System.String]]
	 */
	resolveGenericReader(typeString: string): ReaderDefinitionBase | undefined {
		let parsed = parseGenericTypeString(typeString);

		if (!parsed) {
			parsed = parseClrGenericType(typeString);
		}

		if (!parsed) return undefined;

		const factory = this.getGenericFactory(parsed.name);
		if (!factory) return undefined;

		const argReaders: ReaderDefinitionBase[] = [];

		for (const arg of parsed.args) {
			const reader = this.resolveType(arg);

			if (!reader) {
				throw new XnbError(
					`Cannot resolve all arguments of generic type "${typeString}"`,
				);
			}

			argReaders.push(reader);
		}

		return invokeGenericFactory(factory, argReaders);
	}

	/** Получить generic-фабрику */
	getGenericFactory(name: string): GenericReaderFactory | undefined {
		return this.genericReaders.get(name);
	}

	resolveReader(fullName: string): ReaderDefinitionBase | undefined {
		if (this.readers.has(fullName)) return this.readers.get(fullName);
		const shortName = fullName.split(',')[0].trim();
		if (this.readers.has(shortName)) return this.readers.get(shortName);

		// Если ни один простой ридер не найден, пробуем найти generic
		return this.resolveGenericReader(fullName);
	}

	resolveSimple(simpleType: string): ReaderDefinitionBase | undefined {
		return this.simpleIndex.get(simpleType);
	}

	getScheme(fullName: string): Map<string, ReaderDefinitionBase> | undefined {
		return this.schemes.get(fullName);
	}

	isEnum(fullName: string): boolean {
		return this.enums.has(fullName);
	}

	/** Упростить полное имя типа (аналог старого TypeReader.simplifyType) */
	simplifyType(fullType: string): string {
		if (fullType.endsWith('[]')) {
			const inner = this.simplifyType(fullType.slice(0, -2));
			return `Array<${inner}>`;
		}

		const def = this.resolveReader(fullType);
		if (def) return def.type;

		if (
			fullType.startsWith('Microsoft.Xna.Framework.Content.ReflectiveReader')
		) {
			const subtype = this.parseSubtypes(fullType)[0];
			if (this.getScheme(subtype)) {
				return `ReflectiveScheme<${subtype}>`;
			}
		}

		if (this.isEnum(fullType)) return 'Int32';

		throw new XnbError(`Non-implemented type: ${fullType}`);
	}

	parseSubtypes(type: string): string[] {
		const start = type.indexOf('`');
		if (start === -1) return [];
		const content = type.slice(start);
		const outer = this.removeExternBracket(content)[0];
		return this.removeExternBracket(outer);
	}

	getReaderTypeList(simpleType: string): (string | null)[] {
		const def = this.resolveSimple(simpleType);
		if (!def) throw new XnbError(`Unknown reader type: ${simpleType}`);
		if (def.parseTypeList) {
			return def.parseTypeList();
		}
		const scheme = this.getScheme(simpleType);
		if (scheme) {
			const list: (string | null)[] = [simpleType];
			for (const [_, fieldDef] of scheme) {
				if (!fieldDef.isValueType) {
					list.push(fieldDef.type);
					list.push(...this.getReaderTypeList(fieldDef.type));
				} else {
					list.push(fieldDef.type);
				}
			}
			return list;
		}
		return [def.type];
	}

	private removeExternBracket(str: string): string[] {
		const stack: number[] = [];
		const result: string[] = [];
		for (let i = 0; i < str.length; i++) {
			const c = str[i];
			if (c === '[') stack.push(i);
			else if (c === ']') {
				const start = stack.pop();
				if (start === undefined) throw new Error('Invalid bracket form');
				if (stack.length === 0) result.push(str.slice(start + 1, i));
			}
		}
		return result;
	}
}

// ---------------------------------------------------------------------------
// Глобальный реестр
// ---------------------------------------------------------------------------

const REGISTRY_KEY = Symbol.for('__xnb_plugin_registry__');

export function getGlobalRegistry(): PluginRegistry {
	const store = globalThis as unknown as Record<PropertyKey, unknown>;
	const current = store[REGISTRY_KEY];
	if (
		current !== null && typeof current === 'object' &&
		'registerReaders' in current &&
		typeof current.registerReaders === 'function'
	) return current as PluginRegistry;
	const registry = new PluginRegistry();
	store[REGISTRY_KEY] = registry;
	return registry;
}

export function setGlobalRegistry(registry: PluginRegistry): void {
	const store = globalThis as unknown as Record<PropertyKey, unknown>;
	store[REGISTRY_KEY] = registry;
}

// ---------------------------------------------------------------------------
// Удобные функции для ручной регистрации
// ---------------------------------------------------------------------------

export function addReaders(
	readers: Record<string, ReaderDefinitionBase>,
	registry: PluginRegistry = getGlobalRegistry(),
): void {
	registry.registerReaders(readers);
}

export function addSchemes(
	schemes: Record<string, Record<string, string | ReaderDefinitionBase>>,
	registry: PluginRegistry = getGlobalRegistry(),
): void {
	registry.registerSchemes(schemes);
}

export function addEnums(
	enums: string[],
	registry: PluginRegistry = getGlobalRegistry(),
): void {
	registry.registerEnums(enums);
}

// ---------------------------------------------------------------------------
// Загрузка плагинов ("модули" или inline-объекты PluginDefinition)
// ---------------------------------------------------------------------------

const moduleCache = new Map<string, PluginDefinition>();

export async function registerPlugins(
	plugins: Array<string | PluginDefinition>,
	registry: PluginRegistry = getGlobalRegistry(),
): Promise<void> {
	for (const plugin of plugins) {
		let source: PluginDefinition;

		if (typeof plugin === 'string') {
			if (moduleCache.has(plugin)) {
				source = moduleCache.get(plugin)!;
			} else {
				const mod = await import(plugin);
				source = {
					readers: mod.readers || mod.default?.readers,
					genericReaders: mod.genericReaders || mod.default?.genericReaders,
					schemes: mod.schemes || mod.default?.schemes,
					enums: mod.enums || mod.default?.enums,
				};
				moduleCache.set(plugin, source);
			}
		} else {
			// inline PluginDefinition
			source = plugin;
		}

		if (source.readers) registry.registerReaders(source.readers);
		if (source.genericReaders) {
			registry.registerGenericReaders(source.genericReaders);
		}
		if (source.schemes) registry.registerSchemes(source.schemes);
		if (source.enums) registry.registerEnums(source.enums);
	}
}

/**
 * Синхронная регистрация плагинов. Принимает ТОЛЬКО объекты PluginDefinition.
 * Строковые идентификаторы модулей не поддерживаются.
 */
export function registerPluginsSync(
	plugins: PluginDefinition[],
	registry: PluginRegistry = getGlobalRegistry(),
): void {
	for (const plugin of plugins) {
		if (typeof plugin === 'string') {
			Debug(
				`Sync mode does not support string module references in plugins (${plugin}). Use PluginDefinition objects instead.`,
			);
			continue;
		}
		if (plugin.readers) registry.registerReaders(plugin.readers);
		if (plugin.genericReaders) {
			registry.registerGenericReaders(plugin.genericReaders);
		}
		if (plugin.schemes) registry.registerSchemes(plugin.schemes);
		if (plugin.enums) registry.registerEnums(plugin.enums);
	}
}
