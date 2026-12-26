/**
 * 试卷分析：parseExamAnalysisJson / ExamAnalysisSchema / generateExamAnalysisPrompt 单元测试
 */
import { describe, it, expect } from 'vitest';
import { ExamAnalysisSchema, parseExamAnalysisJson } from '@/lib/ai/schema';
import {
    generateExamAnalysisPrompt,
    DEFAULT_EXAM_ANALYSIS_TEMPLATE,
    DEFAULT_EXAM_ANALYSIS_EXAMPLE,
} from '@/lib/ai/prompts';

const VALID_REPORT = {
    examName: '人大附中高二上学期数学统练4',
    studentName: '张三',
    classInfo: '高二17班 · 学号18',
    score: 70,
    fullScore: 100,
    choiceScore: '32/40 (80%)',
    nonChoiceScore: '38/60 (63%)',
    overall: '本次考试整体表现良好，圆锥曲线部分失分较多。',
    knowledgeModules: [
        { name: '直线与方程', scorePct: 100 },
        { name: '圆锥曲线', scorePct: 58 },
    ],
    difficulty: [
        { level: '基础题', got: 50, total: 50 },
        { level: '中档题', got: 15, total: 19 },
        { level: '难题', got: 5, total: 31 },
    ],
    literacy: [
        { name: '数学运算', scorePct: 71 },
        { name: '直观想象', scorePct: 100 },
    ],
    literacyDetails: [
        { name: '数学运算', got: 34, total: 48 },
        { name: '直观想象', got: 14, total: 14 },
    ],
    lossAnalysis: {
        totalLost: 30,
        items: [
            {
                title: '圆锥曲线运算失分',
                lostPoints: 12,
                questions: '第19、20题',
                problem: '联立消元时运算出错',
                improvement: '限时训练设线-联立-消元流程',
            },
        ],
    },
    suggestions: [
        {
            title: '专项突破圆锥曲线',
            practicePoint: '每天2道联立消元题',
            selfCheck: '能独立完成设线-联立-消元全流程',
        },
    ],
    examTips: ['运算分步写，结果代回检验'],
};

describe('ExamAnalysisSchema 宽松解析', () => {
    it('应该接受完整合法的报告', () => {
        const result = ExamAnalysisSchema.safeParse(VALID_REPORT);
        expect(result.success).toBe(true);
    });

    it('字符串数字应该被 coerce 为数值', () => {
        const result = ExamAnalysisSchema.safeParse({
            ...VALID_REPORT,
            score: '70',
            fullScore: '100',
            difficulty: [{ level: '基础题', got: '50', total: '50' }],
        });
        expect(result.success).toBe(true);
        if (result.success) {
            expect(result.data.score).toBe(70);
            expect(result.data.fullScore).toBe(100);
            expect(result.data.difficulty[0].got).toBe(50);
        }
    });

    it('可选数组字段缺失时使用默认值', () => {
        const { knowledgeModules, difficulty, literacy, literacyDetails, suggestions, examTips, ...minimal } = VALID_REPORT;
        const result = ExamAnalysisSchema.safeParse({
            ...minimal,
            lossAnalysis: { totalLost: 30, items: [] },
        });
        expect(result.success).toBe(true);
        if (result.success) {
            expect(result.data.knowledgeModules).toEqual([]);
            expect(result.data.difficulty).toEqual([]);
            expect(result.data.literacy).toEqual([]);
            expect(result.data.literacyDetails).toEqual([]);
            expect(result.data.suggestions).toEqual([]);
            expect(result.data.examTips).toEqual([]);
        }
    });

    it('examName 为空时回退到默认名称', () => {
        const result = ExamAnalysisSchema.safeParse({ ...VALID_REPORT, examName: '' });
        expect(result.success).toBe(true);
        if (result.success) {
            expect(result.data.examName).toBe('数学试卷');
        }
    });

    it('totalLost 非法时回退 0', () => {
        const result = ExamAnalysisSchema.safeParse({
            ...VALID_REPORT,
            lossAnalysis: { ...VALID_REPORT.lossAnalysis, totalLost: 'abc' },
        });
        expect(result.success).toBe(true);
        if (result.success) {
            expect(result.data.lossAnalysis.totalLost).toBe(0);
        }
    });

    it('overall 缺失时应该解析失败（必填）', () => {
        const { overall, ...noOverall } = VALID_REPORT;
        const result = ExamAnalysisSchema.safeParse(noOverall);
        expect(result.success).toBe(false);
    });

    it('score 缺失时应该解析失败（必填）', () => {
        const { score, ...noScore } = VALID_REPORT;
        const result = ExamAnalysisSchema.safeParse(noScore);
        expect(result.success).toBe(false);
    });
});

describe('parseExamAnalysisJson', () => {
    it('应该解析纯 JSON 文本', () => {
        const parsed = parseExamAnalysisJson(JSON.stringify(VALID_REPORT));
        expect(parsed.examName).toBe(VALID_REPORT.examName);
        expect(parsed.score).toBe(70);
        expect(parsed.knowledgeModules).toHaveLength(2);
    });

    it('应该解析 ```json 围栏包裹的文本', () => {
        const fenced = '```json\n' + JSON.stringify(VALID_REPORT) + '\n```';
        const parsed = parseExamAnalysisJson(fenced);
        expect(parsed.examName).toBe(VALID_REPORT.examName);
    });

    it('应该从前后杂文本中截取 JSON', () => {
        const noisy = '好的，以下是分析结果：\n' + JSON.stringify(VALID_REPORT) + '\n希望对你有帮助。';
        const parsed = parseExamAnalysisJson(noisy);
        expect(parsed.score).toBe(70);
    });

    it('应该通过 jsonrepair 修复尾逗号等格式错误', () => {
        const broken = JSON.stringify(VALID_REPORT, null, 2).replace(
            '"examTips": [\n      "运算分步写，结果代回检验"',
            '"examTips": [\n      "运算分步写，结果代回检验",'
        );
        const parsed = parseExamAnalysisJson(broken);
        expect(parsed.examName).toBe(VALID_REPORT.examName);
        expect(parsed.examTips).toEqual(['运算分步写，结果代回检验']);
    });

    it('缺失可选字段时解析成功并填充默认值', () => {
        const minimal = {
            examName: '期中考试',
            score: 85,
            fullScore: 100,
            overall: '整体不错。',
        };
        const parsed = parseExamAnalysisJson(JSON.stringify(minimal));
        expect(parsed.examName).toBe('期中考试');
        expect(parsed.difficulty).toEqual([]);
        expect(parsed.examTips).toEqual([]);
        expect(parsed.lossAnalysis.totalLost).toBe(0);
    });

    it('overall 等必填字段缺失时应该抛出异常', () => {
        const invalid = JSON.stringify({ examName: '期中考试', score: 85, fullScore: 100 });
        expect(() => parseExamAnalysisJson(invalid)).toThrow();
    });

    it('完全不是 JSON 的文本应该抛出异常', () => {
        expect(() => parseExamAnalysisJson('抱歉，我无法完成这个任务。')).toThrow();
    });
});

describe('generateExamAnalysisPrompt', () => {
    const TEMPLATE_SIGNATURE = '资深的中学数学试卷分析专家';
    const EXAMPLE_SIGNATURE = '"studentName": "鲍冠澄"';
    const DEFAULT_FALLBACK_STUDENT = '（未提供学生姓名与班级信息）';
    const DEFAULT_FALLBACK_WRONG = '（未提供错题记录，请完全依据学生作答图片评分）';

    it('默认参数应该包含默认模板、默认实例与回退文案', () => {
        const prompt = generateExamAnalysisPrompt();
        expect(prompt).toContain(TEMPLATE_SIGNATURE);
        expect(prompt).toContain(EXAMPLE_SIGNATURE);
        expect(prompt).toContain(DEFAULT_FALLBACK_STUDENT);
        expect(prompt).toContain(DEFAULT_FALLBACK_WRONG);
        expect(prompt).not.toContain('{{student_context}}');
        expect(prompt).not.toContain('{{wrong_items_context}}');
        expect(prompt).not.toContain('{{example_report}}');
    });

    it('提供学生与错题信息时应该注入对应内容', () => {
        const prompt = generateExamAnalysisPrompt({
            studentContext: '学生姓名：张三；班级：高二17班',
            wrongItemsContext: '错题记录：第12题 椭圆离心率',
        });
        expect(prompt).toContain('学生姓名：张三；班级：高二17班');
        expect(prompt).toContain('错题记录：第12题 椭圆离心率');
        expect(prompt).not.toContain(DEFAULT_FALLBACK_STUDENT);
        expect(prompt).not.toContain(DEFAULT_FALLBACK_WRONG);
    });

    it('空白字符串输入应该回退到默认文案', () => {
        const prompt = generateExamAnalysisPrompt({
            studentContext: '   ',
            wrongItemsContext: '',
        });
        expect(prompt).toContain(DEFAULT_FALLBACK_STUDENT);
        expect(prompt).toContain(DEFAULT_FALLBACK_WRONG);
    });

    it('自定义模板应该覆盖默认模板并完成变量替换', () => {
        const custom = '自定义指令：学生={{student_context}}；错题={{wrong_items_context}}；示例={{example_report}}';
        const prompt = generateExamAnalysisPrompt({
            customTemplate: custom,
            studentContext: '张三',
            wrongItemsContext: '第12题',
        });
        expect(prompt).toBe('自定义指令：学生=张三；错题=第12题；示例=' + DEFAULT_EXAM_ANALYSIS_EXAMPLE);
        expect(prompt).not.toContain(TEMPLATE_SIGNATURE);
    });

    it('自定义示例应该覆盖默认实例', () => {
        const prompt = generateExamAnalysisPrompt({
            customExample: '{"examName": "自定义示例试卷"}',
        });
        expect(prompt).toContain('"examName": "自定义示例试卷"');
        expect(prompt).not.toContain(EXAMPLE_SIGNATURE);
        expect(prompt).toContain(TEMPLATE_SIGNATURE);
    });

    it('导出的默认模板与实例应为非空字符串', () => {
        expect(DEFAULT_EXAM_ANALYSIS_TEMPLATE.length).toBeGreaterThan(100);
        expect(DEFAULT_EXAM_ANALYSIS_EXAMPLE.length).toBeGreaterThan(100);
    });
});
