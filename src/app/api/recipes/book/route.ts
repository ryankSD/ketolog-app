import { NextRequest, NextResponse } from 'next/server';
import { withDriveSession } from '@/lib/drive-route-helper';
import { sanitizeRecipeBook } from '@/lib/recipe-book';
import {
  readRecipeBookFromDrive,
  saveRecipeBookToDrive,
} from '@/lib/recipe-book-drive';

export async function GET() {
  return withDriveSession(async (accessToken) => ({
    book: await readRecipeBookFromDrive(accessToken),
  }));
}

export async function PUT(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }
  const book = sanitizeRecipeBook(body);
  return withDriveSession(async (accessToken) => ({
    book: await saveRecipeBookToDrive(accessToken, book),
  }));
}
