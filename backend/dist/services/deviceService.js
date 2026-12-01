import { db } from '../database/index.js';
import { mqttManager } from '../mqtt/client.js';
import { wsHub } from '../websocket/server.js';
import { v4 as uuidv4 } from 'uuid';
function normalizeDevice(row) {
    if (!row)
        return null;
    return {
        ...row,
        roomId: row.room_id,
        controllerId: row.controller_id,
        commandOn: row.command_on,
        commandOff: row.command_off,
        gpioPin: row.gpio_pin,
        relayChannel: row.relay_channel,
        support: row.support_type,
        confirmedState: row.confirmed_state,
        pendingState: row.pending_state,
        errorMessage: row.error_message,
        powerRatingWatts: row.power_rating_watts,
        addedAt: row.created_at,
    };
}
export class DeviceService {
    async getAllDevices() {
        const rows = await db.all('SELECT * FROM devices ORDER BY name ASC');
        return rows.map(normalizeDevice);
    }
    async getDeviceById(id) {
        const row = await db.get('SELECT * FROM devices WHERE id = ?', [id]);
        return normalizeDevice(row);
    }
    async getDevicesByRoom(roomId) {
        const rows = await db.all('SELECT * FROM devices WHERE room_id = ? ORDER BY name ASC', [roomId]);
        return rows.map(normalizeDevice);
    }
    async getAllRooms() {
        const rooms = await db.all('SELECT * FROM rooms ORDER BY display_order ASC');
        const devices = await db.all('SELECT id, room_id FROM devices');
        return rooms.map((room) => ({
            ...room,
            deviceIds: devices.filter((d) => d.room_id === room.id).map((d) => d.id),
        }));
    }
    async createRoom(data) {
        const id = `room-${uuidv4().slice(0, 8)}`;
        const maxRow = await db.get('SELECT COALESCE(MAX(display_order), 0) as maxOrder FROM rooms');
        const displayOrder = (maxRow?.maxOrder ?? 0) + 1;
        await db.run('INSERT INTO rooms (id, name, icon, display_order) VALUES (?, ?, ?, ?)', [id, data.name, data.icon || 'Layers', displayOrder]);
        const created = { id, name: data.name, icon: data.icon || 'Layers', display_order: displayOrder, deviceIds: [] };
        wsHub.broadcast({ type: 'ROOM_CREATED', room: created });
        return created;
    }
    async createDevice(data) {
        const room = await db.get('SELECT id FROM rooms WHERE id = ?', [data.roomId]);
        if (!room) {
            throw new Error(`Room not found: ${data.roomId}`);
        }
        const id = `dev-${uuidv4().slice(0, 8)}`;
        await db.run(`INSERT INTO devices (id, name, category, room_id, controller_id, icon, command_on, command_off, gpio_pin, support_type, confirmed_state, power_rating_watts)
       VALUES (?, ?, ?, ?, 'esp32-main-01', ?, ?, ?, ?, ?, 'off', ?)`, [
            id,
            data.name,
            data.category,
            data.roomId,
            data.icon || 'Zap',
            data.commandOn || null,
            data.commandOff || null,
            data.gpioPin ?? null,
            data.support || 'demo',
            data.powerRatingWatts ?? 60,
        ]);
        await db.run('INSERT INTO activity_logs (id, category, level, title, detail, is_hardware_confirmed) VALUES (?, ?, ?, ?, ?, ?)', [`act-${uuidv4()}`, 'system', 'info', `Device "${data.name}" added`, `Room: ${data.roomId}`, 0]);
        const device = await this.getDeviceById(id);
        wsHub.broadcast({ type: 'DEVICE_CREATED', device });
        return device;
    }
    async updateDevice(id, patch) {
        const existing = await db.get('SELECT * FROM devices WHERE id = ?', [id]);
        if (!existing) {
            throw new Error(`Device not found: ${id}`);
        }
        await db.run(`UPDATE devices
       SET name = ?, category = ?, room_id = ?, icon = ?, support_type = ?, gpio_pin = ?, power_rating_watts = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`, [
            patch.name ?? existing.name,
            patch.category ?? existing.category,
            patch.roomId ?? existing.room_id,
            patch.icon ?? existing.icon,
            patch.support ?? existing.support_type,
            patch.gpioPin !== undefined ? patch.gpioPin : existing.gpio_pin,
            patch.powerRatingWatts ?? existing.power_rating_watts,
            id,
        ]);
        const updated = await this.getDeviceById(id);
        wsHub.broadcast({ type: 'DEVICE_UPDATED', device: updated });
        return updated;
    }
    async deleteDevice(id) {
        const existing = await db.get('SELECT * FROM devices WHERE id = ?', [id]);
        if (!existing) {
            throw new Error(`Device not found: ${id}`);
        }
        await db.run('DELETE FROM energy_readings WHERE device_id = ?', [id]);
        await db.run('DELETE FROM device_commands WHERE device_id = ?', [id]);
        await db.run('DELETE FROM devices WHERE id = ?', [id]);
        await db.run('INSERT INTO activity_logs (id, category, level, title, detail, is_hardware_confirmed) VALUES (?, ?, ?, ?, ?, ?)', [`act-${uuidv4()}`, 'system', 'warning', `Device "${existing.name}" removed`, null, 0]);
        wsHub.broadcast({ type: 'DEVICE_DELETED', deviceId: id });
        return { success: true, id };
    }
    async activateSmartMode(modeId, demoMode = true) {
        const devices = await db.all('SELECT * FROM devices');
        const results = [];
        for (const dev of devices) {
            let targetState = null;
            if (modeId === 'away' || modeId === 'sleep' || modeId === 'eco') {
                targetState = 'off';
            }
            else if (modeId === 'home' || modeId === 'morning') {
                if (dev.category === 'lighting')
                    targetState = 'on';
            }
            else if (modeId === 'night') {
                if (dev.category === 'lighting')
                    targetState = 'off';
                if (dev.category === 'climate' || dev.category === 'fan')
                    targetState = 'on';
            }
            else if (modeId === 'focus') {
                if (dev.category === 'lighting')
                    targetState = 'on';
                if (dev.category === 'entertainment')
                    targetState = 'off';
            }
            else if (modeId === 'cinema') {
                if (dev.category === 'lighting')
                    targetState = 'off';
                if (dev.category === 'entertainment')
                    targetState = 'on';
            }
            else if (modeId === 'party') {
                if (dev.category === 'lighting' || dev.category === 'entertainment')
                    targetState = 'on';
            }
            if (targetState) {
                try {
                    await this.controlDevice(dev.id, targetState, demoMode);
                    results.push({ deviceId: dev.id, state: targetState, success: true });
                }
                catch {
                    results.push({ deviceId: dev.id, state: targetState, success: false });
                }
            }
        }
        await db.run(`INSERT INTO system_settings (key, value, updated_at) VALUES ('active_mode', ?, CURRENT_TIMESTAMP)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`, [modeId]);
        wsHub.broadcast({ type: 'SMART_MODE_ACTIVATED', modeId, results });
        return { success: true, modeId, updatedCount: results.filter((r) => r.success).length, results };
    }
    async controlDevice(id, action, demoMode = false) {
        const device = await this.getDeviceById(id);
        if (!device) {
            throw new Error(`Device not found: ${id}`);
        }
        const commandId = uuidv4();
        const actionUpper = action.toUpperCase();
        // 1. DEMO MODE (or non-hardware demo device)
        if (demoMode || device.support_type === 'demo') {
            await db.run('UPDATE devices SET confirmed_state = ?, pending_state = NULL, error_message = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [action, id]);
            await db.run('INSERT INTO activity_logs (id, category, level, title, detail, is_hardware_confirmed) VALUES (?, ?, ?, ?, ?, ?)', [`act-${uuidv4()}`, 'device', 'info', `[DEMO] ${device.name} -> ${actionUpper}`, 'Simulated execution (Demo Mode)', 0]);
            wsHub.broadcast({
                type: 'DEVICE_STATE_CHANGE',
                deviceId: id,
                state: action,
                isHardwareConfirmed: false,
                demoMode: true,
            });
            return {
                success: true,
                deviceId: id,
                confirmedState: action,
                hardwareConfirmed: false,
                executionTimeMs: 15,
                message: `Device ${device.name} set to ${actionUpper} in Demo Mode`,
            };
        }
        // 2. REAL HARDWARE MODE via centralized ESP32-WROOM-32 & MQTT
        await db.run('UPDATE devices SET pending_state = ? WHERE id = ?', [action, id]);
        await db.run('INSERT INTO device_commands (id, command_id, device_id, room_id, controller_id, action, status) VALUES (?, ?, ?, ?, ?, ?, ?)', [`cmd-${uuidv4()}`, commandId, id, device.room_id, device.controller_id || 'esp32-main-01', actionUpper, 'SENT']);
        wsHub.broadcast({
            type: 'DEVICE_STATE_CHANGE',
            deviceId: id,
            state: 'pending',
            pendingState: action,
        });
        try {
            const ack = await mqttManager.publishCommand(commandId, id, action, device.gpio_pin);
            return {
                success: true,
                deviceId: id,
                confirmedState: action,
                hardwareConfirmed: true,
                executionTimeMs: ack.execMs || 5,
                message: `Hardware ACK received: ${device.name} confirmed ${actionUpper} on ESP32 pin ${device.gpio_pin || 'MCP Expander'}`,
            };
        }
        catch (err) {
            await db.run('UPDATE devices SET pending_state = NULL, error_message = ? WHERE id = ?', [err.message, id]);
            await db.run('INSERT INTO activity_logs (id, category, level, title, detail, is_hardware_confirmed) VALUES (?, ?, ?, ?, ?, ?)', [`act-${uuidv4()}`, 'device', 'error', `Hardware Error: ${device.name}`, err.message, 0]);
            wsHub.broadcast({
                type: 'DEVICE_STATE_CHANGE',
                deviceId: id,
                state: 'error',
                errorMessage: err.message,
            });
            throw err;
        }
    }
}
export const deviceService = new DeviceService();
