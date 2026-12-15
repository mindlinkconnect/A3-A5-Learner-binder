import net from 'node:net';
import { once } from 'node:events';
/**
 * A virus scan with clamd (clamav/docker-compose.yml) over its INSTREAM command: send() each chunk as it arrives, then
 * result() says whether the stream was clean or names what it found. url: "host:port". Any scanner trouble throws, so a
 * file is never treated as clean because the scanner was down.
 */
export function clamavScan(url: string) {
    const at = url.lastIndexOf(':');
    const host = url.slice(0, at) || '127.0.0.1', port = Number(url.slice(at + 1));
    const sock = net.connect({ host, port });
    sock.setTimeout(120_000, () => sock.destroy(new Error('the virus scanner timed out')));
    let answer = '';
    sock.on('data', (d) => { answer += d.toString(); });
    const closed = new Promise<void>((ok, fail) => { sock.on('close', () => ok()); sock.on('error', fail); });
    closed.catch(() => {}); // surfaced by result()
    sock.write('zINSTREAM\0');
    // Each chunk is a 4-byte big-endian length, then the bytes; waits when the socket is full so memory stays flat.
    const send = async (chunk: Buffer) => {
        const len = Buffer.alloc(4);
        len.writeUInt32BE(chunk.length);
        if (!sock.write(Buffer.concat([len, chunk]))) await Promise.race([once(sock, 'drain'), closed]);
    };
    const result = async (): Promise<{ clean: boolean; found: string | null }> => {
        sock.write(Buffer.alloc(4)); // a zero-length chunk ends the stream
        await closed.catch((e) => { throw new Error(`Virus scanner unavailable: ${e.message}`); });
        return parseClamd(answer);
    };
    return { send, result, abort: () => sock.destroy() };
}
/** clamd's reply: "stream: OK", "stream: <name> FOUND", or an error such as "INSTREAM size limit exceeded. ERROR". */
export function parseClamd(answer: string) {
    const a = answer.replace(/\0/g, '').trim();
    if (/^stream: OK$/.test(a)) return { clean: true, found: null };
    const found = a.match(/^stream: (.+) FOUND$/);
    if (found) return { clean: false, found: found[1] };
    throw new Error(`Virus scanner error: ${a || 'no answer'}`);
}
