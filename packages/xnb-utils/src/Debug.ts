interface DebugFunction {
    (str: string, ...args: any[]): void;
    __isVisible: boolean;
    setVisible(state: boolean): void;
}

export const Debug: DebugFunction = function(str: string, ...args: any[]): void {
    if (Debug.__isVisible) console.log(str, ...args);
} as DebugFunction;


Debug.__isVisible = true;
Debug.setVisible = function(state: boolean): void {
    Debug.__isVisible = state;
};

// Присваиваем глобальному объекту для совместимости с браузером/Node.js
if (typeof globalThis !== 'undefined') { // ES2020
    (globalThis as any).Debug = Debug;
} else if (typeof window !== 'undefined') { // Browser
    (window as any).Debug = Debug;
} else if (typeof global !== 'undefined') { // Node.js
    (global as any).Debug = Debug;
}
export default Debug;
