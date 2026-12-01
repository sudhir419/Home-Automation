import cron from 'node-cron';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../database/index.js';
import { deviceService } from './deviceService.js';
import { wsHub } from '../websocket/server.js';

export class ScheduleService {
  private cronJob: cron.ScheduledTask | null = null;

  public init(): void {
    console.log('⏰ Initializing Schedule Engine (evaluates every minute)...');
    this.cronJob = cron.schedule('* * * * *', async () => {
      await this.evaluateSchedules();
    });
  }

  public stop(): void {
    this.cronJob?.stop();
  }

  public async evaluateSchedules(): Promise<void> {
    const now = new Date();
    const currentHours = String(now.getHours()).padStart(2, '0');
    const currentMinutes = String(now.getMinutes()).padStart(2, '0');
    const currentTimeStr = `${currentHours}:${currentMinutes}`;
    const currentDay = now.getDay();

    try {
      const activeSchedules = await db.all(
        'SELECT * FROM schedules WHERE enabled = 1 AND time = ?',
        [currentTimeStr]
      );

      for (const sched of activeSchedules) {
        let days: number[] = [0, 1, 2, 3, 4, 5, 6];
        try {
          days = JSON.parse(sched.days_json);
        } catch {
          // ignore
        }

        if (!days.includes(currentDay)) continue;

        console.log(`⏰ Executing Schedule: ${sched.name} (${sched.action.toUpperCase()})`);

        let deviceIds: string[] = [];
        try {
          deviceIds = JSON.parse(sched.device_ids_json);
        } catch {
          // ignore
        }

        let successCount = 0;
        for (const devId of deviceIds) {
          try {
            await deviceService.controlDevice(devId, sched.action as 'on' | 'off', true);
            successCount++;
          } catch (err: any) {
            console.error(`Error executing schedule on device ${devId}:`, err.message);
          }
        }

        await db.run(
          'INSERT INTO schedule_history (id, schedule_id, status, device_count, result_summary) VALUES (?, ?, ?, ?, ?)',
          [`sh-${uuidv4()}`, sched.id, successCount > 0 ? 'SUCCESS' : 'FAILED', deviceIds.length, `${successCount}/${deviceIds.length} devices triggered`]
        );

        await db.run(
          'INSERT INTO activity_logs (id, category, level, title, detail, is_hardware_confirmed) VALUES (?, ?, ?, ?, ?, ?)',
          [`act-${uuidv4()}`, 'schedule', 'success', `Schedule Triggered: ${sched.name}`, `${successCount} device(s) actuated`, 1]
        );

        wsHub.broadcast({
          type: 'SCHEDULE_TRIGGERED',
          scheduleId: sched.id,
          name: sched.name,
          devicesTriggered: successCount,
        });
      }
    } catch (err: any) {
      console.error('Error in schedule evaluation:', err.message);
    }
  }

  public async getAllSchedules() {
    const rows = await db.all('SELECT * FROM schedules ORDER BY time ASC');
    return rows.map((r) => ({
      ...r,
      deviceIds: JSON.parse(r.device_ids_json || '[]'),
      days: JSON.parse(r.days_json || '[]'),
      endTime: r.end_time,
      startDate: r.start_date,
      endDate: r.end_date,
      enabled: r.enabled === 1,
    }));
  }

  public async createSchedule(data: {
    name: string;
    deviceIds: string[];
    action: string;
    time: string;
    endTime?: string | null;
    repeat: string;
    days: number[];
    startDate?: string | null;
    endDate?: string | null;
    enabled?: boolean;
  }) {
    const id = `sched-${uuidv4().slice(0, 8)}`;
    const enabledInt = data.enabled === false ? 0 : 1;
    await db.run(
      `INSERT INTO schedules (id, name, device_ids_json, action, time, end_time, repeat, days_json, start_date, end_date, enabled)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        data.name,
        JSON.stringify(data.deviceIds),
        data.action,
        data.time,
        data.endTime || null,
        data.repeat,
        JSON.stringify(data.days),
        data.startDate || null,
        data.endDate || null,
        enabledInt,
      ]
    );
    return { id, ...data, enabled: enabledInt === 1 };
  }

  public async updateSchedule(
    id: string,
    data: Partial<{
      name: string;
      deviceIds: string[];
      action: string;
      time: string;
      endTime: string | null;
      repeat: string;
      days: number[];
      startDate: string | null;
      endDate: string | null;
      enabled: boolean;
    }>
  ) {
    const existing = await db.get('SELECT * FROM schedules WHERE id = ?', [id]);
    if (!existing) throw new Error('Schedule not found');

    await db.run(
      `UPDATE schedules
       SET name = ?, device_ids_json = ?, action = ?, time = ?, end_time = ?, repeat = ?, days_json = ?, start_date = ?, end_date = ?, enabled = ?
       WHERE id = ?`,
      [
        data.name ?? existing.name,
        data.deviceIds ? JSON.stringify(data.deviceIds) : existing.device_ids_json,
        data.action ?? existing.action,
        data.time ?? existing.time,
        data.endTime !== undefined ? data.endTime : existing.end_time,
        data.repeat ?? existing.repeat,
        data.days ? JSON.stringify(data.days) : existing.days_json,
        data.startDate !== undefined ? data.startDate : existing.start_date,
        data.endDate !== undefined ? data.endDate : existing.end_date,
        data.enabled !== undefined ? (data.enabled ? 1 : 0) : existing.enabled,
        id,
      ]
    );

    const updated = await this.getAllSchedules();
    return updated.find((s) => s.id === id);
  }

  public async toggleSchedule(id: string) {
    const sched = await db.get('SELECT enabled FROM schedules WHERE id = ?', [id]);
    if (!sched) throw new Error('Schedule not found');
    const newState = sched.enabled === 1 ? 0 : 1;
    await db.run('UPDATE schedules SET enabled = ? WHERE id = ?', [newState, id]);
    return { id, enabled: newState === 1 };
  }

  public async deleteSchedule(id: string) {
    await db.run('DELETE FROM schedule_history WHERE schedule_id = ?', [id]);
    await db.run('DELETE FROM schedules WHERE id = ?', [id]);
    return { success: true, id };
  }
}

export const scheduleService = new ScheduleService();
