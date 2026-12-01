import { Router } from 'express';
import { z } from 'zod';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { deviceService } from '../services/deviceService.js';
import { energyService } from '../services/energyService.js';
import { scheduleService } from '../services/scheduleService.js';
import { activityService } from '../services/activityService.js';
import { db } from '../database/index.js';
import { config } from '../config/index.js';
import { wsHub } from '../websocket/server.js';
export const apiRouter = Router();
// ==========================================
// ZOD VALIDATION SCHEMAS
// ==========================================
const controlSchema = z.object({
    action: z.enum(['on', 'off', 'ON', 'OFF']),
    demoMode: z.boolean().optional(),
});
const createDeviceSchema = z.object({
    name: z.string().min(1).max(80),
    category: z.string().min(1).max(40),
    roomId: z.string().min(1),
    icon: z.string().optional(),
    commandOn: z.string().nullable().optional(),
    commandOff: z.string().nullable().optional(),
    gpioPin: z.number().int().min(0).max(48).nullable().optional(),
    support: z.enum(['supported', 'demo', 'unconfigured']).optional(),
    powerRatingWatts: z.number().min(1).max(10000).optional(),
});
const updateDeviceSchema = createDeviceSchema.partial();
const scheduleSchema = z.object({
    name: z.string().min(1).max(100),
    deviceIds: z.array(z.string().min(1)).min(1),
    action: z.enum(['on', 'off']),
    time: z.string().regex(/^\d{2}:\d{2}$/),
    endTime: z.string().nullable().optional(),
    repeat: z.enum(['once', 'daily', 'weekly', 'weekdays', 'weekends']).default('daily'),
    days: z.array(z.number().int().min(0).max(6)).default([0, 1, 2, 3, 4, 5, 6]),
    startDate: z.string().nullable().optional(),
    endDate: z.string().nullable().optional(),
    enabled: z.boolean().optional(),
});
const telemetrySchema = z.object({
    controllerId: z.string().default('esp32-main-01'),
    voltage: z.number().min(0).max(500).optional(),
    current: z.number().min(0).max(200).optional(),
    powerWatts: z.number().min(0).max(50000),
    energyKwh: z.number().min(0).optional(),
    temperature: z.number().min(-40).max(120).optional(),
});
// ==========================================
// 1. AUTHENTICATION
// ==========================================
apiRouter.post('/auth/login', async (req, res) => {
    const { username, password } = req.body || {};
    if (username === config.adminUsername && password === config.adminPassword) {
        const token = jwt.sign({ username, role: 'admin' }, config.jwtSecret, { expiresIn: '7d' });
        return res.json({
            token,
            user: { id: 'admin-01', username, role: 'admin' },
        });
    }
    return res.status(401).json({ error: 'Invalid credentials' });
});
apiRouter.get('/auth/me', (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
        try {
            const decoded = jwt.verify(authHeader.slice(7), config.jwtSecret);
            return res.json({ id: 'admin-01', username: decoded.username, role: decoded.role });
        }
        catch {
            return res.status(401).json({ error: 'Invalid or expired token' });
        }
    }
    return res.json({ id: 'admin-01', username: 'admin', role: 'admin' });
});
// ==========================================
// 2. CONTROLLER (ESP32-WROOM-32)
// ==========================================
apiRouter.get('/controllers', async (_req, res) => {
    try {
        const controllers = await db.all('SELECT * FROM controllers');
        res.json(controllers);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
apiRouter.get('/controllers/:id/status', async (req, res) => {
    try {
        const controller = await db.get('SELECT * FROM controllers WHERE id = ?', [req.params.id]);
        if (!controller)
            return res.status(404).json({ error: 'Controller not found' });
        res.json(controller);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
apiRouter.post('/controllers/:id/heartbeat', async (req, res) => {
    try {
        const { ip } = req.body || {};
        await db.run('UPDATE controllers SET status = ?, ip_address = COALESCE(?, ip_address), last_heartbeat = CURRENT_TIMESTAMP WHERE id = ?', ['online', ip || null, req.params.id]);
        wsHub.broadcast({ type: 'CONTROLLER_STATUS', controllerId: req.params.id, status: 'online' });
        res.json({ success: true, controllerId: req.params.id, status: 'online' });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// ==========================================
// 3. ROOMS & DEVICES (FULL CRUD)
// ==========================================
apiRouter.get('/rooms', async (_req, res) => {
    try {
        const rooms = await deviceService.getAllRooms();
        res.json(rooms);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
apiRouter.post('/rooms', async (req, res) => {
    try {
        const schema = z.object({ name: z.string().min(1).max(60), icon: z.string().optional() });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success)
            return res.status(400).json({ error: 'Invalid room payload', details: parsed.error.flatten() });
        const room = await deviceService.createRoom(parsed.data);
        res.status(201).json(room);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
apiRouter.get('/devices', async (_req, res) => {
    try {
        const devices = await deviceService.getAllDevices();
        res.json(devices);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
apiRouter.get('/devices/:id', async (req, res) => {
    try {
        const device = await deviceService.getDeviceById(req.params.id);
        if (!device)
            return res.status(404).json({ error: 'Device not found' });
        res.json(device);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
apiRouter.post('/devices', async (req, res) => {
    try {
        const parsed = createDeviceSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ error: 'Invalid device payload', details: parsed.error.flatten() });
        }
        const created = await deviceService.createDevice(parsed.data);
        res.status(201).json(created);
    }
    catch (err) {
        const status = err.message.includes('not found') ? 404 : 500;
        res.status(status).json({ error: err.message });
    }
});
apiRouter.put('/devices/:id', async (req, res) => {
    try {
        const parsed = updateDeviceSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ error: 'Invalid device update payload', details: parsed.error.flatten() });
        }
        const updated = await deviceService.updateDevice(req.params.id, parsed.data);
        res.json(updated);
    }
    catch (err) {
        const status = err.message.includes('not found') ? 404 : 500;
        res.status(status).json({ error: err.message });
    }
});
apiRouter.delete('/devices/:id', async (req, res) => {
    try {
        const result = await deviceService.deleteDevice(req.params.id);
        res.json(result);
    }
    catch (err) {
        const status = err.message.includes('not found') ? 404 : 500;
        res.status(status).json({ error: err.message });
    }
});
apiRouter.post('/devices/:id/control', async (req, res) => {
    try {
        const parsed = controlSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ error: 'Action must be "on" or "off"' });
        }
        const result = await deviceService.controlDevice(req.params.id, parsed.data.action.toLowerCase(), !!parsed.data.demoMode);
        res.json(result);
    }
    catch (err) {
        const status = err.message.includes('not found') ? 404 : 500;
        res.status(status).json({ error: err.message });
    }
});
// ==========================================
// 4. SMART MODES BATCH EXECUTION
// ==========================================
apiRouter.post('/smart-modes/:modeId/activate', async (req, res) => {
    try {
        const demoMode = req.body?.demoMode !== false;
        const result = await deviceService.activateSmartMode(req.params.modeId, demoMode);
        res.json(result);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// ==========================================
// 5. ELECTRICITY & TELEMETRY
// ==========================================
apiRouter.get('/electricity/summary', async (req, res) => {
    try {
        const filter = req.query.filter || 'today';
        const summary = await energyService.getEnergySummary(filter);
        res.json(summary);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
apiRouter.get('/electricity/device/:id', async (req, res) => {
    try {
        const data = await energyService.getDeviceEnergy(req.params.id);
        res.json(data);
    }
    catch (err) {
        const status = err.message.includes('not found') ? 404 : 500;
        res.status(status).json({ error: err.message });
    }
});
apiRouter.post('/telemetry', async (req, res) => {
    try {
        const parsed = telemetrySchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ error: 'Invalid telemetry payload', details: parsed.error.flatten() });
        }
        const { controllerId, voltage, current, powerWatts, energyKwh, temperature } = parsed.data;
        const id = `telem-${uuidv4()}`;
        await db.run('INSERT INTO telemetry_readings (id, controller_id, voltage, current, power_watts, energy_kwh, temperature) VALUES (?, ?, ?, ?, ?, ?, ?)', [id, controllerId, voltage ?? 230, current ?? powerWatts / 230, powerWatts, energyKwh ?? 0, temperature ?? 24]);
        wsHub.broadcast({ type: 'TELEMETRY_UPDATE', controllerId, voltage, current, powerWatts, temperature });
        res.status(201).json({ id, controllerId, powerWatts, temperature });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
apiRouter.get('/telemetry/latest', async (_req, res) => {
    try {
        const latest = await db.get('SELECT * FROM telemetry_readings ORDER BY recorded_at DESC LIMIT 1');
        res.json(latest || { controller_id: 'esp32-main-01', voltage: 230, power_watts: 480, temperature: 22.5 });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// ==========================================
// 6. SCHEDULES
// ==========================================
apiRouter.get('/schedules', async (_req, res) => {
    try {
        const schedules = await scheduleService.getAllSchedules();
        res.json(schedules);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
apiRouter.post('/schedules', async (req, res) => {
    try {
        const parsed = scheduleSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ error: 'Invalid schedule payload', details: parsed.error.flatten() });
        }
        const schedule = await scheduleService.createSchedule(parsed.data);
        res.status(201).json(schedule);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
apiRouter.put('/schedules/:id', async (req, res) => {
    try {
        const parsed = scheduleSchema.partial().safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ error: 'Invalid schedule update', details: parsed.error.flatten() });
        }
        const updated = await scheduleService.updateSchedule(req.params.id, parsed.data);
        res.json(updated);
    }
    catch (err) {
        const status = err.message.includes('not found') ? 404 : 500;
        res.status(status).json({ error: err.message });
    }
});
apiRouter.put('/schedules/:id/toggle', async (req, res) => {
    try {
        const result = await scheduleService.toggleSchedule(req.params.id);
        res.json(result);
    }
    catch (err) {
        const status = err.message.includes('not found') ? 404 : 500;
        res.status(status).json({ error: err.message });
    }
});
apiRouter.delete('/schedules/:id', async (req, res) => {
    try {
        const result = await scheduleService.deleteSchedule(req.params.id);
        res.json(result);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// ==========================================
// 7. ACTIVITY LOGS & SETTINGS
// ==========================================
apiRouter.get('/activity', async (_req, res) => {
    try {
        const activities = await activityService.getRecentActivity(100);
        res.json(activities);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
apiRouter.delete('/activity', async (_req, res) => {
    try {
        const result = await activityService.clearAll();
        res.json(result);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
apiRouter.get('/settings', async (_req, res) => {
    try {
        const rows = await db.all('SELECT key, value FROM system_settings');
        const settings = {};
        for (const row of rows)
            settings[row.key] = row.value;
        res.json(settings);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
apiRouter.put('/settings', async (req, res) => {
    try {
        const schema = z.record(z.string(), z.string());
        const parsed = schema.safeParse(req.body);
        if (!parsed.success)
            return res.status(400).json({ error: 'Settings must be key-value strings' });
        for (const [k, v] of Object.entries(parsed.data)) {
            await db.run(`INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`, [k, v]);
        }
        res.json({ success: true });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
