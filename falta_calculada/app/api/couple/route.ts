import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/dal";
import type { PartnerInfo } from "@/lib/auth/dto";

/** GET /api/couple — dados do parceiro(a), se houver vínculo. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  if (!user.coupleId) {
    return NextResponse.json({ partner: null, partnerData: null });
  }

  const partner = await prisma.user.findFirst({
    where: { coupleId: user.coupleId, id: { not: user.id } },
    select: { id: true, displayName: true, document: { select: { data: true } } },
  });

  if (!partner) {
    return NextResponse.json({ partner: null, partnerData: null });
  }

  const info: PartnerInfo = {
    userId: partner.id,
    displayName: partner.displayName ?? "Parceiro(a)",
  };
  return NextResponse.json({ partner: info, partnerData: partner.document?.data ?? null });
}
