declare module 'qrcode' {
    export interface QrToDataURLOptions {
        margin?: number;
        width?: number;
        color?: { dark?: string; light?: string };
        errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H';
    }
    export function toDataURL(text: string, options?: QrToDataURLOptions): Promise<string>;
    const _default: { toDataURL: typeof toDataURL };
    export default _default;
}