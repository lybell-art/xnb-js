import Int32Reader from "./Int32Reader.js";

export class EnumReader extends Int32Reader {
    static isTypeOf(type) {
        return type === 'Microsoft.Xna.Framework.Content.EnumReader';
    }
    get type() {
        return "Enum";
    }
}

export default EnumReader;