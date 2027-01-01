import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authOptions } from "@/lib/auth";
import { getServerSession } from "next-auth";
import { badRequest, unauthorized, internalError } from "@/lib/api-errors";
import { createLogger } from "@/lib/logger";
import { getExamAnalysisAIService } from "@/lib/ai";
import { inferSubjectFromName } from "@/lib/knowledge-tags";
import type { ExamAnalysisImage } from "@/lib/ai/types";

const logger = createLogger('api:wrong-question-analysis');

const MAX_ITEMS = 80;   // 错题条数上限，超出截断并在 prompt 注明
// glm-5.4 思考 token 随图片数膨胀：22 张实测耗尽 16384 max_tokens 致 content 为空，17 张仅需 8.2k，故上限 16
const MAX_IMAGES = 16;  // 附带错题图片上限（题目原图 + 第一张作答图优先）

// GET /api/wrong-question-analysis - 当前用户的错题分析报告列表（摘要）
export async function GET() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
        return unauthorized("Authentication required");
    }

    try {
        const user = await prisma.user.findUnique({ where: { email: session.user.email } });
        if (!user) return unauthorized("User not found");

        const reports = await prisma.examAnalysisReport.findMany({
            where: { userId: user.id, type: 'wrongQuestions' },
            orderBy: { createdAt: 'desc' },
            select: {
                id: true,
                examName: true,
                studentName: true,
                classInfo: true,
                sourceName: true,
                createdAt: true,
            },
        });

        return NextResponse.json({ reports });
    } catch (error) {
        logger.error({ error }, 'Error listing wrong-question analysis reports');
        return internalError("Failed to list wrong-question analysis reports");
    }
}

// POST /api/wrong-question-analysis - JSON：{ subjectId, sources[], studentName?, classInfo? } → 检索错题 → AI 分析 → 落库
export async function POST(req: Request) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
        return unauthorized("Authentication required");
    }

    try {
        const user = await prisma.user.findUnique({ where: { email: session.user.email } });
        if (!user) return unauthorized("User not found");

        const body = await req.json().catch(() => null);
        const subjectId = typeof body?.subjectId === 'string' ? body.subjectId : '';
        if (!subjectId) return badRequest("subjectId is required");

        const rawSources: unknown[] = Array.isArray(body?.sources) ? body.sources : [];
        const sources = [...new Set(
            rawSources
                .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
                .map((s) => s.trim())
        )];
        if (sources.length === 0) {
            return badRequest("请至少选择一个题目来源");
        }

        const studentName = typeof body?.studentName === 'string' ? body.studentName.trim() : '';
        const classInfo = typeof body?.classInfo === 'string' ? body.classInfo.trim() : '';

        const subject = await prisma.subject.findUnique({ where: { id: subjectId } });
        if (!subject || subject.userId !== user.id) {
            return badRequest("Notebook not found");
        }

        const wrongItems = await prisma.errorItem.findMany({
            where: { userId: user.id, subjectId, paperLevel: { in: sources } },
            select: {
                questionNumber: true,
                questionText: true,
                wrongAnswerText: true,
                mistakeAnalysis: true,
                analysis: true,
                originalImageUrl: true,
                answerImages: true,
                paperLevel: true,
                tags: { select: { id: true, name: true } },
            },
            orderBy: { createdAt: 'asc' },
        });
        if (wrongItems.length === 0) {
            return badRequest("选中的题目来源下没有错题");
        }
        const truncated = wrongItems.length > MAX_ITEMS;
        const items = truncated ? wrongItems.slice(0, MAX_ITEMS) : wrongItems;

        // 知识点 → 教材章节路径：从标签树向上回溯（如"高二上 / 第2章 圆锥曲线 / 2.1 椭圆"）
        const subjectKey = inferSubjectFromName(subject.name) || 'other';
        const subjectTags = await prisma.knowledgeTag.findMany({
            where: { subject: subjectKey, OR: [{ isSystem: true }, { userId: user.id }] },
            select: { id: true, name: true, parentId: true },
        });
        const tagMap = new Map(subjectTags.map((t) => [t.id, t]));
        const chapterPathFor = (tagId: string): string => {
            const names: string[] = [];
            let cur = tagMap.get(tagId);
            let depth = 0;
            while (cur && depth < 10) {
                names.unshift(cur.name);
                cur = cur.parentId ? tagMap.get(cur.parentId) : undefined;
                depth++;
            }
            return names.join(' / ');
        };

        const itemTexts = items.map((it) => ({
            source: it.paperLevel || '',
            questionNumber: it.questionNumber || '',
            questionText: (it.questionText || '').slice(0, 800),
            wrongAnswerText: (it.wrongAnswerText || '').slice(0, 500),
            mistakeAnalysis: (it.mistakeAnalysis || '').slice(0, 300),
            analysis: (it.analysis || '').slice(0, 500),
            knowledgePoints: it.tags.map((t) => t.name),
            chapterPaths: it.tags.map((t) => chapterPathFor(t.id)).filter(Boolean),
        }));

        const wrongItemsText = `以下是错题本中 ${sources.length} 个题目来源（${sources.join('、')}）共 ${items.length} 道已确认错题${truncated ? `（错题总数超过 ${MAX_ITEMS}，仅保留前 ${MAX_ITEMS} 道）` : ''}（JSON 数组，每条 source 为该题的题目来源名，含题号/题目/学生错误作答/错因/正确解析/知识点/教材章节路径）：\n`
            + JSON.stringify(itemTexts, null, 1);

        // 收集错题图片：每题取题目原图 + 第一张作答图，全局限量
        const images: ExamAnalysisImage[] = [];
        const pushDataUrl = (dataUrl: unknown) => {
            if (images.length >= MAX_IMAGES || typeof dataUrl !== 'string') return;
            const m = dataUrl.match(/^data:([^;,]+);base64,(.+)$/);
            if (m) images.push({ mimeType: m[1], data: m[2] });
        };
        for (const it of items) {
            pushDataUrl(it.originalImageUrl);
            if (it.answerImages) {
                try {
                    const arr = JSON.parse(it.answerImages);
                    if (Array.isArray(arr) && arr.length > 0) pushDataUrl(arr[0]?.dataUrl);
                } catch {
                    // answerImages 非法 JSON 时跳过作答图
                }
            }
        }

        const ai = getExamAnalysisAIService();
        const result = await ai.analyzeWrongQuestions(images, {
            studentName: studentName || undefined,
            classInfo: classInfo || undefined,
            sources,
            wrongItemsText,
            attachedImageCount: images.length,
            truncated,
        });

        const saved = await prisma.examAnalysisReport.create({
            data: {
                userId: user.id,
                type: 'wrongQuestions',
                examName: result.examName || `错题分析：${sources.join('、')}`,
                studentName: studentName || result.studentName || null,
                classInfo: classInfo || result.classInfo || null,
                score: null,
                fullScore: null,
                sourceName: sources.join('、'),
                resultJson: JSON.stringify(result),
            },
        });

        logger.info({ reportId: saved.id, examName: saved.examName, questions: items.length, images: images.length }, 'Wrong-question analysis saved');
        return NextResponse.json({ id: saved.id, report: result });
    } catch (error) {
        logger.error({ error }, 'Error running wrong-question analysis');
        const msg = error instanceof Error ? error.message : '';
        if (msg.startsWith('AI_')) {
            return NextResponse.json({ error: { code: 'AI_ERROR', message: msg } }, { status: 502 });
        }
        return internalError("Failed to run wrong-question analysis");
    }
}
