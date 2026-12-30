import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getCustomizationConfig, saveCustomizationConfig } from '@/lib/customizationStore';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    // 1. Fetch all academic sections from database
    const dbSections = await db.section.findMany({
      orderBy: { name: 'asc' },
      include: {
        department: true,
        _count: {
          select: { students: true }
        }
      }
    });

    // 2. Fetch current customization config
    const config = getCustomizationConfig();

    return NextResponse.json({
      success: true,
      config,
      availableSections: dbSections.map(s => ({
        id: s.id,
        name: s.name,
        academicYear: s.academicYear,
        deptCode: s.department?.code || '',
        deptName: s.department?.name || '',
        studentCount: s._count?.students || 0
      }))
    });
  } catch (error) {
    console.error('GET /api/hod/customization error:', error);
    return NextResponse.json({ success: false, error: 'Failed to retrieve customization config.' }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const { selectedSections, videoTraining, codespace, modulesEnabled } = body;

    const saved = saveCustomizationConfig({
      selectedSections: selectedSections || [],
      videoTraining: videoTraining || {},
      codespace: codespace || {},
      modulesEnabled: modulesEnabled || {}
    });

    return NextResponse.json({
      success: true,
      message: `Customization successfully deployed to ${saved.selectedSections.length} target sections.`,
      config: saved
    });
  } catch (error) {
    console.error('POST /api/hod/customization error:', error);
    return NextResponse.json({ success: false, error: 'Failed to save customization config.' }, { status: 500 });
  }
}
