import http from 'node:http';
import net from 'node:net';
import { WebSocketServer, WebSocket } from 'ws';

const WS_HOST = process.env.WS_HOST ?? '0.0.0.0';
const WS_PORT = Number(process.env.WS_PORT ?? 5001);
const TCP_HOST = process.env.VXAOS_TCP_HOST ?? '127.0.0.1';
const TCP_PORT = Number(process.env.VXAOS_TCP_PORT ?? 5000);

let cachedHealth: { online: boolean; latencyMs: number; checkedAt: number } | null = null;

function probeTcpServer(): Promise<{ online: boolean; latencyMs: number }> {
  const now = Date.now();
  if (cachedHealth && now - cachedHealth.checkedAt < 5000) {
    return Promise.resolve({ online: cachedHealth.online, latencyMs: cachedHealth.latencyMs });
  }
  return new Promise((resolve) => {
    const start = performance.now();
    const sock = net.createConnection({ host: TCP_HOST, port: TCP_PORT });
    let settled = false;
    const finish = (online: boolean) => {
      if (settled) return;
      settled = true;
      const latencyMs = Math.max(1, Math.round(performance.now() - start));
      cachedHealth = { online, latencyMs, checkedAt: Date.now() };
      if (online) {
        sock.end();
        setTimeout(() => {
          if (!sock.destroyed) sock.destroy();
        }, 120);
      } else {
        sock.destroy();
      }
      resolve({ online, latencyMs });
    };
    sock.setTimeout(1500, () => finish(false));
    sock.once('connect', () => finish(true));
    sock.once('error', () => finish(false));
  });
}

const httpServer = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.url?.startsWith('/health')) {
    const status = await probeTcpServer();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        service: 'vxaos-ws-bridge',
        online: status.online,
        latencyMs: status.latencyMs,
        tcpTarget: `${TCP_HOST}:${TCP_PORT}`,
        timestamp: Date.now(),
      }),
    );
    return;
  }

  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ name: 'VXA-OS Binary WebSocket Gateway', wsPort: WS_PORT }));
});

const wss = new WebSocketServer({ server: httpServer });

wss.on('connection', (ws: WebSocket, req) => {
  const remoteAddr = req.socket.remoteAddress ?? 'unknown';
  const tcp = new net.Socket();
  tcp.setNoDelay(true);

  let tcpConnected = false;
  const pendingToTcp: Buffer[] = [];

  tcp.connect(TCP_PORT, TCP_HOST, () => {
    tcpConnected = true;
    while (pendingToTcp.length > 0) {
      const buf = pendingToTcp.shift()!;
      tcp.write(buf);
    }
  });

  tcp.on('data', (chunk: Buffer) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(chunk, { binary: true });
    }
  });

  tcp.on('close', () => {
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
      ws.close(1000, 'TCP server closed connection');
    }
  });

  tcp.on('error', (err) => {
    console.warn(`[WS-Bridge] TCP error (${remoteAddr}): ${err.message}`);
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
      ws.close(1011, 'Upstream VXA-OS TCP error');
    }
  });

  ws.on('message', (data, isBinary) => {
    const buf = Array.isArray(data)
      ? Buffer.concat(data)
      : Buffer.isBuffer(data)
        ? data
        : Buffer.from(data as ArrayBuffer);
    if (!isBinary && buf.length === 0) return;
    if (tcpConnected && !tcp.destroyed) {
      tcp.write(buf);
    } else if (!tcp.destroyed) {
      pendingToTcp.push(buf);
    }
  });

  ws.on('close', () => {
    pendingToTcp.length = 0;
    if (!tcp.destroyed) {
      tcp.end();
      setTimeout(() => {
        if (!tcp.destroyed) tcp.destroy();
      }, 250);
    }
  });

  ws.on('error', () => {
    if (!tcp.destroyed) tcp.destroy();
  });
});

httpServer.listen(WS_PORT, WS_HOST, () => {
  console.log(`[WS-Bridge] Listening on ws://${WS_HOST}:${WS_PORT} -> tcp://${TCP_HOST}:${TCP_PORT}`);
});
