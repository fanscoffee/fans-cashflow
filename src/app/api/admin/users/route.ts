import { NextResponse } from "next/server"
import { z } from "zod"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/prisma"
import { withAuth } from "@/lib/with-auth"
import { UserRole, userRoleSchema } from "@/lib/database-enums"
import { isRole } from "@/lib/roles"
import { isUserAccessRevoked } from "@/lib/user-access"
import { newPasswordSchema } from "@/lib/password-policy"

const createUserSchema = z.object({
  name: z.string().min(2, "El nombre debe tener al menos 2 caracteres"),
  email: z.string().trim().toLowerCase().email("Email no válido").max(254),
  password: newPasswordSchema,
  role: userRoleSchema,
})

export const GET = withAuth(async (req, session) => {
  if (!isRole(session.user.role, UserRole.ADMIN)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }

  const users = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      authVersion: true,
    },
    orderBy: { email: "asc" },
  })

  return NextResponse.json(users.map(({ authVersion, ...user }) => ({
    ...user,
    accessRevoked: isUserAccessRevoked(authVersion),
  })))
})

export const POST = withAuth(async (req, session) => {
  if (!isRole(session.user.role, UserRole.ADMIN)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }

  try {
    const body = await req.json()
    const data = createUserSchema.parse(body)

    const existingUser = await prisma.user.findUnique({ where: { email: data.email } })
    if (existingUser) {
      return NextResponse.json(
        { error: "Ya existe un usuario con este email" },
        { status: 400 }
      )
    }

    const hashedPassword = await bcrypt.hash(data.password, 10)

    const user = await prisma.$transaction(async (tx) => {
      const saved = await tx.user.create({
        data: { name: data.name, email: data.email.trim().toLowerCase(), password: hashedPassword, role: data.role },
        select: { id: true, name: true, email: true, role: true },
      })
      await tx.auditEvent.create({ data: {
        actorId: session.user.id, action: "USUARIO_CREADO", recordType: "User", recordId: saved.id,
        after: { role: saved.role },
      } })
      return saved
    })
    return NextResponse.json(user, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0].message },
        { status: 400 }
      )
    }
    return NextResponse.json(
      { error: "Error al crear el usuario" },
      { status: 500 }
    )
  }
})
