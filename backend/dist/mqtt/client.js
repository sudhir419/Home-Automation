import mqtt from 'mqtt';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config/index.js';
import { db } from '../database/index.js';
import { wsHub } from '../websocket/server.js';
export class MQTTClientManager {
    client = null;
    pendingCommands = new Map();
    init() {
        return new Promise((resolve) => {
            console.log(`📡 Connecting to MQTT Broker at: ${config.mqttBrokerUrl}...`);
            let settled = false;
            const done = () => {
                if (!settled) {
                    settled = true;
                    resolve();
                }
            };
            // Do not block HTTP/WebSocket bootstrap if MQTT broker is unreachable
            const startupFallback = setTimeout(() => {
                console.warn('⚠️ MQTT broker connection pending in background; continuing HTTP server startup.');
                done();
            }, 1500);
            this.client = mqtt.connect(config.mqttBrokerUrl, {
                clientId: 'backend-server-' + Math.random().toString(16).substring(2, 8),
                clean: true,
                connectTimeout: 4000,
                reconnectPeriod: 5000,
            });
            this.client.on('connect', () => {
                clearTimeout(startupFallback);
                console.log('✅ MQTT Client successfully connected to broker');
                this.client?.subscribe(['home/esp32/ack', 'home/esp32/heartbeat', 'home/esp32/telemetry', 'home/esp32/status'], (err) => {
                    if (err)
                        console.error('Subscription error:', err);
                    else
                        console.log('✅ Subscribed to ESP32 topics (ack, heartbeat, telemetry, status)');
                });
                done();
            });
            this.client.on('message', (topic, payload) => {
                this.handleMessage(topic, payload.toString());
            });
            this.client.on('error', (err) => {
                console.warn('⚠️ MQTT Client notice:', err.message);
                clearTimeout(startupFallback);
                done();
            });
        });
    }
    isConnected() {
        return !!this.client?.connected;
    }
    close() {
        this.client?.end(true);
        for (const [, pending] of this.pendingCommands) {
            clearTimeout(pending.timer);
            pending.reject(new Error('Backend shutting down'));
        }
        this.pendingCommands.clear();
    }
    async handleMessage(topic, messageStr) {
        try {
            const data = JSON.parse(messageStr);
            if (topic === 'home/esp32/ack') {
                const { cmdId, deviceId, status, state, execMs } = data;
                console.log(`📥 [ACK RECEIVED] Device: ${deviceId} | State: ${state} | Execution: ${execMs}ms`);
                if (status === 'SUCCESS') {
                    await db.run('UPDATE devices SET confirmed_state = ?, pending_state = NULL, error_message = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [state, deviceId]);
                    await db.run('UPDATE device_commands SET status = ?, acked_at = CURRENT_TIMESTAMP WHERE command_id = ?', ['ACKNOWLEDGED', cmdId]);
                    await db.run('INSERT INTO command_acknowledgements (id, command_id, status, execution_time_ms, raw_response) VALUES (?, ?, ?, ?, ?)', [`ack-${uuidv4()}`, cmdId, status, execMs || 0, messageStr]);
                    await db.run('INSERT INTO activity_logs (id, category, level, title, detail, is_hardware_confirmed) VALUES (?, ?, ?, ?, ?, ?)', [`act-${uuidv4()}`, 'device', 'success', `Hardware ACK: ${String(deviceId).toUpperCase()} -> ${String(state).toUpperCase()}`, `Executed on ESP32 in ${execMs || 0}ms`, 1]);
                    wsHub.broadcast({
                        type: 'DEVICE_STATE_CHANGE',
                        deviceId,
                        state,
                        isHardwareConfirmed: true,
                        executionTimeMs: execMs,
                    });
                }
                if (cmdId && this.pendingCommands.has(cmdId)) {
                    const pending = this.pendingCommands.get(cmdId);
                    clearTimeout(pending.timer);
                    this.pendingCommands.delete(cmdId);
                    pending.resolve(data);
                }
            }
            else if (topic === 'home/esp32/heartbeat') {
                const { controllerId, wifiRssi, ip, uptimeSeconds, freeHeapBytes } = data;
                await db.run('UPDATE controllers SET status = ?, ip_address = ?, last_heartbeat = CURRENT_TIMESTAMP WHERE id = ?', ['online', ip, controllerId]);
                wsHub.broadcast({
                    type: 'CONTROLLER_HEARTBEAT',
                    controllerId,
                    status: 'online',
                    wifiRssi,
                    ip,
                    uptimeSeconds,
                    freeHeapBytes,
                });
            }
            else if (topic === 'home/esp32/telemetry') {
                const { controllerId, voltage, current, powerWatts, tempC, humidity } = data;
                await db.run('INSERT INTO telemetry_readings (id, controller_id, voltage, current, power_watts, temperature) VALUES (?, ?, ?, ?, ?, ?)', [`telem-${uuidv4()}`, controllerId, voltage, current, powerWatts, tempC]);
                wsHub.broadcast({
                    type: 'TELEMETRY_UPDATE',
                    controllerId,
                    voltage,
                    current,
                    powerWatts,
                    tempC,
                    humidity,
                });
            }
            else if (topic === 'home/esp32/status') {
                const { controllerId, status } = data;
                await db.run('UPDATE controllers SET status = ? WHERE id = ?', [status === 'ONLINE' ? 'online' : 'offline', controllerId]);
                wsHub.broadcast({
                    type: 'CONTROLLER_STATUS',
                    controllerId,
                    status: status === 'ONLINE' ? 'online' : 'offline',
                });
            }
        }
        catch (err) {
            console.error('Error handling MQTT message:', err.message);
        }
    }
    publishCommand(cmdId, deviceId, action, pin) {
        return new Promise((resolve, reject) => {
            if (!this.client || !this.client.connected) {
                return reject(new Error('MQTT client is not connected to broker.'));
            }
            const payload = JSON.stringify({
                cmdId,
                controllerId: 'esp32-main-01',
                devId: deviceId,
                action: action.toUpperCase(),
                pin: pin || 0,
                timestamp: Date.now(),
            });
            const timer = setTimeout(() => {
                if (this.pendingCommands.has(cmdId)) {
                    this.pendingCommands.delete(cmdId);
                    reject(new Error(`Hardware ACK timeout for device ${deviceId} (ESP32 did not respond in 5000ms)`));
                }
            }, 5000);
            this.pendingCommands.set(cmdId, { resolve, reject, timer });
            this.client.publish('home/esp32/cmd', payload, { qos: 1 }, (err) => {
                if (err) {
                    clearTimeout(timer);
                    this.pendingCommands.delete(cmdId);
                    reject(err);
                }
                else {
                    console.log(`📤 [COMMAND SENT] ${deviceId} -> ${action} (cmdId: ${cmdId})`);
                }
            });
        });
    }
}
export const mqttManager = new MQTTClientManager();
