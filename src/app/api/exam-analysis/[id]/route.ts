import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authOptions } from "@/lib/auth";
import { getServerSession } from "next-auth";
import { unauthorized, notFound, internalError } from "@/lib/api-errors";
import { createLogger } from "@/lib/logger";

const logger = createLogger('api:exam-analysis');

type Params = { params: Promise<{ id: string }> };

// GET /api/exam-analysis/[id] - 报告详情（含完整结果 JSON）
export async function GET(_req: Request, { params }: Params) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
        return unauthorized("Authentication required");
    }

    try {
        const user = await prisma.user.findUnique({ where: { email: session.user.email } });
        if (!user) return unauthorized("User not found");

        const { id } = await params;
        const report = await prisma.examAnalysisReport.findUnique({ where: { id } });
        if (!report || report.userId !== user.id) {
            return notFound("Report not found");
        }

        return NextResponse.json({ report });
    } catch (error) {
        logger.error({ error }, 'Error fetching exam analysis report');
        return internalError("Failed to fetch exam analysis report");
    }
}

// DELETE /api/exam-analysis/[id]
export async function DELETE(_req: Request, { params }: Params) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
        return unauthorized("Authentication required");
    }

    try {
        const user = await prisma.user.findUnique({ where: { email: session.user.email } });
        if (!user) return unauthorized("User not found");

        const { id } = await params;
        const report = await prisma.examAnalysisReport.findUnique({ where: { id } });
        if (!report || report.userId !== user.id) {
            return notFound("Report not found");
        }

        await prisma.examAnalysisReport.delete({ where: { id } });
        return NextResponse.json({ success: true });
    } catch (error) {
        logger.error({ error }, 'Error deleting exam analysis report');
        return internalError("Failed to delete exam analysis report");
    }
}
