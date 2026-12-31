import { NextResponse } from "next/server"
import { withAuth } from "@/lib/with-auth"
import { correctFundAddition, previewFundCorrection } from "@/lib/fund-correction-service"
import { canCorrectFundAdditions } from "@/lib/fund-corrections"
import { fundErrorResponse, fundPrivateHeaders } from "@/lib/fund-http"

export const GET = withAuth(async (request, session, context) => {
  if (!canCorrectFundAdditions(session.user.role)) return NextResponse.json({ error: "No autorizado" }, { status: 403, headers: fundPrivateHeaders })
  try {
    const { additionId } = await context.params
    const raw = new URL(request.url).searchParams.get("amount")
    const amount = raw?.trim() ? Number(raw) : NaN
    return NextResponse.json(await previewFundCorrection(session.user, additionId, amount), { headers: fundPrivateHeaders })
  } catch (error) { return fundErrorResponse(error) }
})

export const PATCH = withAuth(async (request, session, context) => {
  if (!canCorrectFundAdditions(session.user.role)) return NextResponse.json({ error: "No autorizado" }, { status: 403, headers: fundPrivateHeaders })
  try {
    if (Number(request.headers.get("content-length")) > 5000) return NextResponse.json({ error: "Petición demasiado grande" }, { status: 413, headers: fundPrivateHeaders })
    const text = await request.text()
    if (text.length > 5000) return NextResponse.json({ error: "Petición demasiado grande" }, { status: 413, headers: fundPrivateHeaders })
    const { additionId } = await context.params
    return NextResponse.json(await correctFundAddition(session.user, additionId, JSON.parse(text)), { headers: fundPrivateHeaders })
  } catch (error) { return fundErrorResponse(error) }
})
