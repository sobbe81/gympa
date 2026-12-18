import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { BlockList } from 'node:net';
import { networkInterfaces } from 'node:os';

// Use the Wi-Fi adapter, even when a VPN has taken over the default route.
const ports = execFileSync('/usr/sbin/networksetup', ['-listallhardwareports'], { encoding: 'utf8' });
const wifi = ports.match(/: (?:Wi-Fi|AirPort)\s+[^:]+: (en\d+)\b/i)?.[1];
const lan = networkInterfaces()[wifi]?.find((ip) => ip.family === 'IPv4' && !ip.internal);
const privateIPs = new BlockList();
privateIPs.addSubnet('10.0.0.0', 8);
privateIPs.addSubnet('172.16.0.0', 12);
privateIPs.addSubnet('192.168.0.0', 16);
if (!lan?.cidr || !privateIPs.check(lan.address)) {
  console.error('Anslut Macen till ditt wifi hemma och starta om Gympa.');
  process.exit(1);
}
const port = 8765;
const host = lan.address + ':' + port;
const url = 'http://' + host + '/';
const peers = new BlockList();
peers.addSubnet(lan.address, Number(lan.cidr.split('/')[1]));
const file = new URL('../Gympastjarnan.html', import.meta.url);
await readFile(file); // Fail before advertising a link if the game file is missing.

// No directory server. Even the URL path is never used as a filename.
const server = createServer(async (req, res) => {
  const client = req.socket.remoteAddress;
  if (!client || !privateIPs.check(client) || !peers.check(client) || req.headers.host !== host) {
    return res.writeHead(403).end();
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
  if (req.url.split('?')[0] !== '/') return res.writeHead(404).end();
  try {
    const html = await readFile(file);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': html.byteLength,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
      'X-Robots-Tag': 'noindex',
    });
    res.end(html);
  } catch {
    res.writeHead(503).end('Spelet kunde inte laddas. Prova igen.');
  }
});
server.on('error', (err) => {
  console.error(err.code === 'EADDRINUSE' ? 'Porten används redan. Om Gympa redan är igång, öppna ' + url : err.message);
  process.exitCode = 1;
});
server.listen(port, lan.address, () => {
  console.log('\nGympastjärnan · Vendelsö GF · TM 1\n');
  console.log('Öppna i Safari på samma wifi som Macen\n\n  ' + url + '\n');
  console.log('Låt det här fönstret vara öppet och håll Macen vaken.');
  console.log('Tryck på Ctrl+C i fönstret för att avsluta delningen.\n');
});
