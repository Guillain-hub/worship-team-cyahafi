import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { getAuthPayload } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

const BUCKET = 'gallery'
const MAX_IMAGE_SIZE = 4 * 1024 * 1024
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

export async function POST(request: Request) {
  const payload = getAuthPayload(request)
  if (!payload) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const formData = await request.formData()
    const file = formData.get('file')

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Select a profile image to upload.' }, { status: 400 })
    }
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json({ error: 'Use a JPEG, PNG, or WebP image.' }, { status: 415 })
    }
    if (file.size === 0 || file.size > MAX_IMAGE_SIZE) {
      return NextResponse.json({ error: 'Profile images must be smaller than 4 MB.' }, { status: 413 })
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error('Supabase storage is not configured.')
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey)
    const storagePath = `profile-images/${payload.sub}/avatar`
    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(storagePath, Buffer.from(await file.arrayBuffer()), {
        contentType: file.type,
        cacheControl: '3600',
        upsert: true,
      })

    if (uploadError) {
      console.error('PROFILE_IMAGE_STORAGE_ERROR', uploadError)
      return NextResponse.json({ error: 'Unable to upload profile image.' }, { status: 500 })
    }

    const { data: publicUrl } = supabase.storage.from(BUCKET).getPublicUrl(storagePath)
    const profileImageUrl = `${publicUrl.publicUrl}?v=${Date.now()}`
    const updated = await prisma.member.update({
      where: { id: payload.sub },
      data: { profileImageUrl },
      include: { role: true },
    })

    return NextResponse.json({
      member: {
        id: updated.id,
        fullName: updated.fullName,
        email: updated.email,
        phone: updated.phone,
        idNumber: updated.idNumber,
        birthDate: updated.birthDate?.toISOString() ?? null,
        memberType: updated.memberType,
        profileImageUrl: updated.profileImageUrl,
        role: updated.role ? { id: updated.role.id, name: updated.role.name } : { id: '', name: 'Member' },
        isActive: updated.isActive,
        createdAt: updated.createdAt.toISOString(),
      },
    })
  } catch (error) {
    console.error('PROFILE_IMAGE_UPDATE_ERROR', error)
    return NextResponse.json({ error: 'Unable to save profile image.' }, { status: 500 })
  }
}
