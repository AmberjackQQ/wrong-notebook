/**
 * getExamAnalysisAIService 工厂单元测试
 * 试卷分析助手专用 AI 覆盖：配置 examAnalysisAI.apiKey 时走独立厂商，否则回退全局 provider
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('openai', () => ({
    default: class MockOpenAI {
        chat = { completions: { create: vi.fn() } };
    },
}));

vi.mock('@google/genai', () => ({
    GoogleGenAI: class MockGoogleGenAI {
        models = { generateContent: vi.fn() };
    },
}));

vi.mock('@/lib/logger', () => ({
    createLogger: vi.fn(() => ({
        debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), box: vi.fn(), divider: vi.fn(),
    })),
}));

const mockConfig = {
    aiProvider: 'gemini' as string,
    examAnalysisAI: undefined as unknown,
    gemini: { apiKey: 'global-key', model: 'gemini-2.5-flash' },
};

vi.mock('@/lib/config', () => ({
    getAppConfig: vi.fn(() => mockConfig),
    getActiveOpenAIConfig: vi.fn(() => undefined),
}));

import { getExamAnalysisAIService } from '@/lib/ai';
import { OpenAIProvider } from '@/lib/ai/openai-provider';
import { GeminiProvider } from '@/lib/ai/gemini-provider';

describe('getExamAnalysisAIService', () => {
    beforeEach(() => {
        mockConfig.aiProvider = 'gemini';
        mockConfig.examAnalysisAI = undefined;
    });

    it('未配置 examAnalysisAI 时回退全局 provider', () => {
        mockConfig.aiProvider = 'gemini';
        expect(getExamAnalysisAIService()).toBeInstanceOf(GeminiProvider);
    });

    it('配置了 apiKey 时使用专用 OpenAI 兼容 provider（模型透传）', () => {
        mockConfig.examAnalysisAI = {
            provider: 'openai',
            apiKey: 'test-key',
            baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
            model: 'glm-4.5v',
            maxTokens: 32768,
        };
        const svc = getExamAnalysisAIService();
        expect(svc).toBeInstanceOf(OpenAIProvider);
    });

    it('provider 缺省时默认走 openai', () => {
        mockConfig.examAnalysisAI = { apiKey: 'test-key' };
        expect(getExamAnalysisAIService()).toBeInstanceOf(OpenAIProvider);
    });

    it('provider 为 gemini 时使用 GeminiProvider', () => {
        mockConfig.examAnalysisAI = { provider: 'gemini', apiKey: 'test-key', model: 'gemini-2.5-flash' };
        expect(getExamAnalysisAIService()).toBeInstanceOf(GeminiProvider);
    });

    it('只有 apiKey 缺失时才回退全局', () => {
        mockConfig.aiProvider = 'gemini';
        mockConfig.examAnalysisAI = { provider: 'openai', baseUrl: 'https://x', model: 'm' };
        expect(getExamAnalysisAIService()).toBeInstanceOf(GeminiProvider);
    });
});
