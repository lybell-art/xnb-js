import type { ReaderDefinitionBase } from '../../packages/xnb/src/mod.ts';

const FixtureReader: ReaderDefinitionBase<number> = {
	type: 'FixtureNumber',
	isValueType: true,
	fullTypes: ['Tests.PluginFixture.NumberReader'],
	read(buffer) {
		return buffer.readInt32();
	},
	write(buffer, value) {
		buffer.writeInt32(value);
	},
};

export const readers = { FixtureNumber: FixtureReader };
export default { readers };
