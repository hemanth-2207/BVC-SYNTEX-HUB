import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { parseRegistrationNumber } from '@/lib/studentParser';

export const dynamic = 'force-dynamic';

// In-memory micro-cache for user profile responses (TTL 3 seconds)
const userProfileCache = new Map();
const CACHE_TTL_MS = 3000;

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('userId');
    const noCache = req.headers.get('cache-control')?.includes('no-cache');

    if (!userId) {
      return NextResponse.json({ success: false, error: 'User ID is required' }, { status: 400 });
    }

    const now = Date.now();
    const cached = userProfileCache.get(userId);
    if (!noCache && cached && now - cached.timestamp < CACHE_TTL_MS) {
      return NextResponse.json(
        { success: true, user: cached.data },
        { headers: { 'Cache-Control': 'private, no-cache' } }
      );
    }

    const user = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        rollNumber: true,
        employeeId: true,
        studentId: true,
        phone: true,
        organization: true,
        department: true,
        batchYear: true,
        totalPoints: true,
        workspaceData: true,
        createdAt: true,
      },
    });

    if (!user) {
      return NextResponse.json({ success: false, error: 'User not found' }, { status: 404 });
    }

    const parsed = parseRegistrationNumber(user.email);
    let designation = 'Assistant Professor';
    if (user.workspaceData) {
      try {
        const ws = JSON.parse(user.workspaceData);
        if (ws && ws.designation) designation = ws.designation;
      } catch {}
    }

    const userData = {
      ...user,
      rollNumber: user.rollNumber || user.studentId || parsed.rollNumber || '',
      studentId: user.studentId || user.rollNumber || parsed.studentId || '',
      employeeId: user.employeeId || '',
      phone: user.phone || '',
      department: (user.department || parsed.department || 'Computer Science & Engineering').replace(/\s*\([^)]*Section[^)]*\)/gi, ''),
      batchYear: user.batchYear || parsed.batchYear || '2025-2026',
      studyingYear: parsed.currentAcademicYear || (parsed.yearOfStudy ? `${parsed.yearOfStudy} Year` : 'II Year (2-2)'),
      branchName: parsed.branchName || user.department || 'Computer Science & Engineering',
      branchShort: parsed.branchShort || 'CSE',
      college: parsed.college || user.college || user.organization || 'BVCEC',
      designation
    };

    userProfileCache.set(userId, { data: userData, timestamp: now });

    return NextResponse.json(
      { success: true, user: userData },
      { headers: { 'Cache-Control': 'private, max-age=15, stale-while-revalidate=30' } }
    );
  } catch (error) {
    console.error('Fetch Current User Error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
