import { z } from 'zod';
import { jsonrepair } from 'jsonrepair';

/**
 * Zod schema for validating AI-parsed questions
 * Ensures type safety and business rule compliance
 */
export const ParsedQuestionSchema = z.object({
    questionText: z.string().min(1, "题目文本不能为空"),
    answerText: z.string().min(1, "答案不能为空"),
    analysis: z.string().min(1, "解析不能为空"),
    wrongAnswerText: z.string().optional().default(""),
    mistakeAnalysis: z.string().optional().default(""),
    mistakeStatus: z.enum(["not_attempted", "wrong_attempt", "partially_wrong", "not_yet_ready", "unknown", "focus", "small_mistake", "new_method"]).optional().default("unknown"),
    subject: z.enum([
        "数学", "物理", "化学", "生物",
        "英语", "语文", "历史", "地理",
        "政治", "其他"
    ]),
    knowledgePoints: z.array(z.string()).max(5, "知识点最多 5 个"),
    requiresImage: z.boolean().optional().default(false), // 题目是否依赖图片（如几何题）
});

/**
 * Type inference from Zod schema
 * Use this type instead of manually defining ParsedQuestion
 */
export type ParsedQuestionFromSchema = z.infer<typeof ParsedQuestionSchema>;

/**
 * 知识点标签建议结果（suggestKnowledgeTags）
 */
export const SuggestTagsSchema = z.object({
    knowledgePoints: z.array(z.string().min(1)).min(1).max(8),
});

export type SuggestTagsResult = z.infer<typeof SuggestTagsSchema>;

/**
 * 词汇 AI 例句生成结果（generateVocabExamples）
 */
export const VocabExamplesSchema = z.object({
    examples: z
        .array(
            z.object({
                en: z.string().min(1),
                zh: z.string().min(1),
            })
        )
        .min(1)
        .max(5),
});

export type VocabExamplesFromSchema = z.infer<typeof VocabExamplesSchema>;

/**
 * 文档分类结果（classifyDocument）：知识库 PDF 上传时判断文档类型与学科
 */
export const ClassifyDocumentSchema = z.object({
    docType: z.enum(["textbook", "guide", "exercise", "exam"]),
    subject: z.string().nullable(),
});

export type ClassifyDocumentFromSchema = z.infer<typeof ClassifyDocumentSchema>;

/**
 * 数学试卷分析报告（exam-analysis）：AI 按 prompt 约定返回的 JSON 结构。
 * 数值字段用 coerce 容忍 AI 输出字符串数字。
 */
const LooseNumber = z.coerce.number();

// 试卷分析 / 错题分析共用的报告主体（错题模式下 lossAnalysis.items[].lostPoints 承载"涉及题数"）
const ExamAnalysisReportBase = {
    studentName: z.string().optional().default(''),
    classInfo: z.string().optional().default(''),
    overall: z.string().min(1),
    knowledgeModules: z.array(z.object({ name: z.string(), scorePct: LooseNumber })).default([]),
    difficulty: z.array(z.object({ level: z.string(), got: LooseNumber, total: LooseNumber })).default([]),
    literacy: z.array(z.object({ name: z.string(), scorePct: LooseNumber })).default([]),
    literacyDetails: z.array(z.object({ name: z.string(), got: LooseNumber, total: LooseNumber })).default([]),
    lossAnalysis: z.object({
        totalLost: LooseNumber.catch(0),
        items: z.array(z.object({
            title: z.string(),
            lostPoints: LooseNumber.catch(0),
            questions: z.string().optional().default(''),
            problem: z.string().optional().default(''),
            improvement: z.string().optional().default(''),
        })).default([]),
    }).default({ totalLost: 0, items: [] }),
    suggestions: z.array(z.object({
        title: z.string(),
        practicePoint: z.string().optional().default(''),
        selfCheck: z.string().optional().default(''),
    })).default([]),
    examTips: z.array(z.string()).default([]),
};

export const ExamAnalysisSchema = z.object({
    examName: z.string().min(1).catch('数学试卷'),
    score: LooseNumber,
    fullScore: LooseNumber,
    choiceScore: z.string().optional().default(''),
    nonChoiceScore: z.string().optional().default(''),
    ...ExamAnalysisReportBase,
});

export type ExamAnalysisFromSchema = z.infer<typeof ExamAnalysisSchema>;

/**
 * 错题分析报告（wrong-question-analysis）：无卷面分数语义，
 * totalQuestions 为检索到的错题数，lossAnalysis 按错因聚类（lostPoints=涉及题数）
 */
export const WrongQuestionAnalysisSchema = z.object({
    examName: z.string().min(1).catch('错题分析报告'),
    reportType: z.string().optional().default('wrongQuestions'),
    totalQuestions: LooseNumber.catch(0),
    ...ExamAnalysisReportBase,
});

export type WrongQuestionAnalysisFromSchema = z.infer<typeof WrongQuestionAnalysisSchema>;

/**
 * 从 AI 响应文本中提取并解析试卷分析 JSON（容错：markdown 围栏、前后杂文本、可修复的格式错误）
 */
export function parseExamAnalysisJson(text: string): ExamAnalysisFromSchema {
    return ExamAnalysisSchema.parse(extractAnalysisJsonObject(text, 'AI 未返回有效的试卷分析 JSON'));
}

/**
 * 错题分析报告 JSON 解析（容错策略同上）
 */
export function parseWrongQuestionAnalysisJson(text: string): WrongQuestionAnalysisFromSchema {
    return WrongQuestionAnalysisSchema.parse(extractAnalysisJsonObject(text, 'AI 未返回有效的错题分析 JSON'));
}

function extractAnalysisJsonObject(text: string, emptyMessage: string): unknown {
    let jsonStr = text.trim();
    const fenceMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (fenceMatch) {
        jsonStr = fenceMatch[1].trim();
    }
    const objStart = jsonStr.indexOf('{');
    const objEnd = jsonStr.lastIndexOf('}');
    if (objStart === -1 || objEnd === -1 || objEnd <= objStart) {
        throw new Error(emptyMessage);
    }
    jsonStr = jsonStr.substring(objStart, objEnd + 1);

    let parsed: unknown;
    try {
        parsed = JSON.parse(jsonStr);
    } catch {
        parsed = JSON.parse(jsonrepair(jsonStr));
    }
    return parsed;
}

/**
 * 解析并校验 AI 返回的分类 XML（<result><docType/><subject/></result>）
 * subject 为 "null"/空串时归一为 null；docType 非法时抛错由调用方兜底
 */
export function parseClassifyXml(text: string): ClassifyDocumentFromSchema {
    const docType = text.match(/<docType>([\s\S]*?)<\/docType>/)?.[1]?.trim() ?? "";
    const subjectRaw = text.match(/<subject>([\s\S]*?)<\/subject>/)?.[1]?.trim();
    if (!docType && !subjectRaw) {
        throw new Error("AI 未返回有效的分类结果");
    }
    const subject = !subjectRaw || subjectRaw.toLowerCase() === "null" ? null : subjectRaw;
    return ClassifyDocumentSchema.parse({ docType, subject });
}

/**
 * 解析并校验 AI 返回的词汇例句 XML（<examples><example><en/><zh/></example></examples>）
 * 兼容 AI 漏掉外层 <examples> 标签的情况；无有效例句时抛错
 */
export function parseVocabExamplesXml(text: string): VocabExamplesFromSchema {
    const examplesBlock =
        text.match(/<examples>([\s\S]*?)<\/examples>/)?.[1] ?? text;
    const examples: { en: string; zh: string }[] = [];
    const exampleRe =
        /<example>\s*<en>([\s\S]*?)<\/en>\s*<zh>([\s\S]*?)<\/zh>\s*<\/example>/g;
    let match: RegExpExecArray | null;
    while ((match = exampleRe.exec(examplesBlock)) !== null) {
        const en = match[1].trim();
        const zh = match[2].trim();
        if (en && zh) examples.push({ en, zh });
    }
    if (examples.length === 0) {
        throw new Error("AI 未返回有效的例句");
    }
    return VocabExamplesSchema.parse({ examples });
}

/**
 * Validates and parses AI response JSON
 * @param data - Raw JSON data from AI
 * @returns Validated ParsedQuestion object
 * @throws ZodError if validation fails
 */
export function validateParsedQuestion(data: unknown): ParsedQuestionFromSchema {
    return ParsedQuestionSchema.parse(data);
}

/**
 * Safe validation that returns success/error object
 * @param data - Raw JSON data from AI
 */
export function safeParseParsedQuestion(data: unknown) {
    return ParsedQuestionSchema.safeParse(data);
}
