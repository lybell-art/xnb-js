import BaseReader from "./BaseReader.ts";
import SingleReader from "./SingleReader.js";

/**
 * Vector2 Reader
 * @class
 * @extends BaseReader
 */
export class Vector2Reader extends BaseReader {
	static isTypeOf(type) {
		switch (type) {
			case 'Microsoft.Xna.Framework.Content.Vector2Reader':
			case 'Microsoft.Xna.Framework.Vector2':
				return true;
			default: return false;
		}
	}

	/**
	 * Reads Vector2 from buffer.
	 * @param {BufferReader} buffer
	 * @returns {object}
	 */
	read(buffer) {
		const singleReader = new SingleReader();

		let x = singleReader.read(buffer);
		let y = singleReader.read(buffer);

		return { x, y };
	}

	write(buffer, content, resolver) {
		this.writeIndex(buffer, resolver);
		const singleReader = new SingleReader();
		singleReader.write(buffer, content.x, null);
		singleReader.write(buffer, content.y, null);
	}
}

export default Vector2Reader;
