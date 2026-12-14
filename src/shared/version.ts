declare const __GAME_VERSION__: string;
export const GAME_VERSION: string = typeof __GAME_VERSION__ === "string" ? __GAME_VERSION__ : "dev";
