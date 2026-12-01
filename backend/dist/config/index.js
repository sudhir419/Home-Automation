import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '../..');
dotenv.config({ path: path.join(backendRoot, '.env') });
const rawDbPath = process.env.DB_PATH || './home_automation.db';
const resolvedDbPath = path.isAbsolute(rawDbPath)
    ? rawDbPath
    : path.resolve(backendRoot, rawDbPath);
export const config = {
    port: parseInt(process.env.PORT || '5001', 10),
    host: process.env.HOST || '0.0.0.0',
    wsPort: parseInt(process.env.WS_PORT || '5001', 10),
    mqttBrokerPort: parseInt(process.env.MQTT_BROKER_PORT || '1883', 10),
    mqttEmbedded: process.env.MQTT_EMBEDDED !== 'false',
    mqttBrokerUrl: process.env.MQTT_BROKER_URL || 'mqtt://127.0.0.1:1883',
    dbPath: resolvedDbPath,
    jwtSecret: process.env.JWT_SECRET || 'home_automation_local_dev_secret_change_in_prod',
    adminUsername: process.env.ADMIN_USERNAME || 'admin',
    adminPassword: process.env.ADMIN_PASSWORD || 'admin',
    defaultTariffRate: parseFloat(process.env.DEFAULT_TARIFF_RATE || '8.0'),
    currency: process.env.CURRENCY || 'INR',
};
