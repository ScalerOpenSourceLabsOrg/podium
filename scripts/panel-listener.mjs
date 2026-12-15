import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import net from "node:net";

export function getPanelListener(env = process.env) {
  const host = env.PODIUM_PANEL_HOST || "127.0.0.1";
  const { PODIUM_PANEL_TLS_CERT: certPath, PODIUM_PANEL_TLS_KEY: keyPath } = env;
  const loopback = host === "127.0.0.1" || host === "::1" || host === "localhost";

  if ((!loopback || certPath || keyPath) && (!certPath || !keyPath)) {
    throw new Error("Set PODIUM_PANEL_TLS_CERT and PODIUM_PANEL_TLS_KEY to enable HTTPS (required for remote access).");
  }

  const secure = Boolean(certPath && keyPath);
  const authority = net.isIP(host) === 6 ? `[${host}]` : host;
  const createServer = secure
    ? (handler) => https.createServer({
        cert: fs.readFileSync(certPath),
        key: fs.readFileSync(keyPath),
        minVersion: "TLSv1.2",
      }, handler)
    : http.createServer;

  return {
    host,
    secure,
    createServer,
    url(port) {
      return `${secure ? "https" : "http"}://${authority}:${port}`;
    },
    allowsHost(header, port) {
      return !loopback || [authority, "localhost", "127.0.0.1", "[::1]"]
        .some((name) => header === `${name}:${port}`);
    },
  };
}

export async function listenOnPanelPort(server, host, startPort = 3001, attempts = 20) {
  for (let port = startPort; port < startPort + attempts; port++) {
    try {
      await new Promise((resolve, reject) => {
        const onError = (error) => {
          server.off("listening", onListening);
          reject(error);
        };
        const onListening = () => {
          server.off("error", onError);
          resolve();
        };
        server.once("error", onError);
        server.once("listening", onListening);
        server.listen(port, host);
      });
      return server.address().port;
    } catch (error) {
      if (error.code !== "EADDRINUSE" && error.code !== "EACCES") throw error;
    }
  }
  throw new Error(`Unable to find an available panel port starting from ${startPort}`);
}
