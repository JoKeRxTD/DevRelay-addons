// True in a normal browser, false inside the game (CEF).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const isEnvBrowser = (): boolean => !(window as any).invokeNative;

export const noop = () => {};
