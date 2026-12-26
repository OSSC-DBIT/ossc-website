import { useEffect, useState } from 'react';
import { api } from './api';
import type { DriveKind } from './types';

export interface DriveInfo {
  /** Empty for applications made before drives were named. */
  name: string;
  current: boolean;
  /** Current, and taking applications now. */
  open: boolean;
  kind: DriveKind;
  /** What people can apply for in a core team drive. */
  positions: string[];
  total: number;
  /** Applications still in the database; fewer than `total` once some were deleted. */
  stored: number;
  byStatus: Record<string, number>;
  byYear: Record<string, number>;
  byCourse: Record<string, number>;
  startedAt: string | null;
  endedAt: string | null;
  purgedAt: string | null;
}

export const driveLabel = (name?: string) => name || 'Unnamed drive';
/** Value for ?drive=. The API uses "(unnamed)" for the drive without a name. */
export const driveParam = (name: string) => name || '(unnamed)';

/** Drives for the filter dropdowns; null until loaded (empty if that failed). */
export function useDrives() {
  const [drives, setDrives] = useState<DriveInfo[] | null>(null);
  useEffect(() => {
    api<{ items: DriveInfo[] }>('/drives').then((r) => setDrives(r.items)).catch(() => setDrives([]));
  }, []);
  return drives;
}
