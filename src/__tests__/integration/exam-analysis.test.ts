/**
 * /api/exam-analysis API 集成测试
 * 数学试卷分析助手：POST（multipart 上传→AI 分析→落库）、GET 列表、GET/DELETE 详情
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
        findUnique: vi.fn(),
        create: vi.fn(),
        delete: vi.fn(),
    },
    mockAIService: {
        analyzeExamPaper: vi.fn(),
    },
    mockSession: {
        user: { email: 'user@example.com' },
        expires: '2025-12-31',
    },
}));

vi.mock('@/lib/prisma', () => ({
    prisma: {
        user: mocks.mockPrismaUser,
        subject: mocks.mockPrismaSubject,
        errorItem: mocks.mockPrismaErrorItem,
        examAnalysisReport: mocks.mockPrismaReport,
    },
}));

vi.mock('next-auth', () => ({
    getServerSession: vi.fn(() => Promise.resolve(mocks.mockSession)),
}));

vi.mock('@/lib/auth', () => ({
    authOptions: {},
}));

vi.mock('@/lib/ai', () => ({
    getAIService: vi.fn(() => mocks.mockAIService),
    getExamAnalysisAIService: vi.fn(() => mocks.mockAIService),
}));

import { GET, POST } from '@/app/api/exam-analysis/route';
import { GET as GET_ONE, DELETE } from '@/app/api/exam-analysis/[id]/route';
import { getServerSession } from 'next-auth';

const MOCK_USER = { id: 'user-123', email: 'user@example.com' };
const SUBJECT = { id: 'sub-1', name: '数学', userId: 'user-123' };

const AI_RESULT = {
    examName: '人大附中高二上学期数学统练4',
    studentName: '',
    classInfo: '',
    score: 70,
    fullScore: 100,
    choiceScore: '32/40 (80%)',
    nonChoiceScore: '38/60 (63%)',
    overall: '整体表现良好。',
    knowledgeModules: [],
    difficulty: [],
    literacy: [],
    literacyDetails: [],
    lossAnalysis: { totalLost: 30, items: [] },
    suggestions: [],
    examTips: [],
};

const WRONG_ITEMS = [
    {
        questionNumber: '12',
        questionText: '已知椭圆离心率为 e，求 e 的取值范围',
        wrongAnswerText: 'e = 2',
        mistakeAnalysis: '混淆了离心率取值范围',
        analysis: '椭圆离心率 0 < e < 1',
        tags: [{ name: '椭圆' }],
    },
];

// jsdom 的 File 没有 arrayBuffer()，路由用它读字节，这里补上
function makeImageFile(name = 'paper.jpg'): File {
    const bytes = new Uint8Array([0xff, 0xd8, 0xff]);
    const file = new File([bytes], name, { type: 'image/jpeg' });
    Object.defineProperty(file, 'arrayBuffer', { value: async () => bytes.buffer.slice(0) });
    return file;
}

function makeForm(opts?: { subjectId?: string; sourceName?: string; withStudent?: boolean }): FormData {
    const fd = new FormData();
    fd.append('paperImages', makeImageFile('paper.jpg'));
    if (opts?.withStudent) fd.append('studentImages', makeImageFile('student.jpg'));
    fd.append('subjectId', opts?.subjectId ?? 'sub-1');
    if (opts?.sourceName) fd.append('sourceName', opts.sourceName);
    return fd;
}

// jsdom 环境的 Request 没有 formData()，用桩对象替代（POST 路由只用到 formData）
function makeUploadRequest(fd: FormData): Request {
    return { url: 'http://localhost/api/exam-analysis', formData: async () => fd } as unknown as Request;
}

function makeDetailRequest(id: string): Request {
    return new Request(`http://localhost/api/exam-analysis/${id}`);
}

function makeDetailParams(id: string) {
    return { params: Promise.resolve({ id }) };
}

describe('/api/exam-analysis POST', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.mockPrismaUser.findUnique.mockResolvedValue(MOCK_USER);
        mocks.mockAIService.analyzeExamPaper.mockResolvedValue(AI_RESULT);
        vi.mocked(getServerSession).mockResolvedValue(mocks.mockSession as never);
    });

    it('未登录返回 401', async () => {
        vi.mocked(getServerSession).mockResolvedValueOnce(null as never);
        const res = await POST(makeUploadRequest(makeForm()));
        expect(res.status).toBe(401);
        expect(mocks.mockAIService.analyzeExamPaper).not.toHaveBeenCalled();
    });

    it('缺少试卷图片返回 400', async () => {
        const fd = new FormData();
        fd.append('subjectId', 'sub-1');
        const res = await POST(makeUploadRequest(fd));
        expect(res.status).toBe(400);
        expect(mocks.mockAIService.analyzeExamPaper).not.toHaveBeenCalled();
    });

    it('缺少 subjectId 返回 400', async () => {
        const fd = new FormData();
        fd.append('paperImages', makeImageFile());
        const res = await POST(makeUploadRequest(fd));
        expect(res.status).toBe(400);
    });

    it('错题本不存在或非本人返回 400', async () => {
        mocks.mockPrismaSubject.findUnique.mockResolvedValueOnce(null);
        expect((await POST(makeUploadRequest(makeForm({ subjectId: 'sub-x' })))).status).toBe(400);

        mocks.mockPrismaSubject.findUnique.mockResolvedValueOnce({ ...SUBJECT, userId: 'someone-else' });
        expect((await POST(makeUploadRequest(makeForm()))).status).toBe(400);

        expect(mocks.mockAIService.analyzeExamPaper).not.toHaveBeenCalled();
    });

    it('成功分析并落库，返回报告 id', async () => {
        mocks.mockPrismaSubject.findUnique.mockResolvedValue(SUBJECT);
        mocks.mockPrismaReport.create.mockResolvedValue({ id: 'report-1' });

        const res = await POST(makeUploadRequest(makeForm({ withStudent: true })));
        const data = await res.json();

        expect(res.status).toBe(200);
        expect(data.id).toBe('report-1');
        expect(mocks.mockAIService.analyzeExamPaper).toHaveBeenCalledTimes(1);

        const [paperImages, studentImages, context] = mocks.mockAIService.analyzeExamPaper.mock.calls[0];
        expect(paperImages).toHaveLength(1);
        expect(studentImages).toHaveLength(1);
        expect(context.hasStudentAnswers).toBe(true);

        expect(mocks.mockPrismaReport.create).toHaveBeenCalledWith({
            data: expect.objectContaining({
                userId: 'user-123',
                examName: AI_RESULT.examName,
                score: 70,
                fullScore: 100,
                sourceName: null,
                resultJson: JSON.stringify(AI_RESULT),
            }),
        });
    });

    it('指定题目来源时应该查询错题并注入上下文', async () => {
        mocks.mockPrismaSubject.findUnique.mockResolvedValue(SUBJECT);
        mocks.mockPrismaErrorItem.findMany.mockResolvedValue(WRONG_ITEMS);
        mocks.mockPrismaReport.create.mockResolvedValue({ id: 'report-2' });

        const res = await POST(makeUploadRequest(makeForm({ sourceName: '高二第一学期数学统练四' })));
        expect(res.status).toBe(200);

        expect(mocks.mockPrismaErrorItem.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { userId: 'user-123', subjectId: 'sub-1', paperLevel: '高二第一学期数学统练四' },
            })
        );

        const context = mocks.mockAIService.analyzeExamPaper.mock.calls[0][2];
        expect(context.wrongItemsText).toContain('高二第一学期数学统练四');
        expect(context.wrongItemsText).toContain('椭圆离心率');
        expect(context.wrongItemsText).toContain('e = 2');
        expect(context.wrongItemsText).toContain('椭圆');
        expect(context.hasStudentAnswers).toBe(false);
    });

    it('未指定题目来源时不查询错题', async () => {
        mocks.mockPrismaSubject.findUnique.mockResolvedValue(SUBJECT);
        mocks.mockPrismaReport.create.mockResolvedValue({ id: 'report-3' });

        await POST(makeUploadRequest(makeForm()));
        expect(mocks.mockPrismaErrorItem.findMany).not.toHaveBeenCalled();

        const context = mocks.mockAIService.analyzeExamPaper.mock.calls[0][2];
        expect(context.wrongItemsText).toBeUndefined();
    });

    it('来源无错题时不注入错题上下文', async () => {
        mocks.mockPrismaSubject.findUnique.mockResolvedValue(SUBJECT);
        mocks.mockPrismaErrorItem.findMany.mockResolvedValue([]);
        mocks.mockPrismaReport.create.mockResolvedValue({ id: 'report-4' });

        await POST(makeUploadRequest(makeForm({ sourceName: '不存在来源' })));
        const context = mocks.mockAIService.analyzeExamPaper.mock.calls[0][2];
        expect(context.wrongItemsText).toBeUndefined();
    });

    it('表单学生信息优先于 AI 结果落库', async () => {
        mocks.mockPrismaSubject.findUnique.mockResolvedValue(SUBJECT);
        mocks.mockPrismaReport.create.mockResolvedValue({ id: 'report-5' });

        const fd = makeForm();
        fd.append('studentName', '李四');
        fd.append('classInfo', '高二3班');
        fd.append('examNameHint', '期末考试');
        await POST(makeUploadRequest(fd));

        expect(mocks.mockPrismaReport.create).toHaveBeenCalledWith({
            data: expect.objectContaining({
                studentName: '李四',
                classInfo: '高二3班',
                examName: AI_RESULT.examName,
            }),
        });
    });

    it('AI 错误（AI_ 前缀）返回 502', async () => {
        mocks.mockPrismaSubject.findUnique.mockResolvedValue(SUBJECT);
        mocks.mockAIService.analyzeExamPaper.mockRejectedValueOnce(new Error('AI_ANALYZE_FAILED: quota exceeded'));

        const res = await POST(makeUploadRequest(makeForm()));
        expect(res.status).toBe(502);
        const data = await res.json();
        expect(data.error.code).toBe('AI_ERROR');
        expect(mocks.mockPrismaReport.create).not.toHaveBeenCalled();
    });
});

describe('/api/exam-analysis GET 列表', () => {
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

    it('返回当前用户报告摘要（不含 resultJson）', async () => {
        const rows = [{ id: 'r1', examName: '统练4', score: 70 }];
        mocks.mockPrismaReport.findMany.mockResolvedValue(rows);

        const res = await GET();
        const data = await res.json();

        expect(res.status).toBe(200);
        expect(data.reports).toEqual(rows);
        expect(mocks.mockPrismaReport.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { userId: 'user-123', type: 'exam' },
                orderBy: { createdAt: 'desc' },
                select: expect.not.objectContaining({ resultJson: true }),
            })
        );
    });
});

describe('/api/exam-analysis/[id] GET / DELETE', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.mockPrismaUser.findUnique.mockResolvedValue(MOCK_USER);
        vi.mocked(getServerSession).mockResolvedValue(mocks.mockSession as never);
    });

    it('GET 未登录返回 401', async () => {
        vi.mocked(getServerSession).mockResolvedValueOnce(null as never);
        const res = await GET_ONE(makeDetailRequest('r1'), makeDetailParams('r1'));
        expect(res.status).toBe(401);
    });

    it('GET 返回本人报告详情', async () => {
        const report = { id: 'r1', userId: 'user-123', examName: '统练4', resultJson: '{}' };
        mocks.mockPrismaReport.findUnique.mockResolvedValue(report);

        const res = await GET_ONE(makeDetailRequest('r1'), makeDetailParams('r1'));
        const data = await res.json();

        expect(res.status).toBe(200);
        expect(data.report).toEqual(report);
    });

    it('GET 报告不存在或非本人返回 404', async () => {
        mocks.mockPrismaReport.findUnique.mockResolvedValueOnce(null);
        expect((await GET_ONE(makeDetailRequest('r-missing'), makeDetailParams('r-missing'))).status).toBe(404);

        mocks.mockPrismaReport.findUnique.mockResolvedValueOnce({ id: 'r2', userId: 'someone-else' });
        expect((await GET_ONE(makeDetailRequest('r2'), makeDetailParams('r2'))).status).toBe(404);
    });

    it('DELETE 删除本人报告', async () => {
        mocks.mockPrismaReport.findUnique.mockResolvedValue({ id: 'r1', userId: 'user-123' });
        mocks.mockPrismaReport.delete.mockResolvedValue({ id: 'r1' });

        const res = await DELETE(makeDetailRequest('r1'), makeDetailParams('r1'));
        const data = await res.json();

        expect(res.status).toBe(200);
        expect(data.success).toBe(true);
        expect(mocks.mockPrismaReport.delete).toHaveBeenCalledWith({ where: { id: 'r1' } });
    });

    it('DELETE 非本人报告返回 404 且不删除', async () => {
        mocks.mockPrismaReport.findUnique.mockResolvedValue({ id: 'r2', userId: 'someone-else' });

        const res = await DELETE(makeDetailRequest('r2'), makeDetailParams('r2'));
        expect(res.status).toBe(404);
        expect(mocks.mockPrismaReport.delete).not.toHaveBeenCalled();
    });
});
