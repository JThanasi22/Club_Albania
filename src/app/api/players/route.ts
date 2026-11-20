import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { parseContractEndDateInput } from '@/lib/contractEndDate';
import { resolvePlayerTeam, teamForDateOfBirth } from '@/lib/ageGroups';
import { parsePlayerOrari } from '@/lib/attendance';
import { getPlayersLang } from '@/lang/players';
import { duplicateIdNumberMessage, ensureIdNumberIndex, parseIdNumberInput } from '@/lib/playerIdNumber';

// Moves automatic teams to the current season's age group and classifies players not yet checked.
async function syncAutoTeams() {
  const players = await db.player.findMany({
    select: { id: true, team: true, teamAuto: true, dateOfBirth: true },
  });
  const updates: Promise<unknown>[] = [];
  for (const p of players) {
    if (!p.dateOfBirth || p.teamAuto === false) continue;
    const computed = teamForDateOfBirth(p.dateOfBirth);
    if (p.teamAuto === true) {
      if (computed && computed !== p.team) {
        updates.push(db.player.update({ where: { id: p.id }, data: { team: computed } }));
      }
      continue;
    }
    const resolved = resolvePlayerTeam(p.team, p.dateOfBirth);
    if (!p.team && !resolved.team) continue; // outside all age groups; check again next time
    updates.push(db.player.update({ where: { id: p.id }, data: resolved }));
  }
  if (updates.length) await Promise.all(updates);
}

// GET all players
export async function GET() {
  try {
    try {
      await syncAutoTeams();
    } catch (error) {
      console.error('Error syncing player teams:', error);
    }
    const players = await db.player.findMany({
      include: {
        payments: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
    return NextResponse.json(players);
  } catch (error) {
    console.error('Error fetching players:', error);
    return NextResponse.json({ error: 'Marrja e lojtarëve dështoi' }, { status: 500 });
  }
}

// POST create a new player
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, email, phone, idNumber, team, orari, jerseyNumber, photo, joinDate, dateOfBirth, contractEndDate, active, totalPayment, registrationId } = body;

    if (!name) {
      return NextResponse.json({ error: 'Emri është i detyrueshëm' }, { status: 400 });
    }

    const contractEndParsed = parseContractEndDateInput(contractEndDate);
    if (!contractEndParsed.ok) {
      return NextResponse.json({ error: contractEndParsed.error }, { status: 400 });
    }

    const linkedRegistrationId =
      typeof registrationId === 'string' && registrationId.trim() ? registrationId.trim() : '';
    if (linkedRegistrationId) {
      const registration = await db.registration.findUnique({
        where: { id: linkedRegistrationId },
        select: { id: true, playerId: true, convertedAt: true },
      });
      if (!registration) {
        return NextResponse.json({ error: 'Regjistrimi nuk u gjet' }, { status: 404 });
      }
      if (registration.playerId || registration.convertedAt) {
        return NextResponse.json({ error: 'Ky regjistrim është tashmë lojtar' }, { status: 409 });
      }
    }

    const total = totalPayment != null ? Number(totalPayment) : 0;
    const parsedIdNumber = parseIdNumberInput(idNumber);
    if (parsedIdNumber) await ensureIdNumberIndex();
    const parsedDateOfBirth =
      dateOfBirth != null && String(dateOfBirth).trim() !== '' ? new Date(dateOfBirth) : null;
    const parsedOrari = parsePlayerOrari(orari);
    if (!parsedOrari.ok) {
      return NextResponse.json({ error: getPlayersLang('sq').orariInvalid }, { status: 400 });
    }
    const resolvedTeam = resolvePlayerTeam(team, parsedDateOfBirth);
    const player = await db.player.create({
      data: {
        name,
        email: email || null,
        phone: phone || null,
        idNumber: parsedIdNumber,
        team: resolvedTeam.team,
        teamAuto: resolvedTeam.teamAuto,
        orari: parsedOrari.orari,
        jerseyNumber: jerseyNumber ? parseInt(jerseyNumber) : null,
        photo: photo || null,
        joinDate: joinDate ? new Date(joinDate) : new Date(),
        dateOfBirth: parsedDateOfBirth,
        contractEndDate: contractEndParsed.date,
        active: active !== undefined ? active : true,
        totalPayment: Number.isNaN(total) ? 0 : Math.max(0, total),
        paymentHistory: [],
      },
    });

    if (linkedRegistrationId) {
      await db.registration.update({
        where: { id: linkedRegistrationId },
        data: { playerId: player.id, convertedAt: new Date() },
      });
    }

    return NextResponse.json(player, { status: 201 });
  } catch (error) {
    const duplicate = duplicateIdNumberMessage(error);
    if (duplicate) {
      return NextResponse.json({ error: duplicate }, { status: 409 });
    }
    console.error('Error creating player:', error);
    return NextResponse.json({ error: 'Krijimi i lojtarit dështoi' }, { status: 500 });
  }
}
