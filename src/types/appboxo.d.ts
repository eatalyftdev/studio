declare module '@appboxo/js-sdk' {
  const appboxo: {
    isWebView(): boolean;
    init(): void;
    send(action: string): void;
  };
  export default appboxo;
}
