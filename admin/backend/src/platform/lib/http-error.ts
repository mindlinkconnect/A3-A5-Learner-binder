/** An error with the HTTP status the API answers with (proxy gateway.ts handle). */
export class HttpError extends Error {
    constructor(public status: number, message: string, public headers: Record<string, string> = {}) {
        super(message);
    }
}
