import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyPassword, hashPassword, isCollegeEmail } from '@/lib/authCrypto';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const emailParam = searchParams.get('email');

    // Retrieve HOD user
    let hod = null;
    if (emailParam) {
      hod = await db.user.findFirst({
        where: { email: emailParam.toLowerCase(), role: 'HOD' }
      });
    }
    if (!hod) {
      hod = await db.user.findFirst({
        where: { role: 'HOD' }
      });
    }

    if (!hod) {
      return NextResponse.json({ success: false, error: 'HOD profile not found.' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      user: {
        id: hod.id,
        fullName: hod.fullName,
        email: hod.email,
        employeeId: hod.employeeId || 'HOD-CSE-001',
        department: hod.department || 'Computer Science and Engineering',
        organization: hod.organization || 'Bonam Venkatachalam Engineering College',
        college: hod.college || 'BVCEC'
      }
    });
  } catch (error) {
    console.error('GET /api/hod/profile error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load HOD profile.' }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const { currentUserId, newEmail, newPassword, currentPassword } = body;

    // Locate HOD
    let hod = null;
    if (currentUserId) {
      hod = await db.user.findUnique({ where: { id: currentUserId } });
    }
    if (!hod || hod.role !== 'HOD') {
      hod = await db.user.findFirst({ where: { role: 'HOD' } });
    }

    if (!hod) {
      return NextResponse.json({ success: false, error: 'HOD account not found.' }, { status: 404 });
    }

    // Optional verification of current password if provided
    if (currentPassword) {
      const match = await verifyPassword(currentPassword, hod.password);
      if (!match) {
        return NextResponse.json({ success: false, error: 'Current password is incorrect.' }, { status: 400 });
      }
    }

    const updates = {};

    // 1. Update User ID / College Email
    if (newEmail && newEmail.trim()) {
      const cleanEmail = newEmail.trim().toLowerCase();
      if (!cleanEmail.endsWith('@bvcgroup.in')) {
        return NextResponse.json({
          success: false,
          error: 'Invalid email domain. Institutional User ID must end with @bvcgroup.in.'
        }, { status: 400 });
      }

      // Check if email is already taken by another user
      if (cleanEmail !== hod.email.toLowerCase()) {
        const existing = await db.user.findUnique({ where: { email: cleanEmail } });
        if (existing && existing.id !== hod.id) {
          return NextResponse.json({
            success: false,
            error: 'This User ID / Email is already assigned to another account.'
          }, { status: 400 });
        }
        updates.email = cleanEmail;
      }
    }

    // 2. Update Password
    if (newPassword && newPassword.trim()) {
      if (newPassword.trim().length < 6) {
        return NextResponse.json({
          success: false,
          error: 'New password must be at least 6 characters long.'
        }, { status: 400 });
      }
      updates.password = await hashPassword(newPassword.trim());
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ success: false, error: 'No changes provided.' }, { status: 400 });
    }

    const updatedUser = await db.user.update({
      where: { id: hod.id },
      data: updates
    });

    return NextResponse.json({
      success: true,
      message: 'HOD profile and credentials updated successfully.',
      user: {
        id: updatedUser.id,
        email: updatedUser.email,
        fullName: updatedUser.fullName,
        employeeId: updatedUser.employeeId,
        department: updatedUser.department
      }
    });
  } catch (error) {
    console.error('POST /api/hod/profile error:', error);
    return NextResponse.json({ success: false, error: 'Failed to update HOD profile.' }, { status: 500 });
  }
}
