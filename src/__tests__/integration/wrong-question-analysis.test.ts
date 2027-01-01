/**
 * /api/wrong-question-analysis API 集成测试
 * 错题分析助手：POST（多选来源→检索错题→章节路径→AI 分析→落库）、GET 列表
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
    mockPrismaUser: {
        findUnique: vi.fn(),
    },
    mockPrismaSubject: {
        findUnique: vi.fn(),
    },
    mockPrismaErrorItem: {
        findMany: vi.fn(),
    },
    mockPrismaReport: {
        findMany: vi.fn(),
        create: vi.fn(),
    },
    mockPrismaTag: {
        findMany: vi.fn(),
    },
    mockAIService: {
        analyzeWrongQuestions: vi.fn(),
    },
    mockSession: {
        user: { email: 'user@example.com' },
        expires: '2027-12-31',
    },
}));

vi.mock('@/lib/prisma', () => ({
    prisma: {
        user: mocks.mockPrismaUser,
        subject: mocks.mockPrismaSubject,
        errorItem: mocks.mockPrismaErrorItem,
        examAnalysisReport: mocks.mockPrismaReport,
        knowledgeTag: mocks.mockPrismaTag,
    },
}));

vi.mock('next-auth', () => ({
    getServerSession: vi.fn(() => Promise.resolve(mocks.mockSession)),
}));

vi.mock('@/lib/auth', () => ({
    authOptions: {},
}));

vi.mock('@/lib/ai', () => ({
    getExamAnalysisAIService: vi.fn(() => mocks.mockAIService),
}));

import { GET, POST } from '@/app/api/wrong-question-analysis/route';
import { getServerSession } from 'next-auth';

const MOCK_USER = { id: 'user-123', email: 'user@example.com' };
const SUBJECT = { id: 'sub-1', name: '数学', userId: 'user-123' };

// 标签树：高二上 → 第2章 圆锥曲线 → 椭圆
const SUBJECT_TAGS = [
    { id: 't-grade', name: '高二上', parentId: null },
    { id: 't-chapter', name: '第2章 圆锥曲线', parentId: 't-grade' },
    { id: 't-ellipse', name: '椭圆', parentId: 't-chapter' },
];

const AI_RESULT = {
    examName: '错题分析：统练四、周测三',
    studentName: '',
    classInfo: '',
    reportType: 'wrongQuestions',
    totalQuestions: 2,
    overall: '错题集中在圆锥曲线板块。',
    knowledgeModules: [{ name: '椭圆', scorePct: 50 }],
    difficulty: [],
    literacy: [{ name: '数学运算', scorePct: 45 }],
    literacyDetails: [],
    lossAnalysis: { totalLost: 2, items: [] },
    suggestions: [],
    examTips: [],
};

function makeItem(overrides: Partial<Record<string, unknown>> = {}) {
    return {
        questionNumber: '11',
        questionText: '已知椭圆长轴长为 4，求标准方程',
        wrongAnswerText: 'b = 2 时写成 x²/4 + y²/2 = 1',
        mistakeAnalysis: '短轴长误当半轴',
        analysis: 'a = 2, b = √3',
        originalImageUrl: 'data:image/jpeg;base64,AAA=',
        answerImages: JSON.stringify([{ id: 'a1', dataUrl: 'data:image/png;base64,BBB=', name: 'answer.png' }]),
        paperLevel: '高二第一学期数学统练四',
        tags: [{ id: 't-ellipse', name: '椭圆' }],
        ...overrides,
    };
}

function makeRequest(body: unknown): Request {
    return { url: 'http://localhost/api/wrong-question-analysis', json: async () => body } as unknown as Request;
}

describe('/api/wrong-question-analysis POST', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.mockPrismaUser.findUnique.mockResolvedValue(MOCK_USER);
        mocks.mockPrismaSubject.findUnique.mockResolvedValue(SUBJECT);
        mocks.mockPrismaTag.findMany.mockResolvedValue(SUBJECT_TAGS);
        mocks.mockPrismaErrorItem.findMany.mockResolvedValue([makeItem()]);
        mocks.mockAIService.analyzeWrongQuestions.mockResolvedValue(AI_RESULT);
        mocks.mockPrismaReport.create.mockResolvedValue({ id: 'report-1' });
        vi.mocked(getServerSession).mockResolvedValue(mocks.mockSession as never);
    });

    it('未登录返回 401', async () => {
        vi.mocked(getServerSession).mockResolvedValueOnce(null as never);
        const res = await POST(makeRequest({ subjectId: 'sub-1', sources: ['统练四'] }));
        expect(res.status).toBe(401);
        expect(mocks.mockAIService.analyzeWrongQuestions).not.toHaveBeenCalled();
    });

    it('缺少 subjectId 返回 400', async () => {
        const res = await POST(makeRequest({ sources: ['统练四'] }));
        expect(res.status).toBe(400);
    });

    it('未选任何有效来源返回 400', async () => {
        expect((await POST(makeRequest({ subjectId: 'sub-1' }))).status).toBe(400);
        expect((await POST(makeRequest({ subjectId: 'sub-1', sources: [] }))).status).toBe(400);
        expect((await POST(makeRequest({ subjectId: 'sub-1', sources: ['', '   '] }))).status).toBe(400);
        expect(mocks.mockPrismaErrorItem.findMany).not.toHaveBeenCalled();
    });

    it('错题本不存在或非本人返回 400', async () => {
        mocks.mockPrismaSubject.findUnique.mockResolvedValueOnce(null);
        expect((await POST(makeRequest({ subjectId: 'sub-x', sources: ['统练四'] }))).status).toBe(400);

        mocks.mockPrismaSubject.findUnique.mockResolvedValueOnce({ ...SUBJECT, userId: 'someone-else' });
        expect((await POST(makeRequest({ subjectId: 'sub-x', sources: ['统练四'] }))).status).toBe(400);

        expect(mocks.mockAIService.analyzeWrongQuestions).not.toHaveBeenCalled();
    });

    it('来源下没有错题返回 400', async () => {
        mocks.mockPrismaErrorItem.findMany.mockResolvedValue([]);
        const res = await POST(makeRequest({ subjectId: 'sub-1', sources: ['不存在来源'] }));
        expect(res.status).toBe(400);
        expect(mocks.mockAIService.analyzeWrongQuestions).not.toHaveBeenCalled();
    });

    it('成功分析并落库：检索条件、章节路径、图片、create 数据', async () => {
        const res = await POST(makeRequest({
            subjectId: 'sub-1',
            sources: ['高二第一学期数学统练四', '周测三', '高二第一学期数学统练四'],
            studentName: '李四',
            classInfo: '高二3班',
        }));
        const data = await res.json();

        expect(res.status).toBe(200);
        expect(data.id).toBe('report-1');

        // 来源去重后按 paperLevel in 检索
        expect(mocks.mockPrismaErrorItem.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { userId: 'user-123', subjectId: 'sub-1', paperLevel: { in: ['高二第一学期数学统练四', '周测三'] } },
            })
        );
        // 学科标签按学科 key + 系统或本人标签检索
        expect(mocks.mockPrismaTag.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { subject: 'math', OR: [{ isSystem: true }, { userId: 'user-123' }] },
            })
        );

        const [images, context] = mocks.mockAIService.analyzeWrongQuestions.mock.calls[0];
        // 图片：题目原图 + 第一张作答图，解析出 mimeType/base64 data
        expect(images).toEqual([
            { mimeType: 'image/jpeg', data: 'AAA=' },
            { mimeType: 'image/png', data: 'BBB=' },
        ]);
        expect(context.sources).toEqual(['高二第一学期数学统练四', '周测三']);
        expect(context.attachedImageCount).toBe(2);
        expect(context.truncated).toBe(false);
        expect(context.studentName).toBe('李四');
        expect(context.classInfo).toBe('高二3班');

        // 错题清单：来源、题干、错答、错因、解析、知识点、教材章节路径（标签树向上回溯）
        const list = JSON.parse(context.wrongItemsText.slice(context.wrongItemsText.indexOf('[')));
        expect(list).toHaveLength(1);
        expect(list[0].source).toBe('高二第一学期数学统练四');
        expect(list[0].chapterPaths).toEqual(['高二上 / 第2章 圆锥曲线 / 椭圆']);
        expect(list[0].knowledgePoints).toEqual(['椭圆']);
        expect(context.wrongItemsText).toContain('共 1 道已确认错题');

        expect(mocks.mockPrismaReport.create).toHaveBeenCalledWith({
            data: expect.objectContaining({
                userId: 'user-123',
                type: 'wrongQuestions',
                examName: AI_RESULT.examName,
                studentName: '李四',
                classInfo: '高二3班',
                score: null,
                fullScore: null,
                sourceName: '高二第一学期数学统练四、周测三',
                resultJson: JSON.stringify(AI_RESULT),
            }),
        });
    });

    it('非法 dataUrl 图片被跳过', async () => {
        mocks.mockPrismaErrorItem.findMany.mockResolvedValue([
            makeItem({ originalImageUrl: '/uploads/not-a-dataurl.jpg', answerImages: null }),
        ]);
        await POST(makeRequest({ subjectId: 'sub-1', sources: ['统练四'] }));

        const [images] = mocks.mockAIService.analyzeWrongQuestions.mock.calls[0];
        expect(images).toEqual([]);
    });

    it('图片超过 16 张时截断', async () => {
        const items = Array.from({ length: 13 }, (_, i) => makeItem({ questionNumber: String(i + 1) }));
        mocks.mockPrismaErrorItem.findMany.mockResolvedValue(items);
        await POST(makeRequest({ subjectId: 'sub-1', sources: ['统练四'] }));

        const [images] = mocks.mockAIService.analyzeWrongQuestions.mock.calls[0];
        expect(images).toHaveLength(16);
    });

    it('错题超过 80 条时截断并在 prompt 注明', async () => {
        const items = Array.from({ length: 81 }, (_, i) => makeItem({ questionNumber: String(i + 1) }));
        mocks.mockPrismaErrorItem.findMany.mockResolvedValue(items);
        await POST(makeRequest({ subjectId: 'sub-1', sources: ['统练四'] }));

        const [images, context] = mocks.mockAIService.analyzeWrongQuestions.mock.calls[0];
        expect(context.truncated).toBe(true);
        expect(context.wrongItemsText).toContain('仅保留前 80 道');
        const list = JSON.parse(context.wrongItemsText.slice(context.wrongItemsText.indexOf('[')));
        expect(list).toHaveLength(80);
        // 图片收集同样只针对截断后的 80 条（160 张候选 → 16 张上限）
        expect(images).toHaveLength(16);
    });

    it('AI 错误（AI_ 前缀）返回 502 且不落库', async () => {
        mocks.mockAIService.analyzeWrongQuestions.mockRejectedValueOnce(new Error('AI_ANALYZE_FAILED: rate limit'));
        const res = await POST(makeRequest({ subjectId: 'sub-1', sources: ['统练四'] }));
        expect(res.status).toBe(502);
        const data = await res.json();
        expect(data.error.code).toBe('AI_ERROR');
        expect(mocks.mockPrismaReport.create).not.toHaveBeenCalled();
    });
});

describe('/api/wrong-question-analysis GET 列表', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.mockPrismaUser.findUnique.mockResolvedValue(MOCK_USER);
        vi.mocked(getServerSession).mockResolvedValue(mocks.mockSession as never);
    });

    it('未登录返回 401', async () => {
        vi.mocked(getServerSession).mockResolvedValueOnce(null as never);
        const res = await GET();
        expect(res.status).toBe(401);
    });

    it('只返回错题分析类型报告摘要（type 过滤、不含 resultJson/score）', async () => {
        const rows = [{ id: 'r1', examName: '错题分析：统练四' }];
        mocks.mockPrismaReport.findMany.mockResolvedValue(rows);

        const res = await GET();
        const data = await res.json();

        expect(res.status).toBe(200);
        expect(data.reports).toEqual(rows);
        expect(mocks.mockPrismaReport.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { userId: 'user-123', type: 'wrongQuestions' },
                orderBy: { createdAt: 'desc' },
                select: expect.not.objectContaining({ resultJson: true }),
            })
        );
    });
});
