import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { parsePlayerOrari } from '@/lib/attendance';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const parsed = parsePlayerOrari(searchParams.get('orari'));
    if (!parsed.ok || parsed.orari == null) {
      return NextResponse.json({ error: 'Orari është i detyrueshëm' }, { status: 400 });
    }

    const players = await db.player.findMany({
      where: { active: true, orari: parsed.orari },
      select: { id: true, name: true, photo: true, jerseyNumber: true },
      orderBy: { name: 'asc' },
    });

    return NextResponse.json({ orari: parsed.orari, players });
  } catch (error) {
    console.error('Error fetching attendance roster:', error);
    return NextResponse.json({ error: 'Marrja e listës dështoi' }, { status: 500 });
  }
}
