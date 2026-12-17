import { NextRequest, NextResponse } from 'next/server';
import { withDriveSession } from '@/lib/drive-route-helper';
import { readFavoriteTaps } from '@/lib/favorite-taps';
import { readFoodPreferences } from '@/lib/food-preferences';
import {
  readAppBackupFromDrive,
  writeAppBackupToDrive,
} from '@/lib/google-sheets';
import type { AppBackupPayload } from '@/lib/types';

export async function GET() {
  return withDriveSession(async (accessToken) => {
    const backup = await readAppBackupFromDrive(accessToken);
    return { backup };
  });
}

export async function PUT(request: NextRequest) {
  let body: Partial<AppBackupPayload>;
  try {
    body = (await request.json()) as Partial<AppBackupPayload>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  if (!body.targets || typeof body.targets.calories !== 'number') {
    return NextResponse.json(
      { error: 'Backup payload must include valid `targets`.' },
      { status: 400 }
    );
  }

  const payload: AppBackupPayload = {
    version: 1,
    updatedAt:
      typeof body.updatedAt === 'number' && body.updatedAt > 0
        ? body.updatedAt
        : Date.now(),
    targets: body.targets,
    recipesFolder: body.recipesFolder ?? null,
    saveMealPhotos: Boolean(body.saveMealPhotos),
    favoriteTaps: readFavoriteTaps(body.favoriteTaps),
    favorites: Array.isArray(body.favorites) ? body.favorites : [],
    foodPreferences: readFoodPreferences(body.foodPreferences),
  };

  return withDriveSession(async (accessToken) => {
    const result = await writeAppBackupToDrive(accessToken, payload);
    return { ok: true, ...result };
  });
}
