import { NextRequest, NextResponse } from 'next/server';
import { withDriveSession } from '@/lib/drive-route-helper';
import { uploadMealPhotoToDrive } from '@/lib/google-sheets';

interface PhotoUploadItem {
  base64?: string;
  mimeType?: string;
  foodName?: string;
  timestamp?: string;
}

interface UploadPhotosBody {
  photos?: PhotoUploadItem[];
}

function sanitizeFileSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'meal'
  );
}

function formatFileTimestamp(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${safe.getFullYear()}-${pad(safe.getMonth() + 1)}-${pad(safe.getDate())}_${pad(safe.getHours())}${pad(safe.getMinutes())}`;
}

export async function POST(request: NextRequest) {
  let body: UploadPhotosBody;
  try {
    body = (await request.json()) as UploadPhotosBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const photos = Array.isArray(body.photos) ? body.photos.slice(0, 4) : [];
  const valid = photos.filter(
    (p): p is { base64: string; mimeType: string; foodName?: string; timestamp?: string } =>
      typeof p?.base64 === 'string' &&
      p.base64.length > 0 &&
      typeof p?.mimeType === 'string' &&
      p.mimeType.startsWith('image/')
  );

  if (valid.length === 0) {
    return NextResponse.json(
      { error: 'No valid image photos provided.' },
      { status: 400 }
    );
  }

  return withDriveSession(async (accessToken) => {
    const uploaded = [];
    for (let i = 0; i < valid.length; i++) {
      const photo = valid[i];
      const ext = photo.mimeType.includes('png')
        ? 'png'
        : photo.mimeType.includes('webp')
          ? 'webp'
          : 'jpg';
      const suffix = valid.length > 1 ? `_${i + 1}` : '';
      const fileName = `${formatFileTimestamp(photo.timestamp)}_${sanitizeFileSlug(photo.foodName || 'meal')}${suffix}.${ext}`;
      const file = await uploadMealPhotoToDrive(accessToken, {
        base64: photo.base64,
        mimeType: photo.mimeType,
        fileName,
      });
      uploaded.push(file);
    }
    return { uploaded };
  });
}
