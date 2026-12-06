import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authOptions } from "@/lib/auth";
import { getServerSession } from "next-auth";
import { badRequest, unauthorized, internalError } from "@/lib/api-errors";
import { createLogger } from "@/lib/logger";

const logger = createLogger('api:print-stats');

interface PrintStatsRow {
    source: string;
    notPrinted: number;
    printedOnce: number;
    printedTwiceOrMore: number;
}

// GET /api/print-stats?subjectId=X - 按题目来源统计打印次数分布（未打印 / 1次 / 2次及以上）
export async function GET(req: Request) {
    const session = await getServerSession(authOptions);

    if (!session?.user?.email) {
        return unauthorized("Authentication required");
    }

    try {
        const user = await prisma.user.findUnique({
            where: { email: session.user.email },
        });

        if (!user) {
            return unauthorized("User not found");
        }

        const { searchParams } = new URL(req.url);
        const subjectId = searchParams.get("subjectId");
        if (!subjectId) {
            return badRequest("subjectId is required");
        }

        const subject = await prisma.subject.findUnique({
            where: { id: subjectId },
        });

        if (!subject || subject.userId !== user.id) {
            return badRequest("Notebook not found");
        }

        // 数据量为个人错题本量级（数百条），一次取回在内存聚合即可
        const items = await prisma.errorItem.findMany({
            where: { userId: user.id, subjectId },
            select: { paperLevel: true, printCount: true },
        });

        const bySource = new Map<string, PrintStatsRow>();
        for (const item of items) {
            const source = (item.paperLevel || "").trim();
            if (!source) continue;
            const row = bySource.get(source) || { source, notPrinted: 0, printedOnce: 0, printedTwiceOrMore: 0 };
            if (item.printCount === 0) {
                row.notPrinted += 1;
            } else if (item.printCount === 1) {
                row.printedOnce += 1;
            } else {
                row.printedTwiceOrMore += 1;
            }
            bySource.set(source, row);
        }

        const stats = Array.from(bySource.values())
            .sort((a, b) => a.source.localeCompare(b.source, "zh-Hans-CN"));

        logger.info({ subjectId, sources: stats.length }, 'Print stats fetched');
        return NextResponse.json({ stats });
    } catch (error) {
        logger.error({ error }, 'Error fetching print stats');
        return internalError("Failed to fetch print stats");
    }
}
