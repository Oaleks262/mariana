import { unlinkSync } from "node:fs";
import { createConnection, createServer } from "node:net";

const socketPath = "/gateway/store.sock";
process.umask(0o117);
try {
  unlinkSync(socketPath);
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

createServer((client) => {
  const upstream = createConnection({ host: "app", port: 3000 });
  client.on("error", () => upstream.destroy());
  upstream.on("error", () => client.destroy());
  client.pipe(upstream).pipe(client);
}).listen(socketPath);
