import type { PracticeAttendance } from '@prisma/client';
import { getAttendanceLang, type AttendanceLocale } from '@/lang/attendance';
import {
  countAttendance,
  formatAttendanceDateTime,
  formatAttendanceDisplayDate,
  parseAttendanceRecords,
  compareTeams,
  isAttendanceOrari,
} from '@/lib/attendance';

export type AttendanceSessionSummary = {
  id: string;
  teamName: string;
  orari: number | null;
  dateKey: string;
  sessionDate: string;
  createdAt: string;
  updatedAt: string;
  presentCount: number;
  totalCount: number;
};

export function attendanceSessionTitle(
  session: { teamName: string; orari?: number | null },
  locale: AttendanceLocale = 'sq',
): string {
  if (isAttendanceOrari(session.orari)) return getAttendanceLang(locale).orariName(session.orari);
  return session.teamName;
}

export function mapAttendanceSession(row: PracticeAttendance): AttendanceSessionSummary {
  const records = parseAttendanceRecords(row.records);
  const { presentCount, totalCount } = countAttendance(records);
  return {
    id: row.id,
    teamName: row.teamName,
    orari: isAttendanceOrari(row.orari) ? row.orari : null,
    dateKey: row.dateKey,
    sessionDate: row.sessionDate.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    presentCount,
    totalCount,
  };
}

export function sortAttendanceSessions(rows: AttendanceSessionSummary[]): AttendanceSessionSummary[] {
  return [...rows].sort((a, b) => {
    const ao = isAttendanceOrari(a.orari) ? a.orari : null;
    const bo = isAttendanceOrari(b.orari) ? b.orari : null;
    if (ao != null || bo != null) {
      if (ao == null) return 1;
      if (bo == null) return -1;
      if (ao !== bo) return ao - bo;
    } else {
      const tc = compareTeams(a.teamName, b.teamName);
      if (tc !== 0) return tc;
    }
    return b.sessionDate.localeCompare(a.sessionDate);
  });
}

export function formatSessionRecordedAt(iso: string): string {
  return formatAttendanceDateTime(iso);
}

export function formatSessionDateKey(dateKey: string): string {
  return formatAttendanceDisplayDate(dateKey);
}
