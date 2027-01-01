/**
 * 错题分析：WrongQuestionAnalysisSchema / parseWrongQuestionAnalysisJson / generateWrongQuestionAnalysisPrompt 单元测试
 */
import { describe, it, expect } from 'vitest';
import { WrongQuestionAnalysisSchema, parseWrongQuestionAnalysisJson } from '@/lib/ai/schema';
import {
    generateWrongQuestionAnalysisPrompt,
    DEFAULT_WRONG_QUESTION_ANALYSIS_TEMPLATE,
    DEFAULT_WRONG_QUESTION_ANALYSIS_EXAMPLE,
} from '@/lib/ai/prompts';

const VALID_REPORT = {
    examName: '错题分析：统练四、周测三',
    studentName: '张三',
    classInfo: '高二17班 · 学号18',
    reportType: 'wrongQuestions',
    totalQuestions: 8,
    overall: '8道错题集中在圆锥曲线板块，主要错因是运算细节与概念理解偏差。',
    knowledgeModules: [
        { name: '椭圆', scorePct: 60 },
        { name: '双曲线', scorePct: 40 },
    ],
    difficulty: [],
    literacy: [
        { name: '数学运算', scorePct: 45 },
        { name: '逻辑推理', scorePct: 50 },
    ],
    literacyDetails: [],
    lossAnalysis: {
        totalLost: 8,
        items: [
            {
                title: '运算细节失误',
                lostPoints: 3,
                questions: '统练四 11·13',
                problem: '分式方程化简漏除系数',
                improvement: '分步计算并代回检验',
            },
        ],
    },
    suggestions: [
        {
            title: '圆锥曲线基本量辨析',
            practicePoint: '每天2道标准方程求解',
            selfCheck: '无轴长半轴混淆',
        },
    ],
    examTips: ['轴长半轴先分清'],
};

describe('WrongQuestionAnalysisSchema 宽松解析', () => {
    it('完整报告解析通过，字段类型保持', () => {
        const parsed = WrongQuestionAnalysisSchema.parse(VALID_REPORT);
        expect(parsed.examName).toBe('错题分析：统练四、周测三');
        expect(parsed.totalQuestions).toBe(8);
        expect(parsed.reportType).toBe('wrongQuestions');
        expect(parsed.lossAnalysis.items[0].lostPoints).toBe(3);
    });

    it('字符串数字被 coerce 为数值', () => {
        const parsed = WrongQuestionAnalysisSchema.parse({
            ...VALID_REPORT,
            totalQuestions: '8',
            lossAnalysis: { ...VALID_REPORT.lossAnalysis, items: [{ ...VALID_REPORT.lossAnalysis.items[0], lostPoints: '3' }] },
        });
        expect(parsed.totalQuestions).toBe(8);
        expect(parsed.lossAnalysis.items[0].lostPoints).toBe(3);
    });

    it('缺省数组字段自动补空数组（difficulty/literacyDetails 可省略）', () => {
        const parsed = WrongQuestionAnalysisSchema.parse({
            examName: '错题分析',
            reportType: 'wrongQuestions',
            totalQuestions: 5,
            overall: '整体诊断。',
        });
        expect(parsed.difficulty).toEqual([]);
        expect(parsed.literacyDetails).toEqual([]);
        expect(parsed.suggestions).toEqual([]);
        expect(parsed.examTips).toEqual([]);
    });

    it('examName 缺失或非法时 catch 为默认标题', () => {
        const parsed = WrongQuestionAnalysisSchema.parse({ ...VALID_REPORT, examName: 123 });
        expect(parsed.examName).toBe('错题分析报告');
        const parsed2 = WrongQuestionAnalysisSchema.parse({ ...VALID_REPORT, examName: undefined });
        expect(parsed2.examName).toBe('错题分析报告');
    });

    it('reportType 缺省时默认 wrongQuestions；totalQuestions 非法 catch 为 0', () => {
        const parsed = WrongQuestionAnalysisSchema.parse({ ...VALID_REPORT, reportType: undefined, totalQuestions: 'abc' });
        expect(parsed.reportType).toBe('wrongQuestions');
        expect(parsed.totalQuestions).toBe(0);
    });

    it('overall 缺失时解析失败（必填）', () => {
        const { overall: _omitted, ...rest } = VALID_REPORT;
        expect(() => WrongQuestionAnalysisSchema.parse(rest)).toThrow();
    });
});

describe('parseWrongQuestionAnalysisJson', () => {
    it('解析纯 JSON', () => {
        const parsed = parseWrongQuestionAnalysisJson(JSON.stringify(VALID_REPORT));
        expect(parsed.totalQuestions).toBe(8);
    });

    it('解析 markdown 围栏包裹的 JSON', () => {
        const text = '```json\n' + JSON.stringify(VALID_REPORT, null, 2) + '\n```';
        expect(parseWrongQuestionAnalysisJson(text).examName).toBe('错题分析：统练四、周测三');
    });

    it('剥离前后杂文本后取最外层大括号', () => {
        const text = '好的，以下是分析结果：\n' + JSON.stringify(VALID_REPORT) + '\n希望有帮助';
        expect(parseWrongQuestionAnalysisJson(text).totalQuestions).toBe(8);
    });

    it('尾逗号等可修复错误走 jsonrepair 兜底', () => {
        const broken = JSON.stringify(VALID_REPORT, null, 2).replace('"轴长半轴先分清"', '"轴长半轴先分清",');
        const parsed = parseWrongQuestionAnalysisJson(broken);
        expect(parsed.examTips).toEqual(['轴长半轴先分清']);
    });

    it('缺少 overall 时抛错', () => {
        const { overall: _omitted, ...rest } = VALID_REPORT;
        expect(() => parseWrongQuestionAnalysisJson(JSON.stringify(rest))).toThrow();
    });

    it('完全不是 JSON 时抛错', () => {
        expect(() => parseWrongQuestionAnalysisJson('抱歉，我无法完成该任务')).toThrow(/AI 未返回有效的错题分析 JSON/);
    });
});

describe('generateWrongQuestionAnalysisPrompt', () => {
    it('包含模板签名与示例签名', () => {
        const prompt = generateWrongQuestionAnalysisPrompt();
        expect(prompt).toContain('资深的中学数学学习诊断专家');
        expect(prompt).toContain('"totalQuestions": 8');
        expect(DEFAULT_WRONG_QUESTION_ANALYSIS_TEMPLATE).toContain('{{student_context}}');
        expect(DEFAULT_WRONG_QUESTION_ANALYSIS_EXAMPLE).toContain('"reportType": "wrongQuestions"');
    });

    it('未提供学生信息与错题清单时使用回退文案', () => {
        const prompt = generateWrongQuestionAnalysisPrompt();
        expect(prompt).toContain('（未提供学生姓名与班级信息）');
        expect(prompt).toContain('（未提供错题清单）');
    });

    it('注入学生信息与错题清单', () => {
        const prompt = generateWrongQuestionAnalysisPrompt({
            studentContext: '学生姓名：李四',
            wrongItemsContext: '[{"source":"统练四","questionNumber":"11"}]',
        });
        expect(prompt).toContain('学生姓名：李四');
        expect(prompt).toContain('[{"source":"统练四","questionNumber":"11"}]');
        expect(prompt).not.toContain('（未提供错题清单）');
    });

    it('自定义模板与示例覆盖默认值', () => {
        const prompt = generateWrongQuestionAnalysisPrompt({
            customTemplate: '自定义模板 {{wrong_items_context}} {{example_report}}',
            wrongItemsContext: '错题X',
            customExample: '{"custom": true}',
        });
        expect(prompt).toBe('自定义模板 错题X {"custom": true}');
        expect(prompt).not.toContain('资深的中学数学学习诊断专家');
    });
});
