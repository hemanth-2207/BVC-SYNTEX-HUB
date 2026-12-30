import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const sectionId = searchParams.get('sectionId');
    const facultyId = searchParams.get('facultyId');

    const where = {};
    if (sectionId) where.sectionId = sectionId;
    if (facultyId) where.facultyId = facultyId;

    const exams = await db.exam.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        subject: { select: { name: true, code: true } },
        section: { select: { name: true } },
        faculty: { select: { fullName: true, email: true } },
        sessions: {
          select: {
            id: true,
            studentId: true,
            status: true,
            tabSwitchCount: true,
            fullscreenExitCount: true,
            score: true
          }
        }
      }
    });

    return NextResponse.json({ success: true, exams });
  } catch (error) {
    console.error('Fetch exams error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const body = await req.json();
    const {
      title,
      description,
      durationMinutes = 60,
      startTime,
      endTime,
      maxTabSwitches = 3,
      problemIds = [],
      subjectId,
      sectionId,
      facultyId
    } = body;

    if (!title || !subjectId || !sectionId) {
      return NextResponse.json({
        success: false,
        error: 'Title, Subject, and Section are required to create an exam.'
      }, { status: 400 });
    }

    let targetFacultyId = facultyId;
    if (!targetFacultyId) {
      const firstFaculty = await db.user.findFirst({ where: { role: 'FACULTY' } }) || await db.user.findFirst();
      if (firstFaculty) targetFacultyId = firstFaculty.id;
    }

    const parsedDuration = Math.max(1, parseInt(durationMinutes, 10) || 60);
    const parsedMaxTabSwitches = Math.max(1, parseInt(maxTabSwitches, 10) || 3);

    const exam = await db.exam.create({
      data: {
        title,
        description: description || 'Official College Lab Examination',
        durationMinutes: parsedDuration,
        startTime: startTime ? new Date(startTime) : new Date(),
        endTime: endTime ? new Date(endTime) : new Date(Date.now() + (parsedDuration * 60000)),
        maxTabSwitches: parsedMaxTabSwitches,
        problemIds: typeof problemIds === 'string' ? problemIds : JSON.stringify(problemIds),
        subjectId,
        sectionId,
        facultyId: targetFacultyId
      }
    });

    return NextResponse.json({ success: true, exam });
  } catch (error) {
    console.error('Create exam error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
