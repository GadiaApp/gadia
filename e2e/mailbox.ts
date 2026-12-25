import { once } from 'node:events';
import { createServer, Socket } from 'node:net';

const PORT = 3398;
const WAIT_MS = 20_000;

interface Mail {
  to: string;
  text: string;
}

const bytesOf = (body: string) =>
  body
    .replace(/=\r\n/g, '')
    .replace(/=([0-9A-F]{2})/g, (_, hex: string) =>
      String.fromCharCode(parseInt(hex, 16)),
    );

function readText(source: string) {
  const [headers, ...rest] = source.split('\r\n\r\n');
  const body = rest.join('\r\n\r\n');
  if (/^content-transfer-encoding: base64/im.test(headers))
    return Buffer.from(body, 'base64').toString('utf8');
  if (/^content-transfer-encoding: quoted-printable/im.test(headers))
    return Buffer.from(bytesOf(body), 'latin1').toString('utf8');
  return body;
}

/**
 * Mail server of the tests: it speaks SMTP, keeps what it receives and sends nothing.
 */
export async function openMailbox() {
  const mails: Mail[] = [];
  const sockets = new Set<Socket>();

  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('error', () => socket.destroy());
    let buffer = '';
    let to = '';
    let isBody = false;
    const answer = (line: string) => {
      if (/^RCPT TO/i.test(line)) to = /<(.*?)>/.exec(line)![1];
      isBody = /^DATA/i.test(line);
      socket.write(isBody ? '354 Go on\r\n' : '250 OK\r\n');
    };
    const keep = (source: string) => {
      mails.push({ to, text: readText(source) });
      isBody = false;
      socket.write('250 Kept\r\n');
    };
    socket.on('data', (chunk) => {
      buffer += chunk.toString('latin1');
      for (;;) {
        const end = isBody ? '\r\n.\r\n' : '\r\n';
        const index = buffer.indexOf(end);
        if (index < 0) return;
        const part = buffer.slice(0, index);
        buffer = buffer.slice(index + end.length);
        if (isBody) keep(part);
        else answer(part);
      }
    });
    socket.write('220 Tests\r\n');
  });
  server.listen(PORT, '127.0.0.1');
  await once(server, 'listening');

  /** What "pattern" finds in the last mail received by somebody */
  const find = async (to: string, pattern: RegExp) => {
    const end = Date.now() + WAIT_MS;
    while (Date.now() < end) {
      const found = mails
        .filter((mail) => mail.to === to)
        .map((mail) => pattern.exec(mail.text))
        .filter((match) => match !== null);
      if (found.length) return found.at(-1)![1];
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`No mail for ${to} has ${pattern}`);
  };
  const close = () => {
    for (const socket of sockets) socket.destroy();
    server.close();
  };
  return { find, close, clear: () => mails.splice(0) };
}
