import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authOptions } from "@/lib/auth";
import { getServerSession } from "next-auth";
import { badRequest, unauthorized, internalError } from "@/lib/api-errors";
import { createLogger } from "@/lib/logger";
import { getExamAnalysisAIService } from "@/lib/ai";
import type { ExamAnalysisImage } from "@/lib/ai/types";

const logger = createLogger('api:exam-analysis');

const MAX_IMAGES = 40; // 试卷 + 学生作答总页数上限
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);

// GET /api/exam-analysis - 当前用户的分析报告列表（摘要）
export async function GET() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
        return unauthorized("Authentication required");
    }

    try {
        const user = await prisma.user.findUnique({ where: { email: session.user.email } });
        if (!user) return unauthorized("User not found");

        const reports = await prisma.examAnalysisReport.findMany({
            where: { userId: user.id, type: 'exam' },
            orderBy: { createdAt: 'desc' },
            select: {
                id: true,
                examName: true,
                studentName: true,
                classInfo: true,
                score: true,
                fullScore: true,
                sourceName: true,
                createdAt: true,
            },
        });

        return NextResponse.json({ reports });
    } catch (error) {
        logger.error({ error }, 'Error listing exam analysis reports');
        return internalError("Failed to list exam analysis reports");
    }
}

// POST /api/exam-analysis - multipart：试卷图片（必填）+ 学生作答图片（可选）→ AI 分析 → 落库
export async function POST(req: Request) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
        return unauthorized("Authentication required");
    }

    try {
        const user = await prisma.user.findUnique({ where: { email: session.user.email } });
        if (!user) return unauthorized("User not found");

        const form = await req.formData();
        const paperFiles = form.getAll("paperImages").filter((v): v is File => v instanceof File && v.size > 0);
        const studentFiles = form.getAll("studentImages").filter((v): v is File => v instanceof File && v.size > 0);

        if (paperFiles.length === 0) {
            return badRequest("请至少上传一张试卷图片");
        }
        if (paperFiles.length + studentFiles.length > MAX_IMAGES) {
            return badRequest(`图片总数不能超过 ${MAX_IMAGES} 张`);
        }

        const subjectId = String(form.get("subjectId") || "");
        if (!subjectId) return badRequest("subjectId is required");
        const subject = await prisma.subject.findUnique({ where: { id: subjectId } });
        if (!subject || subject.userId !== user.id) {
            return badRequest("Notebook not found");
        }

        const sourceName = String(form.get("sourceName") || "").trim();
        const studentName = String(form.get("studentName") || "").trim();
        const classInfo = String(form.get("classInfo") || "").trim();
        const examNameHint = String(form.get("examNameHint") || "").trim();

        // 错题匹配：按题目来源取错题全文注入 prompt
        let wrongItemsText: string | undefined;
        if (sourceName) {
            const wrongItems = await prisma.errorItem.findMany({
                where: { userId: user.id, subjectId, paperLevel: sourceName },
                select: {
                    questionNumber: true,
                    questionText: true,
                    wrongAnswerText: true,
                    mistakeAnalysis: true,
                    analysis: true,
                    tags: { select: { name: true } },
                },
            });
            if (wrongItems.length > 0) {
                wrongItemsText = `以下是错题本中「${sourceName}」来源的 ${wrongItems.length} 道已确认错题（JSON 数组，含题号/题目/学生错误作答/错因/正确解析/知识点）：\n`
                    + JSON.stringify(wrongItems.map((it) => ({
                        questionNumber: it.questionNumber || '',
                        questionText: (it.questionText || '').slice(0, 800),
                        wrongAnswerText: (it.wrongAnswerText || '').slice(0, 500),
                        mistakeAnalysis: (it.mistakeAnalysis || '').slice(0, 300),
                        analysis: (it.analysis || '').slice(0, 500),
                        knowledgePoints: it.tags.map((t) => t.name),
                    })), null, 1);
            }
        }

        // base64 编码（AI 层需要 data 不含前缀）
        const toImage = async (file: File): Promise<ExamAnalysisImage> => ({
            mimeType: ALLOWED_MIME.has(file.type) ? file.type : 'image/jpeg',
            data: Buffer.from(await file.arrayBuffer()).toString('base64'),
        });
        const paperImages: ExamAnalysisImage[] = [];
        for (const f of paperFiles) paperImages.push(await toImage(f));
        const studentImages: ExamAnalysisImage[] = [];
        for (const f of studentFiles) studentImages.push(await toImage(f));

        const ai = getExamAnalysisAIService();
        const result = await ai.analyzeExamPaper(paperImages, studentImages, {
            studentName: studentName || undefined,
            classInfo: classInfo || undefined,
            examNameHint: examNameHint || undefined,
            wrongItemsText,
            hasStudentAnswers: studentImages.length > 0,
        });

        const saved = await prisma.examAnalysisReport.create({
            data: {
                userId: user.id,
                examName: result.examName || examNameHint || '数学试卷',
                studentName: studentName || result.studentName || null,
                classInfo: classInfo || result.classInfo || null,
                score: Number.isFinite(result.score) ? Math.round(result.score) : null,
                fullScore: Number.isFinite(result.fullScore) ? Math.round(result.fullScore) : null,
                sourceName: sourceName || null,
                resultJson: JSON.stringify(result),
            },
        });

        logger.info({ reportId: saved.id, examName: saved.examName, score: saved.score }, 'Exam analysis saved');
        return NextResponse.json({ id: saved.id, report: result });
    } catch (error) {
        logger.error({ error }, 'Error running exam analysis');
        const msg = error instanceof Error ? error.message : '';
        if (msg.startsWith('AI_')) {
            return NextResponse.json({ error: { code: 'AI_ERROR', message: msg } }, { status: 502 });
        }
        return internalError("Failed to run exam analysis");
    }
}
