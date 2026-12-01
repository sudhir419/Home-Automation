import * as AedesModule from 'aedes';
import net from 'net';
import { config } from '../config/index.js';

export function startEmbeddedBroker(): Promise<net.Server | null> {
  return new Promise((resolve) => {
    const createBrokerFn =
      (AedesModule as any).createBroker ||
      (AedesModule as any).default?.createBroker ||
      (AedesModule as any).default;

    if (typeof createBrokerFn !== 'function') {
      console.warn('⚠️ Aedes createBroker function unavailable. Skipping embedded MQTT broker.');
      resolve(null);
      return;
    }

    const aedesInstance = createBrokerFn();
    const server = net.createServer(aedesInstance.handle);

    server.once('error', (err: any) => {
      if (err.code === 'EADDRINUSE' || err.code === 'EACCES' || err.code === 'EPERM') {
        console.warn(`⚠️ MQTT Broker could not bind port ${config.mqttBrokerPort} (${err.code}). Continuing without embedded broker.`);
        resolve(null);
      } else {
        console.warn('⚠️ MQTT Broker startup warning:', err.message);
        resolve(null);
      }
    });

    server.listen(config.mqttBrokerPort, '0.0.0.0', () => {
      console.log(`✅ Embedded Aedes MQTT Broker listening on port: ${config.mqttBrokerPort}`);
      resolve(server);
    });

    aedesInstance.on('client', (client: any) => {
      console.log(`🔌 MQTT Client Connected: ${client?.id}`);
    });

    aedesInstance.on('clientDisconnect', (client: any) => {
      console.log(`🔌 MQTT Client Disconnected: ${client?.id}`);
    });
  });
}
