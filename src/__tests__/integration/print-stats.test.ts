/**
 * /api/print-stats API 集成测试
 * 按题目来源统计 打印0次 / 1次 / 2次及以上 的错题数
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
    },
}));

vi.mock('next-auth', () => ({
    getServerSession: vi.fn(() => Promise.resolve(mocks.mockSession)),
}));

vi.mock('@/lib/auth', () => ({
    authOptions: {},
}));

import { GET } from '@/app/api/print-stats/route';
import { getServerSession } from 'next-auth';

const MOCK_USER = { id: 'user-123', email: 'user@example.com' };
const SUBJECT = { id: 'sub-1', name: '数学', userId: 'user-123' };

function makeRequest(subjectId?: string) {
    const url = subjectId
        ? `http://localhost/api/print-stats?subjectId=${encodeURIComponent(subjectId)}`
        : 'http://localhost/api/print-stats';
    return new Request(url);
}

describe('/api/print-stats', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.mockPrismaUser.findUnique.mockResolvedValue(MOCK_USER);
        vi.mocked(getServerSession).mockResolvedValue(mocks.mockSession as never);
    });

    it('未登录返回 401', async () => {
        vi.mocked(getServerSession).mockResolvedValueOnce(null as never);
        const res = await GET(makeRequest('sub-1'));
        expect(res.status).toBe(401);
        expect(mocks.mockPrismaErrorItem.findMany).not.toHaveBeenCalled();
    });

    it('缺少 subjectId 返回 400', async () => {
        const res = await GET(makeRequest());
        expect(res.status).toBe(400);
    });

    it('错题本不存在或非本人返回 400', async () => {
        mocks.mockPrismaSubject.findUnique.mockResolvedValueOnce(null);
        expect((await GET(makeRequest('sub-missing'))).status).toBe(400);

        mocks.mockPrismaSubject.findUnique.mockResolvedValueOnce({ ...SUBJECT, userId: 'someone-else' });
        expect((await GET(makeRequest('sub-1'))).status).toBe(400);

        expect(mocks.mockPrismaErrorItem.findMany).not.toHaveBeenCalled();
    });

    it('按来源聚合三档打印次数并按名称排序，空来源跳过', async () => {
        mocks.mockPrismaSubject.findUnique.mockResolvedValue(SUBJECT);
        mocks.mockPrismaErrorItem.findMany.mockResolvedValue([
            { paperLevel: '期中考试', printCount: 0 },
            { paperLevel: '期中考试', printCount: 0 },
            { paperLevel: '期中考试', printCount: 1 },
            { paperLevel: '期末考试', printCount: 2 },
            { paperLevel: '期末考试', printCount: 5 },
            { paperLevel: '  单元卷  ', printCount: 0 },
            { paperLevel: '单元卷', printCount: 1 },
            { paperLevel: null, printCount: 0 },   // 空来源跳过
            { paperLevel: '', printCount: 3 },     // 空来源跳过
        ]);

        const res = await GET(makeRequest('sub-1'));
        const data = await res.json();

        expect(res.status).toBe(200);
        // 名称排序（localeCompare zh 拼音序：末 mò < 中 zhōng）
        expect(data.stats.map((r: { source: string }) => r.source)).toEqual(['单元卷', '期末考试', '期中考试']);
        expect(data.stats[0]).toEqual({ source: '单元卷', notPrinted: 1, printedOnce: 1, printedTwiceOrMore: 0 });
        expect(data.stats[1]).toEqual({ source: '期末考试', notPrinted: 0, printedOnce: 0, printedTwiceOrMore: 2 });
        expect(data.stats[2]).toEqual({ source: '期中考试', notPrinted: 2, printedOnce: 1, printedTwiceOrMore: 0 });
        // 查询只取必要字段且限定本人本错题本
        expect(mocks.mockPrismaErrorItem.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { userId: 'user-123', subjectId: 'sub-1' },
                select: { paperLevel: true, printCount: true },
            })
        );
    });

    it('错题本无题目时返回空数组', async () => {
        mocks.mockPrismaSubject.findUnique.mockResolvedValue(SUBJECT);
        mocks.mockPrismaErrorItem.findMany.mockResolvedValue([]);

        const res = await GET(makeRequest('sub-1'));
        const data = await res.json();

        expect(res.status).toBe(200);
        expect(data.stats).toEqual([]);
    });
});
